import { audit } from "./auditDb";
import { ensureSchema, sql } from "./db";

// Anota en Actividad que alguien abrió un documento. Si la misma persona ya lo abrió en los últimos 10 minutos no se repite
// (una miniatura y su visor no llenan la actividad de avisos iguales).
export async function anotarVistaDocumento(usuario: string, entidad: "acceso_documento_personal" | "acceso_documento_vehiculo", entidadId: string, documento: string): Promise<void> {
  try {
    await ensureSchema();
    const r = (await sql()`
      SELECT 1 FROM eventos WHERE entidad = ${entidad} AND entidad_id = ${entidadId} AND usuario = ${usuario}
        AND detalles->>'documento' = ${documento} AND fecha > now() - interval '10 minutes' LIMIT 1`) as unknown[];
    if (r.length) return;
    await audit({ usuario, entidad, entidadId, accion: "editar", detalles: { documento, accion: "visto" } });
  } catch { /* no debe romper la vista */ }
}

// Cabeceras para servir un archivo guardado. Un PDF no puede ir con «sandbox» (el visor del navegador no lo abriría); una imagen sí.
export function cabecerasArchivo(mime: string, descargar: boolean, nombre: string): Record<string, string> {
  const h: Record<string, string> = { "Content-Type": mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
  if (mime !== "application/pdf") h["Content-Security-Policy"] = "sandbox";
  h["Content-Disposition"] = descargar ? `attachment; filename="${nombre.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, 80)}"` : "inline";
  return h;
}
