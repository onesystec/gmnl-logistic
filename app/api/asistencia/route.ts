import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { audit } from "@/lib/auditDb";
import { dbEnabled } from "@/lib/db";
import { borrarAjuste, ESTADOS_MANUALES, guardarAjuste } from "@/lib/asistenciaDb";

// Corrige a mano un día de la asistencia (o quita la corrección con estado null). Solo administración; queda en Actividad.
export async function POST(req: Request) {
  const s = await getSession();
  if (!s || s.mc || s.role !== "admin") return NextResponse.json({ error: "Solo administradores." }, { status: 403 });
  if (!dbEnabled()) return NextResponse.json({ error: "Base de datos no conectada." }, { status: 503 });
  const b = (await req.json().catch(() => null)) as { app?: string; chofer?: string; fecha?: string; estado?: string | null; nota?: string } | null;
  const app = b?.app === "express" || b?.app === "salute" ? b.app : null;
  const chofer = String(b?.chofer ?? "").slice(0, 64);
  const fecha = String(b?.fecha ?? "");
  if (!app || !chofer || !/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return NextResponse.json({ error: "Datos no válidos." }, { status: 400 });
  const nota = String(b?.nota ?? "").trim().slice(0, 200) || null;
  if (b?.estado == null) {
    await borrarAjuste(app, chofer, fecha);
    await audit({ usuario: s.email, entidad: "asistencia", entidadId: `${app}:${chofer}`, accion: "borrar", antes: { fecha, correccion: "asistencia a mano" } });
    return NextResponse.json({ ok: true });
  }
  const estado = ESTADOS_MANUALES.find((e) => e === b.estado);
  if (!estado) return NextResponse.json({ error: "Estado no válido." }, { status: 400 });
  await guardarAjuste({ app, chofer, fecha, estado, nota, usuario: s.email });
  await audit({ usuario: s.email, entidad: "asistencia", entidadId: `${app}:${chofer}`, accion: "editar", despues: { fecha, estado, nota, correccion: "asistencia a mano" } });
  return NextResponse.json({ ok: true });
}
