import { getSession } from "@/lib/auth";
import { audit } from "@/lib/auditDb";
import { dbEnabled } from "@/lib/db";
import { leerDataUrl } from "@/lib/dataUrl";
import { isPersonaDocTipo } from "@/lib/personaDocs";
import { getWorkerDocArchivo } from "@/lib/workerDocsDb";
import { getWorker } from "@/lib/workersDb";
import { nombreCompleto } from "@/lib/workers";

// Ver el archivo de un documento personal: solo administración, y cada vez queda anotado en Actividad (quién lo vio).
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; tipo: string }> }) {
  const s = await getSession();
  if (!s || s.mc || s.role !== "admin") return new Response("No autorizado", { status: 403 });
  const { id: idRaw, tipo } = await ctx.params;
  const id = Number(idRaw);
  if (!dbEnabled() || !Number.isInteger(id) || !isPersonaDocTipo(tipo)) return new Response("No existe", { status: 404 });
  const d = await getWorkerDocArchivo(id, tipo);
  const f = d && leerDataUrl(d.archivo);
  if (!f) return new Response("No existe", { status: 404 });
  const w = await getWorker(id);
  await audit({ usuario: s.email, entidad: "acceso_documento_personal", entidadId: w ? nombreCompleto(w) : String(id), accion: "editar", detalles: { documento: tipo, accion: "visto" } });
  return new Response(new Uint8Array(f.bytes), {
    headers: { "Content-Type": f.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox", "Content-Disposition": "inline" },
  });
}
