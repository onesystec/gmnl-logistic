import { NextResponse } from "next/server";
import { listAssignments } from "@/lib/assignDb";
import { dbEnabled } from "@/lib/db";
import { leerDataUrl } from "@/lib/dataUrl";
import { appForKey, isHubApp } from "@/lib/hubApps";
import { getFoto } from "@/lib/vehiclesDb";

// Foto del vehículo, para la app que lo tiene con «Ver». La app llama con SU clave (x-integration-key).
export async function GET(req: Request, ctx: { params: Promise<{ app: string; id: string }> }) {
  const { app, id: idRaw } = await ctx.params;
  if (!isHubApp(app)) return NextResponse.json({ error: "App desconocida" }, { status: 404 });
  const who = appForKey(req.headers.get("x-integration-key"));
  if (!who || who.app !== app) return NextResponse.json({ error: "Clave de integración inválida para esta app" }, { status: 401 });
  if (!dbEnabled()) return NextResponse.json({ error: "Base de datos no conectada en el hub" }, { status: 503 });
  const id = Number(idRaw);
  if (!Number.isInteger(id)) return NextResponse.json({ error: "No existe" }, { status: 404 });
  const asig = await listAssignments();
  if (!asig.get(id)?.[app]?.ver) return NextResponse.json({ error: "No existe" }, { status: 404 });
  const crudo = await getFoto(id);
  const f = crudo && leerDataUrl(crudo);
  if (!f) return NextResponse.json({ error: "No existe" }, { status: 404 });
  return new Response(new Uint8Array(f.bytes), { headers: { "Content-Type": f.mime, "Cache-Control": "no-store" } });
}
