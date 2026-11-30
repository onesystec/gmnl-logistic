import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { dbEnabled } from "@/lib/db";
import { procesarPendientes } from "@/lib/propagationDb";

// Reintenta las entregas pendientes o fallidas. Lo puede llamar un programador (cron de Vercel, por ejemplo) con
// "Authorization: Bearer <HUB_CRON_KEY>". Sin HUB_CRON_KEY (mínimo 24 caracteres) no hace nada.
export async function GET(req: Request) {
  const key = process.env.HUB_CRON_KEY?.trim();
  if (!key || key.length < 24) return NextResponse.json({ error: "No configurado" }, { status: 503 });
  const given = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "");
  const a = Buffer.from(given);
  const b = Buffer.from(key);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!dbEnabled()) return NextResponse.json({ error: "Base de datos no conectada" }, { status: 503 });
  return NextResponse.json(await procesarPendientes(50));
}
