import { getSession } from "@/lib/auth";
import { audit } from "@/lib/auditDb";
import { dbEnabled } from "@/lib/db";
import { MAX_DOC, MAX_FOTO, validarDataUrl } from "@/lib/dataUrl";
import { completarPersona, completarVehiculo, estadoImportacion, type DocEntrada } from "@/lib/appsheetDb";

const json = (b: unknown, status = 200) => Response.json(b, { status });

async function admin() {
  const s = await getSession();
  return s && !s.mc && s.role === "admin" ? s : null;
}

// GET: lo que ya tiene cada ficha (para calcular qué falta). Solo administración.
export async function GET() {
  if (!(await admin())) return json({ error: "Solo administradores." }, 403);
  if (!dbEnabled()) return json({ error: "La base de datos aún no está conectada." }, 503);
  return json(await estadoImportacion());
}

// POST: completa UNA ficha existente (persona o vehículo) con lo que trae AppSheet. Nunca crea ni pisa.
export async function POST(req: Request) {
  const s = await admin();
  if (!s) return json({ error: "Solo administradores." }, 403);
  if (!dbEnabled()) return json({ error: "La base de datos aún no está conectada." }, 503);
  const b = (await req.json().catch(() => null)) as { entidad?: unknown; id?: unknown; campos?: Record<string, unknown>; anio?: unknown; foto?: unknown; docs?: unknown } | null;
  const id = Number(b?.id);
  if (!b || !Number.isInteger(id) || id <= 0 || (b.entidad !== "persona" && b.entidad !== "vehiculo")) return json({ error: "Datos no válidos." }, 400);
  const foto = typeof b.foto === "string" && b.foto ? validarDataUrl(b.foto, MAX_FOTO, false) : null;
  const docs: DocEntrada[] = (Array.isArray(b.docs) ? b.docs : []).slice(0, 12).map((d: Record<string, unknown>) => ({
    tipo: String(d?.tipo ?? ""),
    vence: typeof d?.vence === "string" ? d.vence : null,
    archivo: typeof d?.archivo === "string" && d.archivo ? validarDataUrl(d.archivo, MAX_DOC, true) : null,
    miniatura: typeof d?.miniatura === "string" && d.miniatura ? validarDataUrl(d.miniatura, MAX_FOTO, false) : null,
    nombre: typeof d?.nombre === "string" ? d.nombre.slice(0, 120) : null,
  }));
  const hecho = b.entidad === "persona"
    ? await completarPersona(id, b.campos ?? {}, foto, docs, s.email)
    : await completarVehiculo(id, Number.isInteger(Number(b.anio)) ? Number(b.anio) : null, foto, docs, s.email);
  if (hecho.length) await audit({ usuario: s.email, entidad: b.entidad === "persona" ? "importacion_appsheet_persona" : "importacion_appsheet_vehiculo", entidadId: String(id), accion: "editar", despues: { completado: hecho } });
  return json({ ok: true, hecho });
}
