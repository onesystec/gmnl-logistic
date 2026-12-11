import { NextResponse } from "next/server";
import { audit } from "@/lib/auditDb";
import { leerDataUrl, validarDataUrl } from "@/lib/dataUrl";
import { MAX_DOC_APP, autorizarApp, usuarioDeApp } from "@/lib/personalApi";
import { personaEnApp } from "@/lib/personalAppsDb";
import { isPersonaDocTipo, personaDocInfo } from "@/lib/personaDocs";
import { parseFecha } from "@/lib/vehicles";
import { nombreCompleto } from "@/lib/workers";
import { getWorker } from "@/lib/workersDb";
import { getWorkerDocArchivo, listWorkerDocs, saveWorkerDoc } from "@/lib/workerDocsDb";

type Ctx = { params: Promise<{ app: string; id: string; tipo: string }> };

// Archivo de un documento de una persona, para la app donde está. Sin archivo o sin permiso: 404 (no se distingue).
export async function GET(req: Request, ctx: Ctx) {
  const { app: appRaw, id: idRaw, tipo } = await ctx.params;
  const a = autorizarApp(req, appRaw);
  if (a instanceof NextResponse) return a;
  const id = Number(idRaw);
  if (!Number.isInteger(id) || !isPersonaDocTipo(tipo) || !(await personaEnApp(id, a.app))) return NextResponse.json({ error: "No existe" }, { status: 404 });
  const doc = await getWorkerDocArchivo(id, tipo);
  const f = doc && leerDataUrl(doc.archivo);
  if (!f) return NextResponse.json({ error: "No existe" }, { status: 404 });
  return new Response(new Uint8Array(f.bytes), { headers: { "Content-Type": f.mime, "Cache-Control": "no-store", "X-Doc-Nombre": encodeURIComponent(doc.nombre ?? "") } });
}

// La app reenvía aquí un documento que la persona (o su oficina) subió allí: GMNL lo guarda y la app lo vuelve a bajar en su
// siguiente sincronización. Cuerpo JSON: { archivo?: data URL, nombre?, vence?: "AAAA-MM-DD" | null, soloSiFalta?: true }.
// soloSiFalta (carga inicial): si GMNL ya tiene ese documento con archivo, no se toca y responde 409.
export async function POST(req: Request, ctx: Ctx) {
  const { app: appRaw, id: idRaw, tipo } = await ctx.params;
  const a = autorizarApp(req, appRaw);
  if (a instanceof NextResponse) return a;
  const id = Number(idRaw);
  if (!Number.isInteger(id) || !isPersonaDocTipo(tipo) || !(await personaEnApp(id, a.app))) return NextResponse.json({ error: "No existe" }, { status: 404 });
  const largo = Number(req.headers.get("content-length") ?? 0);
  if (largo > MAX_DOC_APP + 10_000) return NextResponse.json({ error: "Archivo demasiado grande para GMNL (máx. unos 3 MB)" }, { status: 413 });
  const b = (await req.json().catch(() => null)) as { archivo?: unknown; nombre?: unknown; vence?: unknown; soloSiFalta?: unknown } | null;
  if (!b) return NextResponse.json({ error: "Cuerpo no válido" }, { status: 400 });
  const vence = b.vence == null ? null : parseFecha(String(b.vence));
  if (vence === undefined) return NextResponse.json({ error: "Fecha de vencimiento no válida" }, { status: 400 });
  const crudo = typeof b.archivo === "string" ? b.archivo : "";
  const archivo = crudo ? validarDataUrl(crudo, MAX_DOC_APP, true) : null;
  if (crudo && !archivo) return NextResponse.json({ error: crudo.length > MAX_DOC_APP ? "Archivo demasiado grande para GMNL (máx. unos 3 MB)" : "Archivo no válido (PDF, JPG, PNG o WEBP)" }, { status: crudo.length > MAX_DOC_APP ? 413 : 400 });
  const w = await getWorker(id);
  if (!w) return NextResponse.json({ error: "No existe" }, { status: 404 });
  const actual = (await listWorkerDocs(id)).find((d) => d.tipo === tipo);
  if (b.soloSiFalta === true && actual?.tieneArchivo) return NextResponse.json({ guardado: false, motivo: "GMNL ya tiene ese documento" }, { status: 409 });
  if (!archivo && !actual) return NextResponse.json({ error: "Falta el archivo" }, { status: 400 });
  const actor = usuarioDeApp(req, a.app);
  const nombre = typeof b.nombre === "string" ? b.nombre.trim().slice(0, 120) || null : null;
  await saveWorkerDoc(id, tipo, vence, archivo ? null : actual?.numero ?? null, { archivo, nombreOriginal: archivo ? nombre : null, inicio: archivo ? null : actual?.inicio ?? null, actor });
  await audit({
    usuario: actor, entidad: "documento_personal", entidadId: `${nombreCompleto(w)}/${tipo}`, accion: actual ? "editar" : "crear",
    antes: actual ? { vence: actual.vence } : null, despues: { vence },
    detalles: { origen: b.soloSiFalta === true ? `carga inicial desde ${actor}` : actor, documento: personaDocInfo(tipo).nombre, archivo: archivo ? "nuevo" : "sin cambio" },
  });
  return NextResponse.json({ guardado: true });
}
