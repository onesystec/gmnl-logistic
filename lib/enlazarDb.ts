import { audit } from "./auditDb";
import { ensureSchema, sql } from "./db";
import { emparejarPersonas, emparejarVehiculos, type Candidato, type ExternoPersona, type ExternoVehiculo } from "./enlazar";
import { isHubApp } from "./hubApps";
import { createVehicle, listVehicles, placaDuplicada } from "./vehiclesDb";
import { createWorker, duplicadoTrabajador, listWorkers } from "./workersDb";
import { canon } from "./verification";
import { nombreCompleto } from "./workers";

export type EntidadV = "trabajador" | "vehiculo";
export type ResumenImport = { total: number; enlazados: number; yaVinculados: number; porRevisar: number };

async function vinculosDe(entidad: EntidadV, app: string): Promise<{ porExterno: Map<string, number>; ocupadas: Set<number> }> {
  const rows = (await sql()`SELECT externo_id, local_id FROM vinculos_externos WHERE entidad = ${entidad} AND app = ${app}`) as { externo_id: string; local_id: number }[];
  return { porExterno: new Map(rows.map((r) => [r.externo_id, r.local_id])), ocupadas: new Set(rows.map((r) => r.local_id)) };
}

// La app tiene a esa persona/vehículo: en el hub queda activo en esa app (si no, el hub y la app no cuentan lo mismo).
async function activarEnApp(entidad: EntidadV, app: string, localId: number): Promise<void> {
  if (!isHubApp(app)) return;
  if (entidad === "trabajador") await sql()`INSERT INTO trabajador_apps (worker_id, app, nivel) VALUES (${localId}, ${app}, 'ver') ON CONFLICT (worker_id, app) DO NOTHING`;
  else await sql()`INSERT INTO vehiculo_apps (vehicle_id, app, ver, editar) VALUES (${localId}, ${app}, true, false) ON CONFLICT (vehicle_id, app) DO UPDATE SET ver = true`;
}

// Importa la lista de una app: lo que se puede enlazar solo se enlaza; el resto queda «Por revisar». Nunca crea ni duplica fichas por su cuenta.
export async function importarExternos(entidad: EntidadV, app: string, items: (ExternoPersona | ExternoVehiculo)[], actor: string): Promise<ResumenImport> {
  await ensureSchema();
  const db = sql();
  const { porExterno, ocupadas } = await vinculosDe(entidad, app);
  const res = entidad === "trabajador"
    ? emparejarPersonas(items as ExternoPersona[], (await listWorkers()).map((w) => ({ id: w.id, nombre: nombreCompleto(w), email: w.email, documento: w.documento ?? null })), porExterno, ocupadas)
    : emparejarVehiculos(items as ExternoVehiculo[], (await listVehicles()).map((v) => ({ id: v.id, targa: v.targa })), porExterno, ocupadas);
  for (const e of res.enlazados) {
    const ext = e.externo as { id: string };
    await db`INSERT INTO vinculos_externos (entidad, app, externo_id, local_id, motivo, creado_por) VALUES (${entidad}, ${app}, ${ext.id}, ${e.localId}, ${e.motivo}, ${actor}) ON CONFLICT DO NOTHING`;
    await activarEnApp(entidad, app, e.localId);
    await db`UPDATE por_revisar SET estado = 'resuelto', resolucion = 'enlazado solo', resuelto_por = ${actor}, resuelto_en = now() WHERE entidad = ${entidad} AND app = ${app} AND externo_id = ${ext.id} AND estado = 'pendiente'`;
  }
  for (const r of res.revisar) {
    const ext = r.externo as { id: string };
    await db`
      INSERT INTO por_revisar (entidad, app, externo_id, datos, candidatos, motivo)
      VALUES (${entidad}, ${app}, ${ext.id}, ${JSON.stringify(r.externo)}::jsonb, ${JSON.stringify(r.candidatos)}::jsonb, ${r.motivo})
      ON CONFLICT (entidad, app, externo_id) DO UPDATE SET datos = EXCLUDED.datos, candidatos = EXCLUDED.candidatos, motivo = EXCLUDED.motivo
      WHERE por_revisar.estado = 'pendiente'`;
  }
  const resumen = { total: items.length, enlazados: res.enlazados.length, yaVinculados: res.yaVinculados, porRevisar: res.revisar.length };
  await audit({ usuario: actor, entidad: "enlace_apps", entidadId: `${app}/${entidad}`, accion: "crear", despues: { ...resumen }, detalles: { origen: "importación de la lista de la app", enlazados_solos: res.enlazados.length } });
  return resumen;
}

export type FilaRevisar = { id: number; entidad: EntidadV; app: string; externoId: string; datos: Record<string, unknown>; candidatos: Candidato[]; motivo: string | null };
export async function listarPorRevisar(): Promise<FilaRevisar[]> {
  await ensureSchema();
  const rows = (await sql()`SELECT id, entidad, app, externo_id, datos, candidatos, motivo FROM por_revisar WHERE estado = 'pendiente' ORDER BY app, id LIMIT 300`) as { id: number; entidad: EntidadV; app: string; externo_id: string; datos: Record<string, unknown>; candidatos: Candidato[]; motivo: string | null }[];
  return rows.map((r) => ({ id: r.id, entidad: r.entidad, app: r.app, externoId: r.externo_id, datos: r.datos, candidatos: r.candidatos ?? [], motivo: r.motivo }));
}

export async function contarVinculos(): Promise<{ app: string; entidad: string; n: number }[]> {
  await ensureSchema();
  return ((await sql()`SELECT app, entidad, count(*)::int AS n FROM vinculos_externos GROUP BY app, entidad ORDER BY app, entidad`) as { app: string; entidad: string; n: number }[]);
}

export type ResultadoResolver = { ok: true; resumen: string } | { ok: false; status: number; error: string };

// Resolver un caso: enlazar con una ficha, crear una persona/vehículo nuevo, u omitir. Cada decisión queda en Actividad (quién y qué).
export async function resolver(id: number, accion: "enlazar" | "crear" | "omitir", localId: number | null, actor: string): Promise<ResultadoResolver> {
  await ensureSchema();
  const db = sql();
  const f = ((await db`SELECT id, entidad, app, externo_id, datos FROM por_revisar WHERE id = ${id} AND estado = 'pendiente'`) as { id: number; entidad: EntidadV; app: string; externo_id: string; datos: Record<string, string | null> }[])[0];
  if (!f) return { ok: false, status: 404, error: "Ese caso ya no está pendiente." };
  const nombreExterno = String(f.datos.nombre ?? f.datos.placa ?? f.externo_id);
  const marcar = async (resolucion: string) => { await db`UPDATE por_revisar SET estado = ${accion === "omitir" ? "omitido" : "resuelto"}, resolucion = ${resolucion}, resuelto_por = ${actor}, resuelto_en = now() WHERE id = ${id}`; };

  if (accion === "omitir") {
    await marcar("omitido");
    await audit({ usuario: actor, entidad: "enlace_apps", entidadId: `${f.app}/${nombreExterno}`, accion: "editar", despues: { decision: "omitir" } });
    return { ok: true, resumen: `${nombreExterno}: omitido.` };
  }
  let destino = localId;
  if (accion === "crear") {
    if (f.entidad === "trabajador") {
      const email = f.datos.email ? String(f.datos.email).toLowerCase() : null;
      const documento = f.datos.documento ? canon(String(f.datos.documento)) : null;
      if (await duplicadoTrabajador({ email, documento }, 0)) return { ok: false, status: 409, error: "Ya hay una ficha con ese correo o codice fiscale: usa «Enlazar con esta ficha»." };
      destino = await createWorker({ nombre: nombreExterno.slice(0, 80), apellidos: null, puesto: f.app === "trasporti" ? "chofer" : "oficina", telefono: f.datos.telefono ? String(f.datos.telefono) : null, email, activo: true, vehiculoHabitual: null, notas: null, documento });
    } else {
      const placa = String(f.datos.placa ?? "").toUpperCase().replace(/\s+/g, "");
      if (!canon(placa)) return { ok: false, status: 400, error: "Sin placa no se puede crear el vehículo." };
      if (await placaDuplicada(placa)) return { ok: false, status: 409, error: "Ya hay un vehículo con esa placa: usa «Enlazar con esta ficha»." };
      destino = await createVehicle(placa, { marca: null, modelo: f.datos.nombre ? String(f.datos.nombre).slice(0, 60) : null, activo: true, tipo: null, anio: null, combustible: null, categoriaConsumo: null, vin: null, choferHabitual: null, kmRegistrados: null, proximoServiceKm: null, notas: null });
    }
  }
  if (!destino || !Number.isInteger(destino)) return { ok: false, status: 400, error: "Elige la ficha con la que enlazar." };
  const ocupada = (await db`SELECT 1 FROM vinculos_externos WHERE entidad = ${f.entidad} AND app = ${f.app} AND local_id = ${destino}`) as unknown[];
  if (ocupada.length) return { ok: false, status: 409, error: "Esa ficha ya está enlazada con otro id de esa app." };
  await db`INSERT INTO vinculos_externos (entidad, app, externo_id, local_id, motivo, creado_por) VALUES (${f.entidad}, ${f.app}, ${f.externo_id}, ${destino}, ${accion === "crear" ? "creado desde la lista de la app" : "elegido por el admin"}, ${actor}) ON CONFLICT DO NOTHING`;
  await activarEnApp(f.entidad, f.app, destino);
  await marcar(accion === "crear" ? "persona nueva" : "enlazado a mano");
  await audit({ usuario: actor, entidad: "enlace_apps", entidadId: `${f.app}/${nombreExterno}`, accion: accion === "crear" ? "crear" : "editar", despues: { decision: accion === "crear" ? "crear ficha nueva y enlazar" : "enlazar con ficha existente", ficha: destino } });
  return { ok: true, resumen: accion === "crear" ? `${nombreExterno}: ficha nueva creada y enlazada.` : `${nombreExterno}: enlazado con su ficha.` };
}
