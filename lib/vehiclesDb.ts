import { ensureSchema, sql } from "./db";
import { isDocTipo, normalizeTargaInput, type DocTipo, type VehicleDoc } from "./vehicles";

export type VehicleData = {
  marca: string | null;
  modelo: string | null;
  activo: boolean;
  tipo: string | null;
  anio: number | null;
  combustible: string | null;
  vin: string | null;
  choferHabitual: string | null;
  kmRegistrados: number | null;
  proximoServiceKm: number | null;
  notas: string | null;
};
export type Vehicle = VehicleData & {
  id: number; targa: string; docs: VehicleDoc[]; gpsProvider: string | null;
  codigo: string | null; empresa: string | null; estado: string | null; estadoNota: string | null; placaPendiente: boolean;
};

type Row = {
  id: number; targa: string; marca: string | null; modelo: string | null; activo: boolean; tipo: string | null;
  anio: number | null; combustible: string | null; vin: string | null; chofer_habitual: string | null;
  km_registrados: number | null; proximo_service_km: number | null; notas: string | null; gps_provider: string | null;
  codigo: string | null; empresa: string | null; estado: string | null; estado_nota: string | null; placa_pendiente: boolean;
};
type DocRow = { vehicle_id: number; tipo: string; vence: string | null; numero: string | null };

const toVehicle = (r: Row, docs: VehicleDoc[]): Vehicle => ({
  id: r.id, targa: r.targa, marca: r.marca, modelo: r.modelo, activo: r.activo, tipo: r.tipo, anio: r.anio,
  combustible: r.combustible, vin: r.vin, choferHabitual: r.chofer_habitual, kmRegistrados: r.km_registrados,
  proximoServiceKm: r.proximo_service_km, notas: r.notas, docs, gpsProvider: r.gps_provider,
  codigo: r.codigo ?? null, empresa: r.empresa ?? null, estado: r.estado ?? null, estadoNota: r.estado_nota ?? null, placaPendiente: r.placa_pendiente ?? false,
});

const toDocs = (rows: DocRow[]): VehicleDoc[] =>
  rows.filter((d) => isDocTipo(d.tipo)).map((d) => ({ tipo: d.tipo as DocTipo, vence: d.vence, numero: d.numero }));

export async function listVehicles(): Promise<Vehicle[]> {
  await ensureSchema();
  const db = sql();
  const [rows, docs] = (await Promise.all([
    db`SELECT * FROM vehicles ORDER BY activo DESC, targa`,
    db`SELECT vehicle_id, tipo, vence::text AS vence, numero FROM vehicle_docs`,
  ])) as [Row[], DocRow[]];
  return rows.map((r) => toVehicle(r, toDocs(docs.filter((d) => d.vehicle_id === r.id))));
}

export async function getVehicle(id: number): Promise<Vehicle | null> {
  await ensureSchema();
  const db = sql();
  const [rows, docs] = (await Promise.all([
    db`SELECT * FROM vehicles WHERE id = ${id}`,
    db`SELECT vehicle_id, tipo, vence::text AS vence, numero FROM vehicle_docs WHERE vehicle_id = ${id}`,
  ])) as [Row[], DocRow[]];
  if (!rows[0]) return null;
  return toVehicle(rows[0], toDocs(docs));
}

export async function createVehicle(targa: string, d: VehicleData): Promise<number> {
  await ensureSchema();
  const rows = (await sql()`
    INSERT INTO vehicles (targa, marca, modelo, activo, tipo, anio, combustible, vin, chofer_habitual, km_registrados, proximo_service_km, notas)
    VALUES (${normalizeTargaInput(targa)}, ${d.marca}, ${d.modelo}, ${d.activo}, ${d.tipo}, ${d.anio}, ${d.combustible}, ${d.vin},
            ${d.choferHabitual}, ${d.kmRegistrados}, ${d.proximoServiceKm}, ${d.notas})
    RETURNING id`) as { id: number }[];
  return rows[0].id;
}

export async function updateVehicle(id: number, targa: string, d: VehicleData): Promise<void> {
  await ensureSchema();
  await sql()`
    UPDATE vehicles SET targa = ${normalizeTargaInput(targa)}, placa_pendiente = ${normalizeTargaInput(targa).startsWith("PEND-")}, marca = ${d.marca}, modelo = ${d.modelo}, activo = ${d.activo},
      tipo = ${d.tipo}, anio = ${d.anio}, combustible = ${d.combustible}, vin = ${d.vin}, chofer_habitual = ${d.choferHabitual},
      km_registrados = ${d.kmRegistrados}, proximo_service_km = ${d.proximoServiceKm}, notas = ${d.notas}
    WHERE id = ${id}`;
}

export async function deleteVehicle(id: number): Promise<void> {
  await ensureSchema();
  await sql()`DELETE FROM vehicles WHERE id = ${id}`;
}

export async function saveDoc(id: number, tipo: DocTipo, vence: string | null, numero: string | null): Promise<void> {
  await ensureSchema();
  await sql()`
    INSERT INTO vehicle_docs (vehicle_id, tipo, vence, numero) VALUES (${id}, ${tipo}, ${vence}, ${numero})
    ON CONFLICT (vehicle_id, tipo) DO UPDATE SET vence = EXCLUDED.vence, numero = EXCLUDED.numero`;
}

export async function deleteDoc(id: number, tipo: DocTipo): Promise<void> {
  await ensureSchema();
  await sql()`DELETE FROM vehicle_docs WHERE vehicle_id = ${id} AND tipo = ${tipo}`;
}
