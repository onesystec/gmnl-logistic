import { getSession } from "@/lib/auth";
import { anotarVistaDocumento, cabecerasArchivo } from "@/lib/accesoDocs";
import { dbEnabled } from "@/lib/db";
import { leerDataUrl } from "@/lib/dataUrl";
import { getDocFoto } from "@/lib/docFotosDb";

// Archivo de una foto adicional. `?mini=1` = miniatura; `?dl=1` = descargar. Las de trabajadores solo las ve administración
// y cada apertura queda anotada en Actividad, igual que el documento principal.
export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s || s.mc) return new Response("No autorizado", { status: 403 });
  const id = Number((await ctx.params).id);
  if (!dbEnabled() || !Number.isInteger(id)) return new Response("No existe", { status: 404 });
  const f = await getDocFoto(id);
  if (!f) return new Response("No existe", { status: 404 });
  if (f.entidad === "trabajador" && s.role !== "admin") return new Response("No autorizado", { status: 403 });
  const q = new URL(req.url).searchParams;
  const mini = q.get("mini") === "1";
  const d = leerDataUrl(mini ? f.miniatura ?? f.archivo : f.archivo);
  if (!d) return new Response("No existe", { status: 404 });
  if (!mini) await anotarVistaDocumento(s.email, f.entidad === "trabajador" ? "acceso_documento_personal" : "acceso_documento_vehiculo", String(f.ownerId), `${f.tipo} (${f.etiqueta})`);
  return new Response(new Uint8Array(d.bytes), { headers: cabecerasArchivo(d.mime, q.get("dl") === "1", `${f.tipo}-${f.etiqueta}.${d.mime === "application/pdf" ? "pdf" : "jpg"}`) });
}
