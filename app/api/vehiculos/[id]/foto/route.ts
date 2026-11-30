import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { leerDataUrl } from "@/lib/dataUrl";
import { getFoto } from "@/lib/vehiclesDb";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s || s.mc) return new Response("No autorizado", { status: 401 });
  const id = Number((await ctx.params).id);
  if (!dbEnabled() || !Number.isInteger(id)) return new Response("No existe", { status: 404 });
  const crudo = await getFoto(id);
  const f = crudo && leerDataUrl(crudo);
  if (!f) return new Response("No existe", { status: 404 });
  return new Response(new Uint8Array(f.bytes), { headers: { "Content-Type": f.mime, "Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff" } });
}
