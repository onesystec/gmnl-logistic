import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { saveAssignment } from "@/lib/assignDb";
import { esDia, hoyRoma } from "@/lib/km";
import { ponerKmBase } from "@/lib/kmDb";
import { isGpsProveedor, matrizDeForm } from "@/lib/hubApps";
import { combustibleCanon, docEstado, isCategoriaConsumo, isDocTipo, normalizeTargaInput, parseEntero, parseFecha } from "@/lib/vehicles";
import { MAX_DOC, MAX_FOTO, validarDataUrl } from "@/lib/dataUrl";
import { audit } from "@/lib/auditDb";
import { avisarFlota } from "@/lib/avisoFlota";
import { canon } from "@/lib/verification";
import { ESTADOS_VEHICULO } from "@/lib/importar";

const ESTADO_KEYS = Object.keys(ESTADOS_VEHICULO);
import { setTitular, aplicarDatosLeidos, createVehicle, placaDuplicada, setFoto, getVehicle, saveDoc, updateVehicle, type VehicleData, setDatosOperativos, setConsumo } from "@/lib/vehiclesDb";

const texto = (v: FormDataEntryValue | null, max = 120) => {
  const s = String(v ?? "").trim().slice(0, max);
  return s || null;
};

// Fichas de vehículos: lo editan administración y oficina; solo administración borra. Se envía desde /flota.
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), 303);
  const form = await req.formData();
  const id = Number(form.get("id"));
  const go = (path: string, code: string) => NextResponse.redirect(new URL(`${path}?m=${code}`, req.url), 303);
  const back = (code: string) => go(Number.isInteger(id) && id > 0 ? `/flota/${id}` : "/flota", code);

  if (session.role === "lectura") return back("sin_permiso");
  if (!dbEnabled()) return back("sin_bd");
  const acciones = form.getAll("accion").map(String);
  const accion = acciones[acciones.length - 1] ?? ""; // si el botón añade su propia acción, manda la última

  const datos = (): VehicleData | null => {
    const anio = parseEntero(String(form.get("anio") ?? ""), 2100);
    const km = parseEntero(String(form.get("km_registrados") ?? ""));
    const service = parseEntero(String(form.get("proximo_service_km") ?? ""));
    if (anio === undefined || km === undefined || service === undefined) return null;
    const cat = String(form.get("categoria_consumo") ?? "").trim();
    if (cat && !isCategoriaConsumo(cat)) return null;
    return {
      marca: texto(form.get("marca"), 60), modelo: texto(form.get("modelo"), 60),
      activo: form.get("activo") !== "no", tipo: texto(form.get("tipo"), 40), anio,
      combustible: combustibleCanon(texto(form.get("combustible"), 40)), categoriaConsumo: cat || null, vin: texto(form.get("vin"), 40),
      choferHabitual: texto(form.get("chofer_habitual"), 80), kmRegistrados: km, proximoServiceKm: service,
      notas: texto(form.get("notas"), 1000),
    };
  };

  try {
    if (accion === "crear") {
      const targa = normalizeTargaInput(String(form.get("targa") ?? ""));
      const d = datos();
      if (!targa || !d) return go("/flota", "datos");
      if (await placaDuplicada(targa)) return go("/flota", "existe");
      const nuevo = await createVehicle(targa, d);
      if (form.has("codigo")) {
        const est = String(form.get("estado") ?? "");
        await setDatosOperativos(nuevo, { codigo: texto(form.get("codigo"), 20), empresa: texto(form.get("empresa"), 60), estado: ESTADO_KEYS.includes(est) ? est : null, estadoNota: texto(form.get("estado_nota"), 120) });
      }
      if (form.has("titular")) await setTitular(nuevo, texto(form.get("titular"), 80));
      await avisarFlota(targa, "crear", session.email);
      return go(`/flota/${nuevo}`, "creado");
    }
    if (!Number.isInteger(id) || id <= 0) return go("/flota", "datos");
    if (accion === "editar") {
      const targa = normalizeTargaInput(String(form.get("targa") ?? ""));
      const d = datos();
      if (!targa || !d) return back("datos");
      if (await placaDuplicada(targa, id)) return back("existe");
      const previo = await getVehicle(id);
      if (!previo) return go("/flota", "datos");
      if (!form.has("categoria_consumo")) d.categoriaConsumo = previo.categoriaConsumo; // un formulario viejo sin el campo no la borra
      await updateVehicle(id, targa, d);
      // Combustible y categoría cambian el costo estimado de combustible en Express: queda registrado quién los cambió.
      if (previo.combustible !== d.combustible || previo.categoriaConsumo !== d.categoriaConsumo) {
        await audit({ usuario: session.email, entidad: "vehiculo", entidadId: targa, accion: "editar", antes: { combustible: previo.combustible, categoriaConsumo: previo.categoriaConsumo }, despues: { combustible: d.combustible, categoriaConsumo: d.categoriaConsumo }, detalles: { origen: "ficha del vehículo" } });
      }
      if (form.has("titular")) await setTitular(id, texto(form.get("titular"), 80));
      if (form.has("codigo")) {
        const est = String(form.get("estado") ?? "");
        await setDatosOperativos(id, { codigo: texto(form.get("codigo"), 20), empresa: texto(form.get("empresa"), 60), estado: ESTADO_KEYS.includes(est) ? est : null, estadoNota: texto(form.get("estado_nota"), 120) });
      }
      await avisarFlota(targa, "editar", session.email);
      return back("guardado");
    }
    if (accion === "documento") {
      const tipo = String(form.get("tipo") ?? "");
      const vence = parseFecha(String(form.get("vence") ?? ""));
      if (!isDocTipo(tipo) || vence === undefined) return back("fecha");
      const inicio = parseFecha(String(form.get("inicio") ?? ""));
      const crudo = String(form.get("archivo") ?? "");
      const archivo = crudo ? validarDataUrl(crudo, MAX_DOC, true) : null;
      if (inicio === undefined || (crudo && !archivo)) return back("archivo");

      // Lo que se leyó del documento (si se leyó): placa y telaio deben ser de ESTE vehículo.
      const lecTarga = canon(String(form.get("lectura_targa") ?? ""));
      const lecVin = canon(String(form.get("lectura_vin") ?? ""));
      const v = await getVehicle(id);
      if (!v) return go("/flota", "datos");
      const miniatura = archivo ? validarDataUrl(String(form.get("miniatura") ?? ""), 60_000, false) : null;
      // Si la lectura no encontró datos, no se guarda como documento válido salvo decisión expresa del admin.
      if (form.get("lectura_vacia") === "1") {
        if (form.get("confirmo_sin_datos") !== "1") return back("doc_sin_datos");
        await audit({ usuario: session.email, entidad: "alerta_documento", entidadId: v.targa, accion: "crear", despues: { tipo, motivo: "archivo guardado sin datos legibles" }, detalles: { resultado: "confirmado por el admin" } });
      }
      let destino = v;
      const otra = (lecTarga && lecTarga !== canon(v.targa)) || (lecVin && v.vin && lecVin !== canon(v.vin));
      if (otra) {
        const moverA = Number(form.get("mover_a"));
        if (Number.isInteger(moverA) && moverA > 0 && moverA !== id) {
          const t = await getVehicle(moverA);
          if (!t || !((lecTarga && canon(t.targa) === lecTarga) || (lecVin && t.vin && canon(t.vin) === lecVin))) return back("doc_otra_placa");
          destino = t;
        } else if (form.get("forzar") !== "1") {
          return back("doc_otra_placa");
        }
        await audit({
          usuario: session.email, entidad: "alerta_documento", entidadId: destino.targa, accion: "crear",
          despues: { tipo, placa_en_documento: lecTarga || null, telaio_en_documento: lecVin || null, vehiculo_donde_se_subio: v.targa },
          detalles: { resultado: destino.id !== id ? `movido a ${destino.targa}` : "guardado de todos modos, confirmado por el admin" },
        });
      }
      const actual = destino.docs.find((d) => d.tipo === tipo);
      if (actual?.vence && vence && vence < actual.vence && docEstado(actual.vence).estado !== "vencido" && form.get("confirmo_reemplazo") !== "1") return back("doc_reemplazo");
      const numero = texto(form.get("numero"), 60);
      await saveDoc(destino.id, tipo, vence, numero, { inicio, archivo, miniatura, nombreOriginal: archivo ? texto(form.get("nombre_original"), 120) : null, actor: session.email });
      await audit({
        usuario: session.email, entidad: "documento_vehiculo", entidadId: `${destino.targa}/${tipo}`, accion: actual ? "editar" : "crear",
        antes: actual ? { vence: actual.vence, numero: actual.numero } : null, despues: { vence, numero, inicio },
        detalles: { archivo: archivo ? "nuevo" : "sin cambio", leido_con_ia: Boolean(lecTarga || form.get("leido") === "1") },
      });
      // Datos del vehículo que el admin aceptó del documento (telaio, marca, modelo, año, combustible).
      const aplicar: Record<string, string | number> = {};
      for (const campo of ["vin", "marca", "modelo", "anio", "combustible", "fechaCompra", "titular"] as const) {
        if (form.get(`aplicar_${campo}`) !== "1") continue;
        const val = String(form.get(`leido_${campo}`) ?? "").trim().slice(0, 60);
        if (!val) continue;
        if (campo === "fechaCompra") { if (parseFecha(val)) aplicar.fechaCompra = val; } else if (campo === "anio") { const n = Number(val); if (Number.isInteger(n) && n >= 1950 && n <= 2100) aplicar.anio = n; } else aplicar[campo] = campo === "vin" ? canon(val).slice(0, 32) : val;
      }
      if (Object.keys(aplicar).length) {
        const antes: Record<string, unknown> = { vin: destino.vin, marca: destino.marca, modelo: destino.modelo, anio: destino.anio, combustible: destino.combustible, fechaCompra: destino.fechaCompra, titular: destino.titular };
        await aplicarDatosLeidos(destino.id, aplicar);
        await audit({ usuario: session.email, entidad: "vehiculo", entidadId: destino.targa, accion: "editar", antes: Object.fromEntries(Object.keys(aplicar).map((k) => [k, antes[k]])), despues: aplicar, detalles: { origen: "lectura de documento", tipo } });
      }
      // Libretto: la última revisión anotada y la próxima (cada 2 años) pasan al documento Revisión, sin pisar una fecha más nueva.
      if (form.get("aplicar_revision") === "1") {
        const ultima = parseFecha(String(form.get("leido_revision_ultima") ?? "")); const proxima = parseFecha(String(form.get("leido_revision_vence") ?? ""));
        const rev = destino.docs.find((d) => d.tipo === "revision");
        if (proxima && (!rev?.vence || rev.vence < proxima)) {
          await saveDoc(destino.id, "revision", proxima, rev?.numero ?? null, { inicio: ultima ?? null, actor: session.email });
          await audit({ usuario: session.email, entidad: "documento_vehiculo", entidadId: `${destino.targa}/revision`, accion: rev ? "editar" : "crear", antes: rev ? { vence: rev.vence } : null, despues: { vence: proxima, ultima_revision: ultima }, detalles: { origen: "lectura de libretto", calculo: "estimado: última + 2 años, o matriculación + 4 años" } });
        }
      }
      await avisarFlota(destino.targa, "editar", session.email);
      return go(`/flota/${destino.id}`, "doc_ok");
    }
    // Solo combustible y categoría de consumo (por ejemplo, la carga inicial con lo que ya tenía Express). Campo vacío = sin dato;
    // campo ausente = no se toca.
    if (accion === "consumo") {
      if (session.role !== "admin") return back("sin_permiso");
      const cat = form.has("categoria_consumo") ? String(form.get("categoria_consumo") ?? "").trim() : undefined;
      if (cat && !isCategoriaConsumo(cat)) return back("datos");
      const r = await setConsumo(id, {
        combustible: form.has("combustible") ? combustibleCanon(texto(form.get("combustible"), 40)) : undefined,
        categoriaConsumo: cat === undefined ? undefined : cat || null,
      });
      if (!r) return go("/flota", "datos");
      if (Object.keys(r.despues).length) {
        const v = await getVehicle(id);
        await audit({ usuario: session.email, entidad: "vehiculo", entidadId: v?.targa ?? String(id), accion: "editar", antes: r.antes, despues: r.despues, detalles: { origen: texto(form.get("origen"), 80) ?? "combustible y categoría" } });
        if (v) await avisarFlota(v.targa, "editar", session.email);
      }
      return back("guardado");
    }
    if (accion === "foto") {
      const foto = validarDataUrl(String(form.get("foto") ?? ""), MAX_FOTO, false);
      if (!foto) return back("archivo");
      await setFoto(id, foto);
      return back("foto_ok");
    }
    if (accion === "asignar") {
      const v = await getVehicle(id);
      if (!v) return go("/flota", "datos");
      const gps = String(form.get("gps_provider") ?? "");
      if (gps && !isGpsProveedor(gps)) return back("datos");
      await saveAssignment(id, v.targa, matrizDeForm((n) => (form.get(n) === null ? null : String(form.get(n)))), gps || null, session.email, v.gpsProvider);
      await avisarFlota(v.targa, "editar", session.email);
      return back("asignado");
    }
    if (accion === "km_base") {
      const crudo = String(form.get("km_base") ?? "").trim();
      const km = crudo === "" ? null : parseEntero(crudo);
      const desde = String(form.get("km_base_desde") ?? "") || hoyRoma();
      if (km === undefined || !esDia(desde)) return back("datos");
      await ponerKmBase(id, km, km === null ? null : desde);
      return back("guardado");
    }
  } catch (e) {
    const dup = String((e as { message?: string })?.message ?? "").includes("duplicate");
    return back(dup ? "existe" : "error");
  }
  return back("datos");
}
