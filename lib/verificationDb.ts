import { audit } from "./auditDb";
import { ensureSchema, sql } from "./db";

export async function listReviewed(): Promise<Set<string>> {
  await ensureSchema();
  const rows = (await sql()`SELECT id FROM verificacion_revisadas`) as { id: string }[];
  return new Set(rows.map((r) => r.id));
}

export async function markReviewed(id: string, titulo: string, actor: string): Promise<void> {
  await ensureSchema();
  await sql()`INSERT INTO verificacion_revisadas (id, revisado_por) VALUES (${id}, ${actor}) ON CONFLICT (id) DO NOTHING`;
  await audit({ usuario: actor, entidad: "verificacion", entidadId: id, accion: "editar", despues: { revisado: true }, detalles: { hallazgo: titulo } });
}

export async function unmarkReviewed(id: string, actor: string): Promise<void> {
  await ensureSchema();
  await sql()`DELETE FROM verificacion_revisadas WHERE id = ${id}`;
  await audit({ usuario: actor, entidad: "verificacion", entidadId: id, accion: "editar", antes: { revisado: true }, despues: { revisado: false } });
}
