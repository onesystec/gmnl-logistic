import { ensureSchema, sql } from "./db";
import type { Accion, EventApp } from "./events";

export type EventRow = {
  id: number;
  eventoId: string;
  app: EventApp;
  entidad: string;
  entidadId: string;
  accion: Accion;
  usuario: string | null;
  fecha: string;
  recibidoEn: string;
  antes: Record<string, unknown> | null;
  despues: Record<string, unknown> | null;
  detalles: Record<string, unknown> | null;
};

type Raw = {
  id: string | number; evento_id: string; app: EventApp; entidad: string; entidad_id: string; accion: Accion; usuario: string | null;
  fecha: string | Date; recibido_en: string | Date; antes: Record<string, unknown> | null; despues: Record<string, unknown> | null;
  detalles: Record<string, unknown> | null;
};

const iso = (v: string | Date) => new Date(v).toISOString();
const toRow = (r: Raw): EventRow => ({
  id: Number(r.id), eventoId: r.evento_id, app: r.app, entidad: r.entidad, entidadId: r.entidad_id, accion: r.accion,
  usuario: r.usuario, fecha: iso(r.fecha), recibidoEn: iso(r.recibido_en), antes: r.antes, despues: r.despues, detalles: r.detalles,
});

export const PAGE_SIZE = 50;

export type Filters = { app: string | null; usuario: string | null; entidad: string | null; desde: string | null; hasta: string | null };

// Los filtros opcionales van como parámetros (nunca pegados al texto de la consulta).
export async function listEvents(f: Filters, page = 1): Promise<{ rows: EventRow[]; total: number }> {
  await ensureSchema();
  const db = sql();
  const offset = (Math.max(1, page) - 1) * PAGE_SIZE;
  const rows = (await db`
    SELECT * FROM eventos
    WHERE (${f.app}::text IS NULL OR app = ${f.app})
      AND (${f.entidad}::text IS NULL OR entidad = ${f.entidad})
      AND (${f.usuario}::text IS NULL OR usuario ILIKE '%' || ${f.usuario} || '%')
      AND (${f.desde}::timestamptz IS NULL OR fecha >= ${f.desde}::timestamptz)
      AND (${f.hasta}::timestamptz IS NULL OR fecha < ${f.hasta}::timestamptz)
    ORDER BY fecha DESC, id DESC
    LIMIT ${PAGE_SIZE} OFFSET ${offset}`) as Raw[];
  const count = (await db`
    SELECT count(*)::int AS n FROM eventos
    WHERE (${f.app}::text IS NULL OR app = ${f.app})
      AND (${f.entidad}::text IS NULL OR entidad = ${f.entidad})
      AND (${f.usuario}::text IS NULL OR usuario ILIKE '%' || ${f.usuario} || '%')
      AND (${f.desde}::timestamptz IS NULL OR fecha >= ${f.desde}::timestamptz)
      AND (${f.hasta}::timestamptz IS NULL OR fecha < ${f.hasta}::timestamptz)`) as { n: number }[];
  return { rows: rows.map(toRow), total: count[0]?.n ?? 0 };
}

export async function getEvent(id: number): Promise<EventRow | null> {
  await ensureSchema();
  const rows = (await sql()`SELECT * FROM eventos WHERE id = ${id}`) as Raw[];
  return rows[0] ? toRow(rows[0]) : null;
}

export async function filterOptions(): Promise<{ usuarios: string[]; entidades: string[] }> {
  await ensureSchema();
  const db = sql();
  const u = (await db`SELECT DISTINCT usuario FROM eventos WHERE usuario IS NOT NULL ORDER BY usuario LIMIT 200`) as { usuario: string }[];
  const e = (await db`SELECT DISTINCT entidad FROM eventos ORDER BY entidad LIMIT 100`) as { entidad: string }[];
  return { usuarios: u.map((x) => x.usuario), entidades: e.map((x) => x.entidad) };
}

// Avisos nuevos para este usuario: eventos que llegaron después de la última vez que miró /actividad.
export async function unseen(email: string): Promise<{ nuevos: number; ultimos: EventRow[] }> {
  await ensureSchema();
  const db = sql();
  const v = (await db`SELECT last_id FROM actividad_vista WHERE email = ${email.toLowerCase()}`) as { last_id: string | number }[];
  const last = Number(v[0]?.last_id ?? 0);
  const n = (await db`SELECT count(*)::int AS n FROM eventos WHERE id > ${last}`) as { n: number }[];
  const rows = (await db`SELECT * FROM eventos WHERE id > ${last} ORDER BY id DESC LIMIT 3`) as Raw[];
  return { nuevos: n[0]?.n ?? 0, ultimos: rows.map(toRow) };
}

export async function markSeen(email: string): Promise<void> {
  await ensureSchema();
  await sql()`
    INSERT INTO actividad_vista (email, last_id) VALUES (${email.toLowerCase()}, COALESCE((SELECT max(id) FROM eventos), 0))
    ON CONFLICT (email) DO UPDATE SET last_id = EXCLUDED.last_id`;
}
