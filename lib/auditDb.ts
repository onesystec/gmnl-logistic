import { randomUUID } from "node:crypto";
import { ensureSchema, sql } from "./db";

// Registra en la actividad un cambio hecho dentro del propio hub (app = "gmnl"): quién, qué, antes y después.
// Si no se puede guardar, no rompe lo que se estaba haciendo.
export async function audit(e: {
  usuario: string;
  entidad: string;
  entidadId: string;
  accion: "crear" | "editar" | "borrar";
  antes?: Record<string, unknown> | null;
  despues?: Record<string, unknown> | null;
  detalles?: Record<string, unknown> | null;
}): Promise<void> {
  try {
    await ensureSchema();
    const j = (v: Record<string, unknown> | null | undefined) => (v ? JSON.stringify(v) : null);
    await sql()`
      INSERT INTO eventos (evento_id, app, entidad, entidad_id, accion, usuario, fecha, antes, despues, detalles)
      VALUES (${randomUUID()}, 'gmnl', ${e.entidad}, ${e.entidadId}, ${e.accion}, ${e.usuario}, now(),
              ${j(e.antes)}::jsonb, ${j(e.despues)}::jsonb, ${j(e.detalles)}::jsonb)`;
  } catch (err) {
    console.error("No se pudo registrar en la actividad", err);
  }
}
