import { getSession } from "@/lib/auth";
import { anotarVistaDocumento, cabecerasArchivo } from "@/lib/accesoDocs";
import { dbEnabled } from "@/lib/db";
import { leerDataUrl } from "@/lib/dataUrl";
import { isPersonaDocTipo } from "@/lib/personaDocs";
import { getWorkerDocArchivo, getWorkerDocMiniatura } from "@/lib/workerDocsDb";
import { getWorker } from "@/lib/workersDb";
import { nombreCompleto } from "@/lib/workers";

// Archivo de un documento personal: solo administración. `?mini=1` = miniatura ligera; `?dl=1` = descargar.
// Cada apertura queda anotada en Actividad (quién y cuál), sin repetirse dentro de 10 minutos.
export async function GET(req: Request, ctx: { params: Promise<{ id: string; tipo: string }> }) {
  const s = await getSession();
  if (!s || s.mc || s.role !== "admin") return new Response("No autorizado", { status: 403 });
  const { id: idRaw, tipo } = await ctx.params;
  const id = Number(idRaw);
  if (!dbEnabled() || !Number.isInteger(id) || !isPersonaDocTipo(tipo)) return new Response("No existe", { status: 404 });
  const q = new URL(req.url).searchParams;
  const crudo = q.get("mini") === "1" ? ((await getWorkerDocMiniatura(id, tipo)) ?? (await getWorkerDocArchivo(id, tipo))?.archivo ?? null) : (await getWorkerDocArchivo(id, tipo))?.archivo ?? null;
  const f = crudo && leerDataUrl(crudo);
  if (!f) return new Response("No existe", { status: 404 });
  const w = await getWorker(id);
  await anotarVistaDocumento(s.email, "acceso_documento_personal", w ? nombreCompleto(w) : String(id), tipo);
  return new Response(new Uint8Array(f.bytes), { headers: cabecerasArchivo(f.mime, q.get("dl") === "1", `${tipo}.${f.mime === "application/pdf" ? "pdf" : "jpg"}`) });
}
