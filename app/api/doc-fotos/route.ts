import { getSession } from "@/lib/auth";
import { audit } from "@/lib/auditDb";
import { dbEnabled } from "@/lib/db";
import { MAX_DOC, MAX_FOTO, validarDataUrl } from "@/lib/dataUrl";
import { addDocFoto, deleteDocFoto, getDocFoto, isEntidadFoto } from "@/lib/docFotosDb";

const json = (b: unknown, status = 200) => Response.json(b, { status });

// Añadir (POST) o quitar (DELETE ?id=) una foto adicional de un documento.
// Trabajadores: solo administración (datos personales). Vehículos: cualquiera que pueda editar (no «lectura»).
export async function POST(req: Request) {
  const s = await getSession();
  if (!s || s.mc) return json({ error: "No autorizado" }, 403);
  if (!dbEnabled()) return json({ error: "La base de datos aún no está conectada." }, 503);
  const b = (await req.json().catch(() => null)) as { entidad?: unknown; ownerId?: unknown; tipo?: unknown; etiqueta?: unknown; archivo?: unknown; miniatura?: unknown } | null;
  if (!b || !isEntidadFoto(b.entidad)) return json({ error: "Datos no válidos." }, 400);
  if (b.entidad === "trabajador" ? s.role !== "admin" : s.role === "lectura") return json({ error: "Tu rol no permite esa acción." }, 403);
  const ownerId = Number(b.ownerId);
  const tipo = typeof b.tipo === "string" ? b.tipo.slice(0, 40) : "";
  const etiqueta = typeof b.etiqueta === "string" && b.etiqueta.trim() ? b.etiqueta.trim().slice(0, 40) : "Reverso";
  const archivo = typeof b.archivo === "string" ? validarDataUrl(b.archivo, MAX_DOC, true) : null;
  const miniatura = typeof b.miniatura === "string" && b.miniatura ? validarDataUrl(b.miniatura, MAX_FOTO, false) : null;
  if (!Number.isInteger(ownerId) || ownerId <= 0 || !/^[a-z_]+$/.test(tipo) || !archivo) return json({ error: "El archivo no es válido (foto o PDF de hasta unos 600 KB)." }, 400);
  const id = await addDocFoto(b.entidad, ownerId, tipo, etiqueta, archivo, miniatura, s.email);
  await audit({ usuario: s.email, entidad: b.entidad === "trabajador" ? "documento_personal" : "documento_vehiculo", entidadId: `${ownerId}/${tipo}`, accion: "crear", despues: { foto_adicional: etiqueta } });
  return json({ ok: true, id });
}

export async function DELETE(req: Request) {
  const s = await getSession();
  if (!s || s.mc || s.role !== "admin") return json({ error: "Solo los administradores pueden quitar fotos." }, 403);
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!dbEnabled() || !Number.isInteger(id)) return json({ error: "No existe" }, 404);
  const f = await getDocFoto(id);
  if (!f) return json({ error: "No existe" }, 404);
  await deleteDocFoto(id);
  await audit({ usuario: s.email, entidad: f.entidad === "trabajador" ? "documento_personal" : "documento_vehiculo", entidadId: `${f.ownerId}/${f.tipo}`, accion: "borrar", antes: { foto_adicional: f.etiqueta } });
  return json({ ok: true });
}
