import { ensureSchema, sql } from "./db";
import { isPersonaDocTipo, type PersonaDocTipo } from "./personaDocs";

export type WorkerDoc = { tipo: PersonaDocTipo; vence: string | null; numero: string | null; inicio: string | null; autoridad: string | null; nombreOriginal: string | null; tieneArchivo: boolean; esPdf: boolean; tieneMiniatura: boolean };
type Row = { worker_id: number; tipo: string; vence: string | null; numero: string | null; inicio: string | null; autoridad: string | null; nombre_original: string | null; tiene_archivo: boolean; es_pdf: boolean; tiene_miniatura: boolean };
const SEL = "worker_id, tipo, vence::text AS vence, numero, inicio::text AS inicio, autoridad, nombre_original, (archivo IS NOT NULL) AS tiene_archivo";
const toDoc = (r: Row): WorkerDoc => ({ tipo: r.tipo as PersonaDocTipo, vence: r.vence, numero: r.numero, inicio: r.inicio, autoridad: r.autoridad, nombreOriginal: r.nombre_original, tieneArchivo: r.tiene_archivo, esPdf: r.es_pdf, tieneMiniatura: r.tiene_miniatura });

export async function listWorkerDocs(workerId: number): Promise<WorkerDoc[]> {
  await ensureSchema();
  const rows = (await sql()`SELECT worker_id, tipo, vence::text AS vence, numero, inicio::text AS inicio, autoridad, nombre_original, (archivo IS NOT NULL) AS tiene_archivo, coalesce(archivo LIKE 'data:application/pdf%', false) AS es_pdf, (miniatura IS NOT NULL) AS tiene_miniatura FROM worker_docs WHERE worker_id = ${workerId}`) as Row[];
  return rows.filter((r) => isPersonaDocTipo(r.tipo)).map(toDoc);
}

// Una sola consulta para todas las tarjetas: worker_id -> documentos (sin archivos ni números).
export async function listAllWorkerDocs(): Promise<Map<number, { tipo: PersonaDocTipo; vence: string | null }[]>> {
  await ensureSchema();
  const rows = (await sql()`SELECT worker_id, tipo, vence::text AS vence FROM worker_docs`) as { worker_id: number; tipo: string; vence: string | null }[];
  const out = new Map<number, { tipo: PersonaDocTipo; vence: string | null }[]>();
  for (const r of rows) if (isPersonaDocTipo(r.tipo)) out.set(r.worker_id, [...(out.get(r.worker_id) ?? []), { tipo: r.tipo, vence: r.vence }]);
  return out;
}

export type DocExtraP = { miniatura?: string | null; inicio?: string | null; autoridad?: string | null; archivo?: string | null; nombreOriginal?: string | null; actor?: string };

// Guarda el documento; el anterior de ese tipo pasa al historial. Sin archivo nuevo se conserva el que había.
export async function saveWorkerDoc(workerId: number, tipo: PersonaDocTipo, vence: string | null, numero: string | null, x: DocExtraP = {}): Promise<void> {
  await ensureSchema();
  const db = sql();
  await db`
    INSERT INTO worker_docs_historial (worker_id, tipo, vence, numero, inicio, autoridad, archivo, nombre_original, archivado_por)
    SELECT worker_id, tipo, vence, numero, inicio, autoridad, archivo, nombre_original, ${x.actor ?? null}
    FROM worker_docs WHERE worker_id = ${workerId} AND tipo = ${tipo} AND (archivo IS NOT NULL OR vence IS NOT NULL OR numero IS NOT NULL)`;
  await db`
    INSERT INTO worker_docs (worker_id, tipo, vence, numero, inicio, autoridad, archivo, nombre_original, miniatura)
    VALUES (${workerId}, ${tipo}, ${vence}, ${numero}, ${x.inicio ?? null}, ${x.autoridad ?? null}, ${x.archivo ?? null}, ${x.nombreOriginal ?? null}, ${x.miniatura ?? null})
    ON CONFLICT (worker_id, tipo) DO UPDATE SET vence = EXCLUDED.vence, numero = EXCLUDED.numero, inicio = EXCLUDED.inicio,
      autoridad = COALESCE(EXCLUDED.autoridad, worker_docs.autoridad),
      archivo = COALESCE(EXCLUDED.archivo, worker_docs.archivo), nombre_original = COALESCE(EXCLUDED.nombre_original, worker_docs.nombre_original),
      miniatura = CASE WHEN EXCLUDED.archivo IS NOT NULL THEN EXCLUDED.miniatura ELSE worker_docs.miniatura END`;
}

export async function getWorkerDocArchivo(workerId: number, tipo: PersonaDocTipo): Promise<{ archivo: string; nombre: string | null } | null> {
  await ensureSchema();
  const r = (await sql()`SELECT archivo, nombre_original FROM worker_docs WHERE worker_id = ${workerId} AND tipo = ${tipo}`) as { archivo: string | null; nombre_original: string | null }[];
  return r[0]?.archivo ? { archivo: r[0].archivo, nombre: r[0].nombre_original } : null;
}

export async function setWorkerFoto(workerId: number, dataUrl: string): Promise<void> {
  await ensureSchema();
  await sql()`UPDATE workers SET foto = ${dataUrl} WHERE id = ${workerId}`;
}
export async function getWorkerFoto(workerId: number): Promise<string | null> {
  await ensureSchema();
  return ((await sql()`SELECT foto FROM workers WHERE id = ${workerId}`) as { foto: string | null }[])[0]?.foto ?? null;
}

export type HistorialPersona = { tipo: string; vence: string | null; numero: string | null; archivadoEn: string; archivadoPor: string | null };
export async function listWorkerHistorial(workerId: number): Promise<HistorialPersona[]> {
  await ensureSchema();
  const r = (await sql()`SELECT tipo, vence::text AS vence, numero, archivado_en::text AS en, archivado_por FROM worker_docs_historial WHERE worker_id = ${workerId} ORDER BY archivado_en DESC LIMIT 20`) as { tipo: string; vence: string | null; numero: string | null; en: string; archivado_por: string | null }[];
  return r.map((x) => ({ tipo: x.tipo, vence: x.vence, numero: x.numero, archivadoEn: x.en.slice(0, 10), archivadoPor: x.archivado_por }));
}

// Datos de la ficha que el admin aceptó del documento (solo los indicados).
export async function aplicarDatosPersona(workerId: number, d: { documento?: string | null; fechaNacimiento?: string | null; lugarNacimiento?: string | null; nacionalidad?: string | null; direccion?: string | null }): Promise<void> {
  await ensureSchema();
  const db = sql();
  if (d.documento !== undefined) await db`UPDATE workers SET documento = ${d.documento} WHERE id = ${workerId}`;
  if (d.fechaNacimiento !== undefined) await db`UPDATE workers SET fecha_nacimiento = ${d.fechaNacimiento}::date WHERE id = ${workerId}`;
  if (d.lugarNacimiento !== undefined) await db`UPDATE workers SET lugar_nacimiento = ${d.lugarNacimiento} WHERE id = ${workerId}`;
  if (d.nacionalidad !== undefined) await db`UPDATE workers SET nacionalidad = ${d.nacionalidad} WHERE id = ${workerId}`;
  if (d.direccion !== undefined) await db`UPDATE workers SET direccion = ${d.direccion} WHERE id = ${workerId}`;
}

export async function getWorkerDocMiniatura(workerId: number, tipo: PersonaDocTipo): Promise<string | null> {
  await ensureSchema();
  return ((await sql()`SELECT miniatura FROM worker_docs WHERE worker_id = ${workerId} AND tipo = ${tipo}`) as { miniatura: string | null }[])[0]?.miniatura ?? null;
}
