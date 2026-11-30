import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { saveAssignment } from "@/lib/assignDb";
import { esDia, hoyRoma } from "@/lib/km";
import { ponerKmBase } from "@/lib/kmDb";
import { isGpsProveedor, matrizDeForm } from "@/lib/hubApps";
import { isDocTipo, normalizeTargaInput, parseEntero, parseFecha } from "@/lib/vehicles";
import { MAX_DOC, MAX_FOTO, validarDataUrl } from "@/lib/dataUrl";
import { createVehicle, placaDuplicada, deleteDoc, setFoto, deleteVehicle, getVehicle, saveDoc, updateVehicle, type VehicleData } from "@/lib/vehiclesDb";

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
    return {
      marca: texto(form.get("marca"), 60), modelo: texto(form.get("modelo"), 60),
      activo: form.get("activo") !== "no", tipo: texto(form.get("tipo"), 40), anio,
      combustible: texto(form.get("combustible"), 40), vin: texto(form.get("vin"), 40),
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
      return go(`/flota/${nuevo}`, "creado");
    }
    if (!Number.isInteger(id) || id <= 0) return go("/flota", "datos");
    if (accion === "editar") {
      const targa = normalizeTargaInput(String(form.get("targa") ?? ""));
      const d = datos();
      if (!targa || !d) return back("datos");
      if (await placaDuplicada(targa, id)) return back("existe");
      await updateVehicle(id, targa, d);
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
      await saveDoc(id, tipo, vence, texto(form.get("numero"), 60), { inicio, archivo, nombreOriginal: archivo ? texto(form.get("nombre_original"), 120) : null });
      return back("doc_ok");
    }
    if (accion === "foto") {
      const foto = validarDataUrl(String(form.get("foto") ?? ""), MAX_FOTO, false);
      if (!foto) return back("archivo");
      await setFoto(id, foto);
      return back("foto_ok");
    }
    if (accion === "quitar_documento") {
      const tipo = String(form.get("tipo") ?? "");
      if (!isDocTipo(tipo)) return back("datos");
      await deleteDoc(id, tipo);
      return back("doc_quitado");
    }
    if (accion === "asignar") {
      const v = await getVehicle(id);
      if (!v) return go("/flota", "datos");
      const gps = String(form.get("gps_provider") ?? "");
      if (gps && !isGpsProveedor(gps)) return back("datos");
      await saveAssignment(id, v.targa, matrizDeForm((n) => (form.get(n) === null ? null : String(form.get(n)))), gps || null, session.email, v.gpsProvider);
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
    if (accion === "borrar") {
      if (session.role !== "admin") return back("sin_permiso");
      await deleteVehicle(id);
      return go("/flota", "borrado");
    }
  } catch (e) {
    const dup = String((e as { message?: string })?.message ?? "").includes("duplicate");
    return back(dup ? "existe" : "error");
  }
  return back("datos");
}
