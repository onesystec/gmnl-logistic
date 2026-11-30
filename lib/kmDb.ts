import { ensureSchema, sql } from "./db";
import { canon } from "./verification";
import type { KmFila } from "./km";

type Raw = { targa: string; dia: string; km: string | number; fuente: string; prueba: boolean };
const toFila = (r: Raw): KmFila => ({ targa: r.targa, dia: String(r.dia).slice(0, 10), km: Number(r.km), fuente: r.fuente, prueba: r.prueba });

// Guarda km de un día. Repetir el mismo día no duplica: lo actualiza (idempotente).
export async function guardarKm(dia: string, filas: { targa: string; km: number; horas?: number; viajes?: number }[], fuente: string, prueba: boolean): Promise<number> {
  await ensureSchema();
  const db = sql();
  const util = filas.filter((f) => canon(f.targa));
  if (util.length === 0) return 0;
  const ops = util.map((f) => db`
    INSERT INTO vehiculo_km (targa, dia, km, horas, viajes, fuente, prueba, actualizado_en)
    VALUES (${canon(f.targa)}, ${dia}, ${f.km}, ${f.horas ?? null}, ${f.viajes ?? null}, ${fuente}, ${prueba}, now())
    ON CONFLICT (targa, dia, fuente) DO UPDATE SET km = EXCLUDED.km, horas = EXCLUDED.horas, viajes = EXCLUDED.viajes, prueba = EXCLUDED.prueba, actualizado_en = now()`);
  await db.transaction(ops);
  return util.length;
}

export async function kmDeVehiculo(targa: string, desde: string, hasta: string): Promise<KmFila[]> {
  await ensureSchema();
  const rows = (await sql()`SELECT targa, dia::text AS dia, km, fuente, prueba FROM vehiculo_km WHERE targa = ${canon(targa)} AND dia BETWEEN ${desde}::date AND ${hasta}::date ORDER BY dia`) as Raw[];
  return rows.map(toFila);
}

export async function kmDeTodos(desde: string, hasta: string): Promise<KmFila[]> {
  await ensureSchema();
  const rows = (await sql()`SELECT targa, dia::text AS dia, km, fuente, prueba FROM vehiculo_km WHERE dia BETWEEN ${desde}::date AND ${hasta}::date ORDER BY targa, dia`) as Raw[];
  return rows.map(toFila);
}

export async function diasConDatos(desde: string, hasta: string): Promise<Set<string>> {
  await ensureSchema();
  const rows = (await sql()`SELECT DISTINCT dia::text AS dia FROM vehiculo_km WHERE dia BETWEEN ${desde}::date AND ${hasta}::date`) as { dia: string }[];
  return new Set(rows.map((r) => r.dia.slice(0, 10)));
}

export async function ponerKmBase(id: number, km: number | null, desde: string | null): Promise<void> {
  await ensureSchema();
  await sql()`UPDATE vehicles SET km_base = ${km}, km_base_desde = ${desde} WHERE id = ${id}`;
}

export async function leerKmBase(id: number): Promise<{ km: number | null; desde: string | null }> {
  await ensureSchema();
  const r = (await sql()`SELECT km_base, km_base_desde::text AS d FROM vehicles WHERE id = ${id}`) as { km_base: number | null; d: string | null }[];
  return { km: r[0]?.km_base ?? null, desde: r[0]?.d ? r[0].d.slice(0, 10) : null };
}
