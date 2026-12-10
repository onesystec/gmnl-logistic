import { ensureSchema, sql } from "./db";

// Reconocimientos al personal (empleado del mes, aniversario, buen trabajo…). Se ven en Cumpleaños y reconocimientos.
export type Reconocimiento = { id: number; trabajadorId: number; fecha: string; titulo: string; detalle: string | null };

let lista: Promise<void> | null = null;
async function tabla(): Promise<void> {
  await ensureSchema();
  lista ??= (async () => {
    await sql()`
      CREATE TABLE IF NOT EXISTS reconocimientos (
        id SERIAL PRIMARY KEY,
        trabajador_id INTEGER NOT NULL,
        fecha DATE NOT NULL,
        titulo TEXT NOT NULL,
        detalle TEXT,
        creado_por TEXT,
        creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
    await sql()`CREATE INDEX IF NOT EXISTS reconocimientos_fecha ON reconocimientos (fecha)`;
  })().catch((e) => { lista = null; throw e; });
  return lista;
}

// Los de un mes (anio, mes 1–12), por fecha.
export async function listReconocimientosMes(anio: number, mes: number): Promise<Reconocimiento[]> {
  await tabla();
  const desde = `${anio}-${String(mes).padStart(2, "0")}-01`;
  const r = (await sql()`SELECT id, trabajador_id, fecha::text AS fecha, titulo, detalle FROM reconocimientos
    WHERE fecha >= ${desde}::date AND fecha < (${desde}::date + INTERVAL '1 month') ORDER BY fecha, id`) as { id: number; trabajador_id: number; fecha: string; titulo: string; detalle: string | null }[];
  return r.map((x) => ({ id: x.id, trabajadorId: x.trabajador_id, fecha: x.fecha, titulo: x.titulo, detalle: x.detalle }));
}

export async function addReconocimiento(trabajadorId: number, fecha: string, titulo: string, detalle: string | null, actor: string): Promise<number> {
  await tabla();
  const r = (await sql()`INSERT INTO reconocimientos (trabajador_id, fecha, titulo, detalle, creado_por) VALUES (${trabajadorId}, ${fecha}::date, ${titulo}, ${detalle}, ${actor}) RETURNING id`) as { id: number }[];
  return r[0].id;
}

export async function deleteReconocimiento(id: number): Promise<Reconocimiento | null> {
  await tabla();
  const r = (await sql()`DELETE FROM reconocimientos WHERE id = ${id} RETURNING id, trabajador_id, fecha::text AS fecha, titulo, detalle`) as { id: number; trabajador_id: number; fecha: string; titulo: string; detalle: string | null }[];
  return r[0] ? { id: r[0].id, trabajadorId: r[0].trabajador_id, fecha: r[0].fecha, titulo: r[0].titulo, detalle: r[0].detalle } : null;
}
