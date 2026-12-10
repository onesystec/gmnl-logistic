import { ensureSchema, sql } from "./db";
import { claveUnica } from "./activacion";
import { isPuesto, type Puesto } from "./workers";

export type WorkerData = {
  nombre: string;
  apellidos: string | null;
  puesto: Puesto;
  telefono: string | null;
  email: string | null;
  activo: boolean;
  vehiculoHabitual: string | null;
  notas: string | null;
  documento?: string | null; // código fiscal / documento: identificador único por persona (opcional)
};
export type Worker = WorkerData & {
  id: number; trasportiId: string | null; tieneFoto: boolean;
  fechaNacimiento: string | null; lugarNacimiento: string | null; nacionalidad: string | null; direccion: string | null;
  area: string | null; cargo: string | null; empresa: string | null;
};

type Row = {
  id: number; nombre: string; apellidos: string | null; puesto: string; telefono: string | null; email: string | null;
  activo: boolean; vehiculo_habitual: string | null; notas: string | null; trasporti_id: string | null; documento: string | null;
  tiene_foto: boolean; fecha_nacimiento: string | null; lugar_nacimiento: string | null; nacionalidad: string | null; direccion: string | null;
  area: string | null; cargo: string | null; empresa: string | null;
};

const toWorker = (r: Row): Worker => ({
  id: r.id, nombre: r.nombre, apellidos: r.apellidos, puesto: isPuesto(r.puesto) ? r.puesto : "oficina", telefono: r.telefono,
  email: r.email, activo: r.activo, vehiculoHabitual: r.vehiculo_habitual, notas: r.notas, trasportiId: r.trasporti_id, documento: r.documento ?? null,
  tieneFoto: r.tiene_foto ?? false, fechaNacimiento: r.fecha_nacimiento ?? null, lugarNacimiento: r.lugar_nacimiento ?? null, nacionalidad: r.nacionalidad ?? null, direccion: r.direccion ?? null, area: r.area ?? null, cargo: r.cargo ?? null, empresa: r.empresa ?? null,
});

export async function listWorkers(): Promise<Worker[]> {
  await ensureSchema();
  return ((await sql()`SELECT id, nombre, apellidos, puesto, telefono, email, activo, vehiculo_habitual, notas, trasporti_id, documento, (foto IS NOT NULL) AS tiene_foto, fecha_nacimiento::text AS fecha_nacimiento, lugar_nacimiento, nacionalidad, direccion, area, cargo, empresa FROM workers ORDER BY activo DESC, nombre, apellidos`) as Row[]).map(toWorker);
}

export async function getWorker(id: number): Promise<Worker | null> {
  await ensureSchema();
  const rows = (await sql()`SELECT id, nombre, apellidos, puesto, telefono, email, activo, vehiculo_habitual, notas, trasporti_id, documento, (foto IS NOT NULL) AS tiene_foto, fecha_nacimiento::text AS fecha_nacimiento, lugar_nacimiento, nacionalidad, direccion, area, cargo, empresa FROM workers WHERE id = ${id}`) as Row[];
  return rows[0] ? toWorker(rows[0]) : null;
}

export async function createWorker(d: WorkerData): Promise<number> {
  await ensureSchema();
  const rows = (await sql()`
    INSERT INTO workers (nombre, apellidos, puesto, telefono, email, activo, vehiculo_habitual, notas)
    VALUES (${d.nombre}, ${d.apellidos}, ${d.puesto}, ${d.telefono}, ${d.email}, ${d.activo}, ${d.vehiculoHabitual}, ${d.notas})
    RETURNING id`) as { id: number }[];
  if (d.documento) await sql()`UPDATE workers SET documento = ${d.documento} WHERE id = ${rows[0].id}`;
  return rows[0].id;
}

// ¿Ya hay OTRA persona con el mismo correo o el mismo documento? (sin mayúsculas, espacios ni signos). Devuelve el motivo o null.
export async function duplicadoTrabajador(d: { email: string | null; documento?: string | null }, exceptId = 0): Promise<string | null> {
  await ensureSchema();
  const db = sql();
  if (d.email) {
    const r = (await db`SELECT id FROM workers WHERE lower(email) = ${d.email.toLowerCase()} AND id <> ${exceptId}`) as unknown[];
    if (r.length) return "correo";
  }
  const doc = claveUnica(d.documento);
  if (doc) {
    const r = (await db`SELECT id FROM workers WHERE upper(regexp_replace(coalesce(documento, ''), '[^A-Za-z0-9]', '', 'g')) = ${doc} AND id <> ${exceptId}`) as unknown[];
    if (r.length) return "documento";
  }
  return null;
}

export async function updateWorker(id: number, d: WorkerData): Promise<void> {
  await ensureSchema();
  await sql()`
    UPDATE workers SET nombre = ${d.nombre}, apellidos = ${d.apellidos}, puesto = ${d.puesto}, telefono = ${d.telefono},
      email = ${d.email}, activo = ${d.activo}, vehiculo_habitual = ${d.vehiculoHabitual}, notas = ${d.notas}
    WHERE id = ${id}`;
  if (d.documento !== undefined) await sql()`UPDATE workers SET documento = ${d.documento} WHERE id = ${id}`;
}

// Área, cargo y empresa (se editan en la ficha). Vacío = sin dato.
export async function setDatosLaborales(id: number, d: { area: string | null; cargo: string | null; empresa: string | null }): Promise<void> {
  await ensureSchema();
  await sql()`UPDATE workers SET area = ${d.area}, cargo = ${d.cargo}, empresa = ${d.empresa} WHERE id = ${id}`;
}

// Solo la fecha de nacimiento (desde Cumpleaños, sin tocar el resto de la ficha).
export async function setFechaNacimiento(id: number, fecha: string): Promise<void> {
  await ensureSchema();
  await sql()`UPDATE workers SET fecha_nacimiento = ${fecha}::date WHERE id = ${id}`;
}

export async function deleteWorker(id: number): Promise<void> {
  await ensureSchema();
  await sql()`DELETE FROM workers WHERE id = ${id}`;
}

// Importa choferes de Trasporti (solo lectura de esa fuente). Los ya importados se actualizan; no se tocan los datos
// que se hayan editado a mano aquí (email, notas, puesto). Devuelve cuántos se crearon y cuántos se actualizaron.
export async function importChoferes(
  choferes: { id: string | number; nombre: string; telefono: string | null; activo: boolean; vehiculoHabitual: string | null }[],
): Promise<{ creados: number; actualizados: number }> {
  await ensureSchema();
  const db = sql();
  let creados = 0;
  let actualizados = 0;
  for (const c of choferes) {
    const tid = String(c.id);
    const existe = (await db`SELECT id FROM workers WHERE trasporti_id = ${tid}`) as { id: number }[];
    if (existe[0]) {
      await db`UPDATE workers SET telefono = ${c.telefono}, activo = ${c.activo}, vehiculo_habitual = ${c.vehiculoHabitual} WHERE id = ${existe[0].id}`;
      actualizados++;
    } else {
      await db`
        INSERT INTO workers (nombre, puesto, telefono, activo, vehiculo_habitual, trasporti_id)
        VALUES (${c.nombre}, 'chofer', ${c.telefono}, ${c.activo}, ${c.vehiculoHabitual}, ${tid})`;
      creados++;
    }
  }
  return { creados, actualizados };
}

export async function findWorkerIdByEmail(email: string): Promise<number | null> {
  await ensureSchema();
  const rows = (await sql()`SELECT id FROM workers WHERE email = ${email.trim().toLowerCase()}`) as { id: number }[];
  return rows[0]?.id ?? null;
}
