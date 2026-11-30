import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { leerDataUrl } from "@/lib/dataUrl";
import { isDocTipo } from "@/lib/vehicles";
import { getDocArchivo } from "@/lib/vehiclesDb";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string; tipo: string }> }) {
  const s = await getSession();
  if (!s || s.mc) return new Response("No autorizado", { status: 401 });
  const { id: idRaw, tipo } = await ctx.params;
  const id = Number(idRaw);
  if (!dbEnabled() || !Number.isInteger(id) || !isDocTipo(tipo)) return new Response("No existe", { status: 404 });
  const d = await getDocArchivo(id, tipo);
  const f = d && leerDataUrl(d.archivo);
  if (!f) return new Response("No existe", { status: 404 });
  return new Response(new Uint8Array(f.bytes), {
    headers: { "Content-Type": f.mime, "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "sandbox", "Content-Disposition": "inline" },
  });
}
