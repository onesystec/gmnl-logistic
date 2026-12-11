import { NextResponse } from "next/server";
import { getSession, type Role } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { moduleStatus, findModule } from "@/lib/modules";
import { loadTrasporti } from "@/lib/trasporti";
import { createUser, getUser, setActivo, setPassword, setRole, ROLES } from "@/lib/users";
import { emailValido, escapeHtml, isPuesto, nombreCompleto, passwordTemporal, ROL_NOMBRE, rolSugerido } from "@/lib/workers";
import { appsDeForm, PLANTILLA_POR_PUESTO } from "@/lib/permisos";
import { getPlantilla, getWorkerApps, saveWorkerApps, savePlantilla } from "@/lib/permisosDb";
import { audit } from "@/lib/auditDb";
import { avisarPersonal, enviarClaveApp } from "@/lib/avisoFlota";
import { appsDePersona, correosResponsables, guardarClaveApp, personalManda, setAjuste } from "@/lib/personalAppsDb";

import { ajusteManda } from "@/lib/personalApps";
import { MAX_DOC, MAX_FOTO, validarDataUrl } from "@/lib/dataUrl";
import { isPersonaDocTipo } from "@/lib/personaDocs";
import { canon } from "@/lib/verification";
import { docEstado, parseFecha } from "@/lib/vehicles";
import { aplicarDatosPersona, listWorkerDocs, saveWorkerDoc, setWorkerFoto } from "@/lib/workerDocsDb";
import { duplicadoTrabajador, createWorker, getWorker, importChoferes, updateWorker, type WorkerData, setDatosLaborales, setFechaNacimiento } from "@/lib/workersDb";

const texto = (v: FormDataEntryValue | null, max = 120) => {
  const s = String(v ?? "").trim().slice(0, max);
  return s || null;
};

// Página que enseña la contraseña temporal UNA sola vez. No se guarda en ningún sitio ni viaja por la URL.
function paginaTemporal(titulo: string, email: string, password: string, volver: string, nota?: string) {
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${escapeHtml(titulo)}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:520px;margin:40px auto;padding:0 16px;color:#14212b}
code{display:block;font-size:26px;letter-spacing:.06em;background:#eef2f1;padding:14px;border-radius:8px;margin:12px 0;user-select:all}
.aviso{background:#fff3cd;color:#8a5a00;padding:10px 12px;border-radius:8px}a{color:#0f6e64}</style></head><body>
<h1>${escapeHtml(titulo)}</h1>
<p>Usuario: <strong>${escapeHtml(email)}</strong></p>
<p>Contraseña temporal:</p><code>${escapeHtml(password)}</code>
${nota ?? `<p class="aviso">Cópiala ahora y entrégala a la persona. <strong>No se vuelve a mostrar.</strong> Al entrar por primera vez tendrá que cambiarla.</p>`}
<p><a href="${escapeHtml(volver)}">Volver a la ficha</a></p></body></html>`;
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}

// Cambios que afectan a lo que ven las apps de esa persona: se les avisa para que lo lean ya (sin esperar a su sincronización).
const AVISAR_APPS = new Set(["guardado", "foto_ok", "doc_ok", "doc_cf_duplicado", "apps_ok", "plantilla_aplicada", "creado"]);

// Trabajadores y sus accesos: solo administradores.
export async function POST(req: Request) {
  const res = await manejar(req);
  const loc = res.headers.get("location");
  if (loc) {
    const u = new URL(loc, req.url);
    const id = Number(/^\/trabajadores\/(\d+)$/.exec(u.pathname)?.[1]);
    if (Number.isInteger(id) && id > 0 && AVISAR_APPS.has(u.searchParams.get("m") ?? "")) {
      const apps = await appsDePersona(id).catch(() => []);
      if (apps.length) await avisarPersonal(apps, id, (await getSession())?.email ?? null);
    }
  }
  return res;
}

async function manejar(req: Request): Promise<Response> {
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), 303);
  const form = await req.formData();
  const id = Number(form.get("id"));
  const tieneId = Number.isInteger(id) && id > 0;
  const go = (path: string, code: string) => NextResponse.redirect(new URL(`${path}?m=${code}`, req.url), 303);
  const back = (code: string) => go(tieneId ? `/trabajadores/${id}` : "/trabajadores", code);

  if (session.role !== "admin") return back("sin_permiso");
  if (!dbEnabled()) return back("sin_bd");
  const acciones = form.getAll("accion").map(String);
  const accion = acciones[acciones.length - 1] ?? "";
  const yo = session.email.toLowerCase();

  const datos = (): WorkerData | null => {
    const nombre = texto(form.get("nombre"), 80);
    const puesto = String(form.get("puesto") ?? "");
    const email = texto(form.get("email"), 120)?.toLowerCase() ?? null;
    if (!nombre || !isPuesto(puesto) || (email && !emailValido(email))) return null;
    return {
      nombre, apellidos: texto(form.get("apellidos"), 80), puesto, telefono: texto(form.get("telefono"), 40), email,
      activo: form.get("activo") !== "no", vehiculoHabitual: texto(form.get("vehiculo_habitual"), 40),
      notas: texto(form.get("notas"), 1000), documento: texto(form.get("documento"), 40),
    };
  };

  try {
    if (accion === "crear") {
      const d = datos();
      if (!d) return back("datos");
      if (await duplicadoTrabajador(d)) return back("existe");
      const nuevo = await createWorker(d);
      if (form.has("area")) await setDatosLaborales(nuevo, { area: texto(form.get("area"), 60), cargo: texto(form.get("cargo"), 60), empresa: texto(form.get("empresa"), 60) });
      return go(`/trabajadores/${nuevo}`, "creado");
    }
    if (accion === "importar") {
      const m = findModule("envios");
      if (!m || moduleStatus(m).estado !== "conectado") return go("/trabajadores", "sin_trasporti");
      const { choferes } = await loadTrasporti();
      const r = await importChoferes(choferes);
      return go("/trabajadores", `importado_${r.creados}_${r.actualizados}`);
    }
    if (accion === "guardar_plantilla") {
      const pid = String(form.get("plantilla_id") ?? "");
      const rol = String(form.get("role") ?? "") as Role;
      const existe = await getPlantilla(pid);
      if (!existe || !ROLES.includes(rol)) return go("/trabajadores/plantillas", "datos");
      await savePlantilla(pid, rol, appsDeForm((n) => (form.get(n) === null ? null : String(form.get(n)))), session.email);
      return go("/trabajadores/plantillas", "plantilla_ok");
    }
    if (accion === "personal_manda") {
      // GMNL pasa a mandar (o deja de mandar) en el personal de ONE DRIVER Express. Express lo lee en su sincronización.
      const on = form.get("valor") === "1";
      await setAjuste(ajusteManda("trasporti"), on ? "1" : null, session.email);
      await audit({ usuario: session.email, entidad: "ajuste", entidadId: "personal de ONE DRIVER Express", accion: "editar", antes: { manda: on ? "Express" : "GMNL" }, despues: { manda: on ? "GMNL" : "Express" } });
      await avisarPersonal(["trasporti"], 0, session.email);
      return go("/trabajadores", on ? "manda_on" : "manda_off");
    }
    if (!tieneId) return back("datos");
    const w = await getWorker(id);
    if (!w) return go("/trabajadores", "no_existe");
    const user = w.email ? await getUser(w.email) : null;

    if (accion === "foto") {
      const foto = validarDataUrl(String(form.get("foto") ?? ""), MAX_FOTO, false);
      if (!foto) return back("archivo");
      await setWorkerFoto(id, foto);
      await audit({ usuario: session.email, entidad: "foto_trabajador", entidadId: nombreCompleto(w), accion: "editar", despues: { foto: "nueva" } });
      return back("foto_ok");
    }
    if (accion === "documento") {
      const tipo = String(form.get("tipo") ?? "");
      const vence = parseFecha(String(form.get("vence") ?? ""));
      const inicio = parseFecha(String(form.get("inicio") ?? ""));
      if (!isPersonaDocTipo(tipo) || vence === undefined || inicio === undefined) return back("fecha");
      const crudo = String(form.get("archivo") ?? "");
      const archivo = crudo ? validarDataUrl(crudo, MAX_DOC, true) : null;
      if (crudo && !archivo) return back("archivo");

      const miniatura = archivo ? validarDataUrl(String(form.get("miniatura") ?? ""), 60_000, false) : null;
      // Si la lectura no encontró datos, no se guarda como documento válido salvo decisión expresa del admin.
      if (form.get("lectura_vacia") === "1") {
        if (form.get("confirmo_sin_datos") !== "1") return back("doc_sin_datos");
        await audit({ usuario: session.email, entidad: "alerta_documento_personal", entidadId: nombreCompleto(w), accion: "crear", despues: { tipo, motivo: "archivo guardado sin datos legibles" }, detalles: { resultado: "confirmado por el admin" } });
      }
      // Lo que se leyó: nombre, codice fiscale y nacimiento deben ser de ESTA persona.
      const lecNombre = String(form.get("lectura_nombre") ?? "").trim();
      const lecCF = canon(String(form.get("lectura_cf") ?? ""));
      const lecNac = String(form.get("lectura_nacimiento") ?? "").trim();
      const mismaPersona = String(form.get("misma_persona") ?? "") !== "0"; // el navegador lo marca según la comparación del servidor
      let destino = w;
      if (!mismaPersona) {
        const moverA = Number(form.get("mover_a"));
        if (Number.isInteger(moverA) && moverA > 0 && moverA !== id) {
          const t = await getWorker(moverA);
          if (!t) return back("doc_otra_persona");
          destino = t;
        } else if (form.get("forzar") !== "1") {
          return back("doc_otra_persona");
        }
        await audit({
          usuario: session.email, entidad: "alerta_documento_personal", entidadId: nombreCompleto(destino), accion: "crear",
          despues: { tipo, nombre_en_documento: lecNombre || null, codice_fiscale_en_documento: lecCF ? "indicado" : null, nacimiento_en_documento: lecNac || null, ficha_donde_se_subio: nombreCompleto(w) },
          detalles: { resultado: destino.id !== id ? `movido a ${nombreCompleto(destino)}` : "guardado de todos modos, confirmado por el admin" },
        });
      }
      const actual = (await listWorkerDocs(destino.id)).find((d) => d.tipo === tipo);
      if (actual?.vence && vence && vence < actual.vence && docEstado(actual.vence).estado !== "vencido" && form.get("confirmo_reemplazo") !== "1") return back("doc_reemplazo");
      const numero = texto(form.get("numero"), 64);
      await saveWorkerDoc(destino.id, tipo, vence, numero, { inicio, autoridad: texto(form.get("autoridad"), 80), archivo, miniatura, nombreOriginal: archivo ? texto(form.get("nombre_original"), 120) : null, actor: session.email });
      await audit({
        usuario: session.email, entidad: "documento_personal", entidadId: `${nombreCompleto(destino)}/${tipo}`, accion: actual ? "editar" : "crear",
        antes: actual ? { vence: actual.vence } : null, despues: { vence, inicio, numero: numero ? "indicado" : null },
        detalles: { archivo: archivo ? "nuevo" : "sin cambio", leido_con_ia: form.get("leido") === "1" },
      });
      const aplicar: Record<string, string> = {};
      for (const campo of ["documento", "fechaNacimiento", "lugarNacimiento", "nacionalidad", "direccion"] as const) {
        if (form.get(`aplicar_${campo}`) !== "1") continue;
        const val = String(form.get(`leido_${campo}`) ?? "").trim().slice(0, 160);
        if (!val) continue;
        if (campo === "fechaNacimiento") { if (parseFecha(val)) aplicar[campo] = val; } else aplicar[campo] = campo === "documento" ? canon(val).slice(0, 20) : val;
      }
      if (Object.keys(aplicar).length) {
        if (aplicar.documento && await duplicadoTrabajador({ email: null, documento: aplicar.documento }, destino.id)) return go(`/trabajadores/${destino.id}`, "doc_cf_duplicado");
        const antes: Record<string, unknown> = { documento: destino.documento ? "indicado" : null, fechaNacimiento: destino.fechaNacimiento, lugarNacimiento: destino.lugarNacimiento, nacionalidad: destino.nacionalidad, direccion: destino.direccion ? "indicada" : null };
        await aplicarDatosPersona(destino.id, aplicar);
        await audit({ usuario: session.email, entidad: "trabajador", entidadId: nombreCompleto(destino), accion: "editar", antes: Object.fromEntries(Object.keys(aplicar).map((k) => [k, antes[k]])), despues: Object.fromEntries(Object.keys(aplicar).map((k) => [k, k === "documento" || k === "direccion" ? "actualizado" : aplicar[k]])), detalles: { origen: "lectura de documento", tipo } });
      }
      return go(`/trabajadores/${destino.id}`, "doc_ok");
    }
    if (accion === "fecha_nacimiento") {
      const fn = parseFecha(String(form.get("fecha_nacimiento") ?? ""));
      if (!fn) return go("/trabajadores/cumpleanos", "fecha_mal");
      await setFechaNacimiento(id, fn);
      return go("/trabajadores/cumpleanos", "fecha_ok");
    }
    if (accion === "editar") {
      const d = datos();
      if (!d) return back("datos");
      if (user && d.email !== w.email) return back("email_acceso"); // el acceso está ligado al correo
      if (await duplicadoTrabajador(d, id)) return back("existe");
      await updateWorker(id, d);
      if (form.has("lugar_nacimiento")) {
        const fn = parseFecha(String(form.get("fecha_nacimiento") ?? ""));
        if (fn === undefined) return back("datos");
        await aplicarDatosPersona(id, { fechaNacimiento: fn, lugarNacimiento: texto(form.get("lugar_nacimiento"), 80), nacionalidad: texto(form.get("nacionalidad"), 60), direccion: texto(form.get("direccion"), 160) });
      }
      if (form.has("area")) await setDatosLaborales(id, { area: texto(form.get("area"), 60), cargo: texto(form.get("cargo"), 60), empresa: texto(form.get("empresa"), 60) });
      return back("guardado");
    }
    if (accion === "crear_acceso") {
      if (user) return back("ya_tiene_acceso");
      if (!w.email) return back("sin_email");
      // El perfil (plantilla) fija el rol de acceso y a qué apps entra; se puede cambiar después.
      const plantilla = await getPlantilla(String(form.get("plantilla") ?? PLANTILLA_POR_PUESTO[w.puesto] ?? ""));
      const rol = (plantilla?.rol ?? String(form.get("role") ?? rolSugerido(w.puesto))) as Role;
      if (!ROLES.includes(rol)) return back("datos");
      const temporal = passwordTemporal();
      await createUser(w.email, rol, temporal, true);
      if (plantilla) await saveWorkerApps(w.id, nombreCompleto(w), plantilla.apps, session.email);
      return paginaTemporal(`Acceso creado para ${nombreCompleto(w)} (${ROL_NOMBRE[rol]})`, w.email, temporal, `/trabajadores/${id}`);
    }
    if (accion === "clave_app") {
      // Contraseña de ONE DRIVER Express: la crea GMNL. Express guarda solo el hash y manda los datos de acceso al correo elegido.
      if (!(await personalManda("trasporti"))) return back("no_manda");
      if (!w.activo) return back("inactivo");
      if (!w.email) return back("sin_email");
      const avisarA = String(form.get("avisar_a") ?? "").trim().toLowerCase();
      const permitidos = new Set([...(await correosResponsables()).map((c) => c.email), session.email.toLowerCase()]);
      if (!permitidos.has(avisarA)) return back("avisar_a");
      const apps = await getWorkerApps(id);
      if (!apps.trasporti) await saveWorkerApps(id, nombreCompleto(w), { ...apps, trasporti: "ver" }, session.email);
      const temporal = passwordTemporal();
      const version = await guardarClaveApp(id, "trasporti", temporal, session.email);
      const envio = await enviarClaveApp("trasporti", id, temporal, avisarA, session.email);
      await audit({
        usuario: session.email, entidad: "acceso_trabajador", entidadId: nombreCompleto(w), accion: version === 1 ? "crear" : "editar",
        despues: { app: "ONE DRIVER Express", contraseña: version === 1 ? "creada" : "cambiada", aviso_a: avisarA },
        detalles: { correo: envio.ok ? "enviado por Express" : `no enviado (${envio.motivo})` },
      });
      const nota = envio.ok
        ? `<p class="aviso">ONE DRIVER Express envió estos datos a <strong>${escapeHtml(avisarA)}</strong> para que se los entregue. También puedes copiarla ahora: <strong>no se vuelve a mostrar</strong>.</p>`
        : `<p class="aviso"><strong>El correo no salió</strong> (${escapeHtml(envio.motivo ?? "error")}). La contraseña ya está guardada y Express la aplicará en su próxima sincronización (máx. 15 min). Cópiala ahora y entrégala tú: <strong>no se vuelve a mostrar</strong>.</p>`;
      return paginaTemporal(`Acceso a ONE DRIVER Express para ${nombreCompleto(w)}`, w.email, temporal, `/trabajadores/${id}`, nota);
    }
    if (accion === "apps") {
      await saveWorkerApps(id, nombreCompleto(w), appsDeForm((n) => (form.get(n) === null ? null : String(form.get(n)))), session.email);
      return back("apps_ok");
    }
    if (accion === "aplicar_plantilla") {
      const plantilla = await getPlantilla(String(form.get("plantilla") ?? ""));
      if (!plantilla) return back("datos");
      await saveWorkerApps(id, nombreCompleto(w), plantilla.apps, session.email);
      if (user && user.email.toLowerCase() !== yo) await setRole(user.email, plantilla.rol);
      return back("plantilla_aplicada");
    }
    if (!user) return back("sin_acceso");
    if (accion === "restablecer") {
      const temporal = passwordTemporal();
      await setPassword(user.email, temporal, true);
      return paginaTemporal(`Contraseña restablecida para ${nombreCompleto(w)}`, user.email, temporal, `/trabajadores/${id}`);
    }
    if (accion === "rol") {
      const rol = String(form.get("role") ?? "") as Role;
      if (!ROLES.includes(rol)) return back("datos");
      if (user.email.toLowerCase() === yo && rol !== "admin") return back("tu_rol");
      await setRole(user.email, rol);
      return back("rol_ok");
    }
    if (accion === "desactivar" || accion === "reactivar") {
      if (user.email.toLowerCase() === yo) return back("tu_acceso");
      await setActivo(user.email, accion === "reactivar");
      return back(accion === "reactivar" ? "reactivado" : "desactivado");
    }
  } catch (e) {
    const dup = String((e as { message?: string })?.message ?? "").includes("duplicate");
    return back(dup ? "existe" : "error");
  }
  return back("datos");
}
