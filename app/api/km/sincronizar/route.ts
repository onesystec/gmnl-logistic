import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { audit } from "@/lib/auditDb";
import { dbEnabled } from "@/lib/db";
import { hoyRoma, MAX_DIAS_RANGO, sumarDias } from "@/lib/km";
import { sincronizarKm } from "@/lib/kmSync";

export const maxDuration = 60;

// Botón "Sincronizar ahora" (solo administración): importa los últimos 31 días.
export async function POST(req: Request) {
  const s = await getSession();
  if (!s) return NextResponse.redirect(new URL("/login", req.url), 303);
  const go = (m: string) => NextResponse.redirect(new URL(`/flota/km?m=${m}`, req.url), 303);
  if (s.role !== "admin") return go("sin_permiso");
  if (!dbEnabled()) return go("sin_bd");
  try {
    const hoy = hoyRoma();
    const r = await sincronizarKm(sumarDias(hoy, -(MAX_DIAS_RANGO - 1)), hoy);
    if (r.modo === "sin_config") return go("sin_config");
    await audit({ usuario: s.email, entidad: "km", entidadId: "sync", accion: "editar", detalles: { origen: "manual", modo: r.modo, dias: r.dias, filas: r.filas, errores: r.errores.length } });
    return go(r.errores.length ? (r.dias ? "sync_parcial" : "sync_error") : r.modo === "prueba" ? "sync_prueba" : "sync_ok");
  } catch {
    return go("sync_error");
  }
}
