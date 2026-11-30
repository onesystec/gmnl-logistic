import { ensureSchema, sql } from "./db";
import type { HubEvent } from "./events";

// Guarda el evento. Si esa app ya lo había enviado (mismo id) no se guarda otra vez: devuelve duplicado=true.
export async function saveEvent(e: HubEvent): Promise<{ duplicado: boolean; id: number | null }> {
  await ensureSchema();
  const rows = (await sql()`
    INSERT INTO eventos (evento_id, app, entidad, entidad_id, accion, usuario, fecha, antes, despues, detalles)
    VALUES (${e.id}, ${e.app}, ${e.entidad}, ${e.entidadId}, ${e.accion}, ${e.usuario}, ${e.fecha},
            ${e.antes === null ? null : JSON.stringify(e.antes)}::jsonb,
            ${e.despues === null ? null : JSON.stringify(e.despues)}::jsonb,
            ${e.detalles === null ? null : JSON.stringify(e.detalles)}::jsonb)
    ON CONFLICT (app, evento_id) DO NOTHING
    RETURNING id`) as { id: string | number }[];
  return rows[0] ? { duplicado: false, id: Number(rows[0].id) } : { duplicado: true, id: null };
}
