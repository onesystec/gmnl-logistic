import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { leerDataUrl } from "@/lib/dataUrl";
import { getWorkerFoto } from "@/lib/workerDocsDb";

// Foto de perfil: solo para quien tiene sesión de administración.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s || s.mc || s.role !== "admin") return new Response("No autorizado", { status: 403 });
  const id = Number((await ctx.params).id);
  if (!dbEnabled() || !Number.isInteger(id)) return new Response("No existe", { status: 404 });
  const crudo = await getWorkerFoto(id);
  const f = crudo && leerDataUrl(crudo);
  if (!f) return new Response("No existe", { status: 404 });
  return new Response(new Uint8Array(f.bytes), { headers: { "Content-Type": f.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" } });
}
