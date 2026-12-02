import { audit } from "./auditDb";
import { aplicar, cargarItems } from "./activacionDb";
import { ensureSchema, sql } from "./db";
import { bloqueoPorApps, coincideConfirmacion } from "./eliminar";
import { type DocTipo } from "./vehicles";
import { listWorkerDocs } from "./workerDocsDb";
import { type PersonaDocTipo } from "./personaDocs";
import { deleteDoc, deleteVehicle, getVehicle } from "./vehiclesDb";
import { deleteWorker, getWorker } from "./workersDb";
import { deleteUser, getUser, setActivo } from "./users";
import { nombreCompleto } from "./workers";

export type Resultado = { ok: true; resumen: string } | { ok: false; status: number; error: string };
const no = (status: number, error: string): Resultado => ({ ok: false, status, error });

export async function quitarFoto(id: number, actor: string): Promise<Resultado> {
  const v = await getVehicle(id);
  if (!v) return no(404, "No existe.");
  if (!v.tieneFoto) return no(400, "Este vehículo no tiene foto.");
  await sql()`UPDATE vehicles SET foto = NULL WHERE id = ${id}`;
  await audit({ usuario: actor, entidad: "foto_vehiculo", entidadId: v.targa, accion: "borrar", antes: { foto: "sí" }, despues: { foto: "no" } });
  return { ok: true, resumen: "Foto eliminada." };
}

// Quita solo el archivo (foto/PDF) del documento; las fechas y el número se conservan.
export async function quitarArchivoDoc(id: number, tipo: DocTipo, actor: string): Promise<Resultado> {
  const v = await getVehicle(id);
  const d = v?.docs.find((x) => x.tipo === tipo);
  if (!v || !d) return no(404, "No existe.");
  if (!d.tieneArchivo) return no(400, "Ese documento no tiene archivo.");
  await sql()`UPDATE vehicle_docs SET archivo = NULL, nombre_original = NULL WHERE vehicle_id = ${id} AND tipo = ${tipo}`;
  await audit({ usuario: actor, entidad: "archivo_documento", entidadId: `${v.targa}/${tipo}`, accion: "borrar", antes: { archivo: d.nombreOriginal ?? "sí" }, despues: { archivo: "no" }, detalles: { conserva: "fechas y número" } });
  return { ok: true, resumen: "Archivo eliminado (se conservan fecha y número)." };
}

export async function borrarDocumento(id: number, tipo: DocTipo, actor: string): Promise<Resultado> {
  const v = await getVehicle(id);
  const d = v?.docs.find((x) => x.tipo === tipo);
  if (!v || !d) return no(404, "No existe.");
  await deleteDoc(id, tipo);
  await audit({ usuario: actor, entidad: "documento_vehiculo", entidadId: `${v.targa}/${tipo}`, accion: "borrar", antes: { vence: d.vence, numero: d.numero, archivo: d.tieneArchivo ? "sí" : "no" } });
  return { ok: true, resumen: "Documento eliminado." };
}

// «Archivar» = dar de baja: se desactiva en Trasporti y Farmacia (con su evento y alerta) y queda como inactivo / de baja. No borra nada.
export async function archivarVehiculo(id: number, actor: string): Promise<Resultado> {
  const v = await getVehicle(id);
  if (!v) return no(404, "No existe.");
  const antes = (await cargarItems("vehiculos", [id]))[0]?.apps ?? [];
  if (antes.length) await aplicar("vehiculos", [id], "desactivar", false, actor);
  await sql()`UPDATE vehicles SET activo = false, estado = 'baja' WHERE id = ${id}`;
  await audit({ usuario: actor, entidad: "vehiculo", entidadId: v.targa, accion: "editar", antes: { activo: v.activo, estado: v.estado }, despues: { activo: false, estado: "baja" }, detalles: { origen: "archivar", desactivado_en: antes.join(", ") || "ninguna app" } });
  if (antes.length) await audit({ usuario: actor, entidad: "alerta_baja", entidadId: v.targa, accion: "crear", despues: { vehiculo: v.targa, apps: antes.join(", ") }, detalles: { motivo: "Vehículo dado de baja: las apps dejan de recibirlo" } });
  return { ok: true, resumen: `${v.targa} archivado (de baja).` };
}

export async function eliminarVehiculo(id: number, escrito: string, actor: string): Promise<Resultado> {
  const v = await getVehicle(id);
  if (!v) return no(404, "No existe.");
  if (!coincideConfirmacion(escrito, [v.targa, v.codigo])) return no(400, "Lo escrito no coincide con la placa: no se borró nada.");
  const bloqueo = bloqueoPorApps((await cargarItems("vehiculos", [id]))[0]?.apps ?? [], "vehículo");
  if (bloqueo) return no(409, bloqueo);
  await sql()`DELETE FROM vinculos_externos WHERE entidad = 'vehiculo' AND local_id = ${id}`;
  await deleteVehicle(id); // borra también su foto, sus documentos y el historial (todo está en la base de datos)
  await audit({
    usuario: actor, entidad: "vehiculo", entidadId: v.targa, accion: "borrar",
    antes: { placa: v.targa, codigo: v.codigo, marca: v.marca, modelo: v.modelo, empresa: v.empresa, estado: v.estado, documentos: v.docs.map((d) => d.tipo).join(", ") || "ninguno", foto: v.tieneFoto ? "sí" : "no" },
    detalles: { origen: "eliminar definitivamente" },
  });
  return { ok: true, resumen: `${v.targa} eliminado definitivamente.` };
}

export async function archivarTrabajador(id: number, actor: string): Promise<Resultado> {
  const w = await getWorker(id);
  if (!w) return no(404, "No existe.");
  const user = w.email ? await getUser(w.email) : null;
  if (user && user.email.toLowerCase() === actor.toLowerCase()) return no(400, "No puedes desactivar tu propio acceso.");
  const antes = (await cargarItems("trabajadores", [id]))[0]?.apps ?? [];
  if (antes.length) await aplicar("trabajadores", [id], "desactivar", false, actor);
  await ensureSchema();
  await sql()`UPDATE workers SET activo = false WHERE id = ${id}`;
  if (user) await setActivo(user.email, false);
  await audit({ usuario: actor, entidad: "trabajador", entidadId: nombreCompleto(w), accion: "editar", antes: { activo: w.activo }, despues: { activo: false }, detalles: { origen: "archivar", desactivado_en: antes.join(", ") || "ninguna app", acceso_desactivado: user ? "sí" : "no tenía" } });
  if (antes.length) await audit({ usuario: actor, entidad: "alerta_baja", entidadId: nombreCompleto(w), accion: "crear", despues: { trabajador: nombreCompleto(w), apps: antes.join(", ") }, detalles: { motivo: "Trabajador dado de baja: las apps dejan de recibirlo" } });
  return { ok: true, resumen: `${nombreCompleto(w)} archivado (inactivo, sin acceso).` };
}

export async function eliminarTrabajador(id: number, escrito: string, actor: string): Promise<Resultado> {
  const w = await getWorker(id);
  if (!w) return no(404, "No existe.");
  if (!coincideConfirmacion(escrito, [nombreCompleto(w), w.nombre, w.email])) return no(400, "Lo escrito no coincide con el nombre: no se borró nada.");
  const user = w.email ? await getUser(w.email) : null;
  if (user && user.email.toLowerCase() === actor.toLowerCase()) return no(400, "No puedes borrar tu propio acceso.");
  const bloqueo = bloqueoPorApps((await cargarItems("trabajadores", [id]))[0]?.apps ?? [], "trabajador");
  if (bloqueo) return no(409, bloqueo);
  await sql()`DELETE FROM vinculos_externos WHERE entidad = 'trabajador' AND local_id = ${id}`;
  if (user) await deleteUser(user.email);
  await deleteWorker(id);
  await audit({ usuario: actor, entidad: "trabajador", entidadId: nombreCompleto(w), accion: "borrar", antes: { nombre: nombreCompleto(w), puesto: w.puesto, email: w.email, tenia_acceso: user ? "sí" : "no" }, detalles: { origen: "eliminar definitivamente" } });
  return { ok: true, resumen: `${nombreCompleto(w)} eliminado definitivamente${user ? " junto con su acceso" : ""}.` };
}

// ---- Documentos y foto de personas (datos sensibles) ----
export async function quitarFotoTrabajador(id: number, actor: string): Promise<Resultado> {
  const w = await getWorker(id);
  if (!w) return no(404, "No existe.");
  if (!w.tieneFoto) return no(400, "Esta persona no tiene foto.");
  await sql()`UPDATE workers SET foto = NULL WHERE id = ${id}`;
  await audit({ usuario: actor, entidad: "foto_trabajador", entidadId: nombreCompleto(w), accion: "borrar", antes: { foto: "sí" }, despues: { foto: "no" } });
  return { ok: true, resumen: "Foto eliminada." };
}
export async function quitarArchivoDocTrabajador(id: number, tipo: PersonaDocTipo, actor: string): Promise<Resultado> {
  const w = await getWorker(id);
  const d = (await listWorkerDocs(id)).find((x) => x.tipo === tipo);
  if (!w || !d) return no(404, "No existe.");
  if (!d.tieneArchivo) return no(400, "Ese documento no tiene archivo.");
  await sql()`UPDATE worker_docs SET archivo = NULL, nombre_original = NULL WHERE worker_id = ${id} AND tipo = ${tipo}`;
  await audit({ usuario: actor, entidad: "archivo_documento_personal", entidadId: `${nombreCompleto(w)}/${tipo}`, accion: "borrar", antes: { archivo: "sí" }, despues: { archivo: "no" }, detalles: { conserva: "fechas y número" } });
  return { ok: true, resumen: "Archivo eliminado (se conservan fecha y número)." };
}
export async function borrarDocumentoTrabajador(id: number, tipo: PersonaDocTipo, actor: string): Promise<Resultado> {
  const w = await getWorker(id);
  const d = (await listWorkerDocs(id)).find((x) => x.tipo === tipo);
  if (!w || !d) return no(404, "No existe.");
  await sql()`DELETE FROM worker_docs WHERE worker_id = ${id} AND tipo = ${tipo}`;
  await audit({ usuario: actor, entidad: "documento_personal", entidadId: `${nombreCompleto(w)}/${tipo}`, accion: "borrar", antes: { vence: d.vence, archivo: d.tieneArchivo ? "sí" : "no" } });
  return { ok: true, resumen: "Documento eliminado." };
}
