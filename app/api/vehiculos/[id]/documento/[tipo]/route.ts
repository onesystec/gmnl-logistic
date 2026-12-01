import { getSession } from "@/lib/auth";
import { anotarVistaDocumento, cabecerasArchivo } from "@/lib/accesoDocs";
import { dbEnabled } from "@/lib/db";
import { leerDataUrl } from "@/lib/dataUrl";
import { isDocTipo } from "@/lib/vehicles";
import { getDocArchivo, getDocMiniatura, getVehicle } from "@/lib/vehiclesDb";

// Archivo de un documento del vehículo (con sesión). `?mini=1` = miniatura ligera; `?dl=1` = descargar. Cada apertura queda anotada.
export async function GET(req: Request, ctx: { params: Promise<{ id: string; tipo: string }> }) {
  const s = await getSession();
  if (!s || s.mc) return new Response("No autorizado", { status: 401 });
  const { id: idRaw, tipo } = await ctx.params;
  const id = Number(idRaw);
  if (!dbEnabled() || !Number.isInteger(id) || !isDocTipo(tipo)) return new Response("No existe", { status: 404 });
  const q = new URL(req.url).searchParams;
  const crudo = q.get("mini") === "1" ? ((await getDocMiniatura(id, tipo)) ?? (await getDocArchivo(id, tipo))?.archivo ?? null) : (await getDocArchivo(id, tipo))?.archivo ?? null;
  const f = crudo && leerDataUrl(crudo);
  if (!f) return new Response("No existe", { status: 404 });
  const v = await getVehicle(id);
  await anotarVistaDocumento(s.email, "acceso_documento_vehiculo", v?.targa ?? String(id), tipo);
  return new Response(new Uint8Array(f.bytes), { headers: cabecerasArchivo(f.mime, q.get("dl") === "1", `${tipo}.${f.mime === "application/pdf" ? "pdf" : "jpg"}`) });
}
