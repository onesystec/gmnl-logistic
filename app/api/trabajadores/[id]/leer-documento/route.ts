import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { MAX_DOC, validarDataUrl } from "@/lib/dataUrl";
import { compararPersona } from "@/lib/docCompararPersona";
import { leerPersona } from "@/lib/docLecturaPersona";
import { lecturaConfigurada } from "@/lib/docLectura";
import { isPersonaDocTipo, PERSONA_DOC_TIPOS } from "@/lib/personaDocs";
import { lecturaVaciaPersona, MENSAJE_SIN_DATOS_PERSONA, tipoNoCoincide } from "@/lib/docChequeos";
import { listWorkerDocs } from "@/lib/workerDocsDb";
import { getWorker, listWorkers } from "@/lib/workersDb";
import { mismoNombre } from "@/lib/docCompararPersona";
import { canon } from "@/lib/verification";
import { nombreCompleto } from "@/lib/workers";

export const maxDuration = 60;
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

// Lee el documento con IA y lo compara con la ficha. No guarda nada. Solo administradores (datos personales).
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const s = await getSession();
  if (!s || s.mc || s.role !== "admin") return json({ error: "No autorizado" }, 403);
  const id = Number((await ctx.params).id);
  if (!dbEnabled() || !Number.isInteger(id) || id <= 0) return json({ error: "No existe" }, 404);
  const b = (await req.json().catch(() => null)) as { tipo?: string; archivo?: string } | null;
  if (!b?.tipo || !isPersonaDocTipo(b.tipo)) return json({ error: "Tipo de documento no válido." }, 400);
  const archivo = validarDataUrl(String(b.archivo ?? ""), MAX_DOC, true);
  if (!archivo) return json({ error: "Archivo no válido." }, 400);
  if (!lecturaConfigurada()) return json({ configurado: false, leido: false });
  const w = await getWorker(id);
  if (!w) return json({ error: "No existe" }, 404);
  const lectura = await leerPersona(archivo, b.tipo);
  if (!lectura) return json({ configurado: true, leido: false });
  const actual = (await listWorkerDocs(id)).find((d) => d.tipo === b.tipo);
  const vacia = lecturaVaciaPersona(lectura);
  const tipoDistinto = tipoNoCoincide(lectura.tipoDetectado, b.tipo, Object.fromEntries(PERSONA_DOC_TIPOS.map((t) => [t.tipo, t.nombre])));
  const comparacion = compararPersona(lectura, w, actual ? { vence: actual.vence, tieneDatos: true } : null);
  let otraPersona: { id: number; nombre: string } | null = null;
  if (comparacion.bloquear) {
    const nombreLeido = [lectura.nombre, lectura.apellidos].filter(Boolean).join(" ");
    const otra = (await listWorkers()).find((x) => x.id !== id && ((lectura.codiceFiscale && x.documento && canon(x.documento) === lectura.codiceFiscale) || (nombreLeido && mismoNombre(nombreLeido, nombreCompleto(x)))));
    if (otra) otraPersona = { id: otra.id, nombre: nombreCompleto(otra) };
  }
  return json({ configurado: true, leido: true, vacia, mensajeVacia: vacia ? MENSAJE_SIN_DATOS_PERSONA : null, tipoDistinto, lectura, comparacion, otraPersona, persona: { nombre: nombreCompleto(w), documento: w.documento ?? null, fechaNacimiento: w.fechaNacimiento, lugarNacimiento: w.lugarNacimiento, nacionalidad: w.nacionalidad, direccion: w.direccion } });
}
