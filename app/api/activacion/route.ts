import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { isAccion, isDestino, MAX_ACTIVACION, resumenPlan, resumenPlanD } from "@/lib/activacion";
import { aplicar, aplicarDestino, previsualizar, previsualizarDestino, type Entidad } from "@/lib/activacionDb";
import { avisarPersonal } from "@/lib/avisoFlota";

const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

// Activación masiva. Solo administradores. Con `confirmar: false` solo calcula y devuelve el resumen; con `true` aplica.
export async function POST(req: Request) {
  const s = await getSession();
  if (!s || s.mc) return json({ error: "No autorizado" }, 401);
  if (s.role !== "admin") return json({ error: "Solo los administradores pueden activar o desactivar en bloque." }, 403);
  if (!dbEnabled()) return json({ error: "La base de datos no está conectada." }, 503);
  const b = (await req.json().catch(() => null)) as { entidad?: string; ids?: unknown; accion?: string; permitirAmbas?: unknown; confirmar?: unknown } | null;
  const entidad = b?.entidad;
  if ((entidad !== "vehiculos" && entidad !== "trabajadores") || !b?.accion || !(isAccion(b.accion) || isDestino(b.accion))) return json({ error: "Petición no válida." }, 400);
  const ids = Array.isArray(b.ids) ? [...new Set(b.ids.filter((x): x is number => Number.isInteger(x) && x > 0))] : [];
  if (ids.length === 0) return json({ error: "No hay nada seleccionado." }, 400);
  if (ids.length > MAX_ACTIVACION) return json({ error: `Máximo ${MAX_ACTIVACION} a la vez.` }, 400);
  const permitir = b.permitirAmbas === true;
  // Personas que entran o salen de Express: se le avisa para que cree o desactive sus cuentas ya.
  const avisar = async () => { if (entidad === "trabajadores" && b.confirmar === true) await avisarPersonal(["trasporti"], ids[0], s.email); };
  try {
    if (isDestino(b.accion)) {
      const planD = b.confirmar === true ? await aplicarDestino(entidad as Entidad, ids, b.accion, s.email) : await previsualizarDestino(entidad as Entidad, ids, b.accion);
      await avisar();
      return json({ aplicado: b.confirmar === true, resumen: resumenPlanD(planD, b.accion), plan: { total: planD.total, cambios: planD.cambios, sinCambio: planD.sinCambio, conflictos: [], mueven: planD.mueven } });
    }
    const plan = b.confirmar === true ? await aplicar(entidad as Entidad, ids, b.accion, permitir, s.email) : await previsualizar(entidad as Entidad, ids, b.accion, permitir);
    await avisar();
    return json({ aplicado: b.confirmar === true, resumen: resumenPlan(plan, b.accion), plan });
  } catch (e) {
    console.error("Activación masiva fallida", e);
    return json({ error: "No se pudo completar. No se cambió nada. Inténtalo de nuevo." }, 500);
  }
}
