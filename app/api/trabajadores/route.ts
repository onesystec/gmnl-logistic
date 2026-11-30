import { NextResponse } from "next/server";
import { getSession, type Role } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { moduleStatus, findModule } from "@/lib/modules";
import { loadTrasporti } from "@/lib/trasporti";
import { createUser, deleteUser, getUser, setActivo, setPassword, setRole, ROLES } from "@/lib/users";
import { emailValido, escapeHtml, isPuesto, nombreCompleto, passwordTemporal, ROL_NOMBRE, rolSugerido } from "@/lib/workers";
import { appsDeForm, PLANTILLA_POR_PUESTO } from "@/lib/permisos";
import { getPlantilla, saveWorkerApps, savePlantilla } from "@/lib/permisosDb";
import { duplicadoTrabajador, createWorker, deleteWorker, getWorker, importChoferes, updateWorker, type WorkerData } from "@/lib/workersDb";

const texto = (v: FormDataEntryValue | null, max = 120) => {
  const s = String(v ?? "").trim().slice(0, max);
  return s || null;
};

// Página que enseña la contraseña temporal UNA sola vez. No se guarda en ningún sitio ni viaja por la URL.
function paginaTemporal(titulo: string, email: string, password: string, volver: string) {
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>${escapeHtml(titulo)}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:520px;margin:40px auto;padding:0 16px;color:#14212b}
code{display:block;font-size:26px;letter-spacing:.06em;background:#eef2f1;padding:14px;border-radius:8px;margin:12px 0;user-select:all}
.aviso{background:#fff3cd;color:#8a5a00;padding:10px 12px;border-radius:8px}a{color:#0f6e64}</style></head><body>
<h1>${escapeHtml(titulo)}</h1>
<p>Usuario: <strong>${escapeHtml(email)}</strong></p>
<p>Contraseña temporal:</p><code>${escapeHtml(password)}</code>
<p class="aviso">Cópiala ahora y entrégala a la persona. <strong>No se vuelve a mostrar.</strong> Al entrar por primera vez tendrá que cambiarla.</p>
<p><a href="${escapeHtml(volver)}">Volver a la ficha</a></p></body></html>`;
  return new Response(html, {
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}

// Trabajadores y sus accesos: solo administradores.
export async function POST(req: Request) {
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
      return go(`/trabajadores/${await createWorker(d)}`, "creado");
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
    if (!tieneId) return back("datos");
    const w = await getWorker(id);
    if (!w) return go("/trabajadores", "no_existe");
    const user = w.email ? await getUser(w.email) : null;

    if (accion === "editar") {
      const d = datos();
      if (!d) return back("datos");
      if (user && d.email !== w.email) return back("email_acceso"); // el acceso está ligado al correo
      if (await duplicadoTrabajador(d, id)) return back("existe");
      await updateWorker(id, d);
      return back("guardado");
    }
    if (accion === "borrar") {
      if (user && user.email.toLowerCase() === yo) return back("tu_acceso");
      if (user) await deleteUser(user.email);
      await deleteWorker(id);
      return go("/trabajadores", "borrado");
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
