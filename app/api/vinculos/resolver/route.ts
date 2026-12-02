import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { resolver } from "@/lib/enlazarDb";

const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

// Resuelve un caso de «Por revisar»: enlazar con una ficha, crear una nueva u omitir. Solo administradores.
export async function POST(req: Request) {
  const s = await getSession();
  if (!s || s.mc) return json({ error: "No autorizado" }, 401);
  if (s.role !== "admin") return json({ error: "Solo los administradores pueden decidir." }, 403);
  if (!dbEnabled()) return json({ error: "La base de datos no está conectada." }, 503);
  const b = (await req.json().catch(() => null)) as { id?: unknown; accion?: string; localId?: unknown } | null;
  const id = Number(b?.id);
  if (!Number.isInteger(id) || id <= 0 || !b?.accion || !["enlazar", "crear", "omitir"].includes(b.accion)) return json({ error: "Petición no válida." }, 400);
  const localId = b.localId === undefined || b.localId === null ? null : Number(b.localId);
  try {
    const r = await resolver(id, b.accion as "enlazar" | "crear" | "omitir", localId, s.email);
    return r.ok ? json({ ok: true, resumen: r.resumen }) : json({ error: r.error }, r.status);
  } catch (e) {
    console.error("Resolución fallida", e);
    return json({ error: "No se pudo completar. No se cambió nada." }, 500);
  }
}
