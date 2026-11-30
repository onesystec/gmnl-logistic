import { NextResponse } from "next/server";
import { unseen } from "@/lib/activityDb";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { resumenEvento } from "@/lib/events";

// Para la campana de la cabecera: cuántos avisos nuevos hay y los últimos tres. Solo administración y oficina.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (session.role === "lectura" || !dbEnabled()) return NextResponse.json({ nuevos: 0, ultimos: [] });
  try {
    const r = await unseen(session.email);
    return NextResponse.json(
      { nuevos: r.nuevos, ultimos: r.ultimos.map((e) => ({ id: e.id, texto: resumenEvento(e), fecha: e.fecha })) },
      { headers: { "Cache-Control": "private, no-store" } },
    );
  } catch {
    return NextResponse.json({ nuevos: 0, ultimos: [] });
  }
}
