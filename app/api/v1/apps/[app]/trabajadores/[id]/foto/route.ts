import { NextResponse } from "next/server";
import { audit } from "@/lib/auditDb";
import { leerDataUrl, MAX_FOTO, validarDataUrl } from "@/lib/dataUrl";
import { autorizarApp, usuarioDeApp } from "@/lib/personalApi";
import { personaEnApp } from "@/lib/personalAppsDb";
import { nombreCompleto } from "@/lib/workers";
import { getWorker } from "@/lib/workersDb";
import { getWorkerFoto, setWorkerFoto } from "@/lib/workerDocsDb";

type Ctx = { params: Promise<{ app: string; id: string }> };

export async function GET(req: Request, ctx: Ctx) {
  const { app: appRaw, id: idRaw } = await ctx.params;
  const a = autorizarApp(req, appRaw);
  if (a instanceof NextResponse) return a;
  const id = Number(idRaw);
  if (!Number.isInteger(id) || !(await personaEnApp(id, a.app))) return NextResponse.json({ error: "No existe" }, { status: 404 });
  const foto = await getWorkerFoto(id);
  const f = foto && leerDataUrl(foto);
  if (!f) return NextResponse.json({ error: "No existe" }, { status: 404 });
  return new Response(new Uint8Array(f.bytes), { headers: { "Content-Type": f.mime, "Cache-Control": "no-store" } });
}

// La app reenvía la foto de perfil que se subió allí. Cuerpo JSON: { foto: data URL (JPG, PNG o WEBP), soloSiFalta?: true }.
export async function POST(req: Request, ctx: Ctx) {
  const { app: appRaw, id: idRaw } = await ctx.params;
  const a = autorizarApp(req, appRaw);
  if (a instanceof NextResponse) return a;
  const id = Number(idRaw);
  if (!Number.isInteger(id) || !(await personaEnApp(id, a.app))) return NextResponse.json({ error: "No existe" }, { status: 404 });
  const b = (await req.json().catch(() => null)) as { foto?: unknown; soloSiFalta?: unknown } | null;
  const foto = typeof b?.foto === "string" ? validarDataUrl(b.foto, MAX_FOTO, false) : null;
  if (!foto) return NextResponse.json({ error: "Foto no válida o demasiado grande" }, { status: 400 });
  const w = await getWorker(id);
  if (!w) return NextResponse.json({ error: "No existe" }, { status: 404 });
  if (b?.soloSiFalta === true && w.tieneFoto) return NextResponse.json({ guardado: false, motivo: "GMNL ya tiene foto" }, { status: 409 });
  await setWorkerFoto(id, foto);
  const actor = usuarioDeApp(req, a.app);
  await audit({ usuario: actor, entidad: "foto_trabajador", entidadId: nombreCompleto(w), accion: "editar", despues: { foto: "nueva" }, detalles: { origen: actor } });
  return NextResponse.json({ guardado: true });
}
