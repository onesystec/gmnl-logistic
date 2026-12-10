import { ensureSchema, sql } from "./db";

// Fotos adicionales de un documento (reverso, otra página…). La foto principal (anverso) sigue en worker_docs / vehicle_docs;
// aquí van las demás, todas las que hagan falta.
export type EntidadFoto = "trabajador" | "vehiculo";
export const isEntidadFoto = (s: unknown): s is EntidadFoto => s === "trabajador" || s === "vehiculo";
export type DocFoto = { id: number; tipo: string; etiqueta: string; esPdf: boolean };

let lista: Promise<void> | null = null;
async function tabla(): Promise<void> {
  await ensureSchema();
  lista ??= (async () => {
    await sql()`
      CREATE TABLE IF NOT EXISTS doc_fotos (
        id SERIAL PRIMARY KEY,
        entidad TEXT NOT NULL CHECK (entidad IN ('trabajador', 'vehiculo')),
        owner_id INTEGER NOT NULL,
        tipo TEXT NOT NULL,
        etiqueta TEXT NOT NULL DEFAULT 'Reverso',
        archivo TEXT NOT NULL,
        miniatura TEXT,
        creado_por TEXT,
        creado_en TIMESTAMPTZ NOT NULL DEFAULT now()
      )`;
    await sql()`CREATE INDEX IF NOT EXISTS doc_fotos_owner ON doc_fotos (entidad, owner_id)`;
  })().catch((e) => { lista = null; throw e; });
  return lista;
}

// owner_id -> fotos de todos sus documentos (sin los archivos).
export async function listDocFotos(entidad: EntidadFoto, ownerId: number): Promise<DocFoto[]> {
  await tabla();
  const r = (await sql()`SELECT id, tipo, etiqueta, archivo LIKE 'data:application/pdf%' AS es_pdf FROM doc_fotos WHERE entidad = ${entidad} AND owner_id = ${ownerId} ORDER BY id`) as { id: number; tipo: string; etiqueta: string; es_pdf: boolean }[];
  return r.map((x) => ({ id: x.id, tipo: x.tipo, etiqueta: x.etiqueta, esPdf: x.es_pdf }));
}

export async function addDocFoto(entidad: EntidadFoto, ownerId: number, tipo: string, etiqueta: string, archivo: string, miniatura: string | null, actor: string): Promise<number> {
  await tabla();
  const r = (await sql()`INSERT INTO doc_fotos (entidad, owner_id, tipo, etiqueta, archivo, miniatura, creado_por) VALUES (${entidad}, ${ownerId}, ${tipo}, ${etiqueta}, ${archivo}, ${miniatura}, ${actor}) RETURNING id`) as { id: number }[];
  return r[0].id;
}

export async function getDocFoto(id: number): Promise<{ entidad: EntidadFoto; ownerId: number; tipo: string; etiqueta: string; archivo: string; miniatura: string | null } | null> {
  await tabla();
  const r = (await sql()`SELECT entidad, owner_id, tipo, etiqueta, archivo, miniatura FROM doc_fotos WHERE id = ${id}`) as { entidad: EntidadFoto; owner_id: number; tipo: string; etiqueta: string; archivo: string; miniatura: string | null }[];
  return r[0] ? { entidad: r[0].entidad, ownerId: r[0].owner_id, tipo: r[0].tipo, etiqueta: r[0].etiqueta, archivo: r[0].archivo, miniatura: r[0].miniatura } : null;
}

export async function deleteDocFoto(id: number): Promise<void> {
  await tabla();
  await sql()`DELETE FROM doc_fotos WHERE id = ${id}`;
}
