import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { MAX_DOC, validarDataUrl } from "@/lib/dataUrl";
import { compararLectura } from "@/lib/docComparar";
import { leerDocumento, lecturaConfigurada } from "@/lib/docLectura";
import { DOC_TIPOS, isDocTipo } from "@/lib/vehicles";
import { lecturaVaciaVehiculo, MENSAJE_SIN_DATOS_VEHICULO, tipoNoCoincide } from "@/lib/docChequeos";
import { getVehicle, listVehicles } from "@/lib/vehiclesDb";
import { canon } from "@/lib/verification";

export const maxDuration = 60;
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

// Lee el documento con IA y devuelve "lo que leí" + la comparación con el vehículo. No guarda nada: el admin confirma después.
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s || s.mc) return json({ error: "No autorizado" }, 401);
  if (s.role === "lectura") return json({ error: "Tu rol solo permite ver." }, 403);
  const id = Number((await ctx.params).id);
  if (!dbEnabled() || !Number.isInteger(id) || id <= 0) return json({ error: "No existe" }, 404);
  const b = (await req.json().catch(() => null)) as { tipo?: string; archivo?: string } | null;
  if (!b?.tipo || !isDocTipo(b.tipo)) return json({ error: "Tipo de documento no válido." }, 400);
  const archivo = validarDataUrl(String(b.archivo ?? ""), MAX_DOC, true);
  if (!archivo) return json({ error: "Archivo no válido." }, 400);
  if (!lecturaConfigurada()) return json({ configurado: false, leido: false });
  const v = await getVehicle(id);
  if (!v) return json({ error: "No existe" }, 404);
  const lectura = await leerDocumento(archivo, b.tipo);
  if (!lectura) return json({ configurado: true, leido: false });
  const vacia = lecturaVaciaVehiculo(lectura);
  const tipoDistinto = tipoNoCoincide(lectura.tipoDetectado, b.tipo, Object.fromEntries(DOC_TIPOS.map((t) => [t.tipo, t.nombre])));
  const actual = v.docs.find((d) => d.tipo === b.tipo);
  const comparacion = compararLectura(lectura, v, actual ? { vence: actual.vence, tieneDatos: true } : null, new Date(), v.docs.find((d) => d.tipo === "revision")?.vence ?? null);
  let otroVehiculo: { id: number; targa: string } | null = null;
  if (comparacion.bloquear) {
    const otro = (await listVehicles()).find((x) => x.id !== id && ((lectura.targa && canon(x.targa) === lectura.targa) || (lectura.vin && x.vin && canon(x.vin) === lectura.vin)));
    if (otro) otroVehiculo = { id: otro.id, targa: otro.targa };
  }
  return json({ configurado: true, leido: true, vacia, mensajeVacia: vacia ? MENSAJE_SIN_DATOS_VEHICULO : null, tipoDistinto, lectura, comparacion, otroVehiculo, vehiculo: { targa: v.targa, vin: v.vin, marca: v.marca, modelo: v.modelo, anio: v.anio, combustible: v.combustible, titular: v.titular, fechaCompra: v.fechaCompra } });
}
