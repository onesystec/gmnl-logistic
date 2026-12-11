import { getSession } from "@/lib/auth";
import { avisarFlota, avisarPersonal } from "@/lib/avisoFlota";
import { appsDePersona } from "@/lib/personalAppsDb";
import { dbEnabled } from "@/lib/db";
import { isAccionEliminar } from "@/lib/eliminar";
import { archivarTrabajador, borrarDocumentoTrabajador, quitarArchivoDocTrabajador, quitarFotoTrabajador, archivarVehiculo, borrarDocumento, eliminarTrabajador, eliminarVehiculo, quitarArchivoDoc, quitarFoto } from "@/lib/eliminarDb";
import { isDocTipo } from "@/lib/vehicles";
import { isPersonaDocTipo } from "@/lib/personaDocs";

const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

// Eliminaciones y bajas. Solo administradores. Cada una deja su evento en Actividad (quién y qué había antes).
export async function POST(req: Request) {
  const s = await getSession();
  if (!s || s.mc) return json({ error: "No autorizado" }, 401);
  if (s.role !== "admin") return json({ error: "Solo los administradores pueden eliminar." }, 403);
  if (!dbEnabled()) return json({ error: "La base de datos no está conectada." }, 503);
  const b = (await req.json().catch(() => null)) as { accion?: string; id?: unknown; tipo?: string; confirmacion?: string } | null;
  const id = Number(b?.id);
  if (!b?.accion || !isAccionEliminar(b.accion) || !Number.isInteger(id) || id <= 0) return json({ error: "Petición no válida." }, 400);
  const tipo = b.tipo ?? "";
  try {
    const appsAntes = b.accion.startsWith("trabajador") ? await appsDePersona(id).catch(() => []) : [];
    const r =
      b.accion === "foto" ? await quitarFoto(id, s.email)
      : b.accion === "archivo_doc" ? (isDocTipo(tipo) ? await quitarArchivoDoc(id, tipo, s.email) : null)
      : b.accion === "documento" ? (isDocTipo(tipo) ? await borrarDocumento(id, tipo, s.email) : null)
      : b.accion === "vehiculo_archivar" ? await archivarVehiculo(id, s.email)
      : b.accion === "vehiculo_eliminar" ? await eliminarVehiculo(id, String(b.confirmacion ?? ""), s.email)
      : b.accion === "trabajador_foto" ? await quitarFotoTrabajador(id, s.email)
      : b.accion === "trabajador_archivo_doc" ? (isPersonaDocTipo(tipo) ? await quitarArchivoDocTrabajador(id, tipo, s.email) : null)
      : b.accion === "trabajador_documento" ? (isPersonaDocTipo(tipo) ? await borrarDocumentoTrabajador(id, tipo, s.email) : null)
      : b.accion === "trabajador_archivar" ? await archivarTrabajador(id, s.email)
      : await eliminarTrabajador(id, String(b.confirmacion ?? ""), s.email);
    if (!r) return json({ error: "Tipo de documento no válido." }, 400);
    if (r.ok && appsAntes.length) await avisarPersonal(appsAntes, id, s.email);
    if (r.ok && !b.accion.startsWith("trabajador") && b.accion !== "foto") await avisarFlota(String(id), b.accion === "vehiculo_eliminar" ? "borrar" : "editar", s.email);
    return r.ok ? json({ ok: true, resumen: r.resumen }) : json({ error: r.error }, r.status);
  } catch (e) {
    console.error("Eliminación fallida", e);
    return json({ error: "No se pudo completar. No se cambió nada. Inténtalo de nuevo." }, 500);
  }
}
