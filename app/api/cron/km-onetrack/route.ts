import { timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { dbEnabled } from "@/lib/db";
import { sincronizarDiario } from "@/lib/kmSync";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

function claveValida(recibida: string | null, esperada: string | undefined): boolean {
  if (!esperada || esperada.length < 16 || !recibida) return false;
  const a = Buffer.from(recibida), b = Buffer.from(`Bearer ${esperada}`);
  return a.length === b.length && timingSafeEqual(a, b);
}

// La llama Vercel Cron una vez al día (vercel.json). Vercel envía `Authorization: Bearer $CRON_SECRET`.
export async function GET(req: Request) {
  if (!process.env.CRON_SECRET) return NextResponse.json({ error: "CRON_SECRET no configurado" }, { status: 503 });
  if (!claveValida(req.headers.get("authorization"), process.env.CRON_SECRET)) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!dbEnabled()) return NextResponse.json({ error: "Sin base de datos" }, { status: 503 });
  try {
    return NextResponse.json(await sincronizarDiario());
  } catch (e) {
    return NextResponse.json({ error: String((e as Error).message).slice(0, 200) }, { status: 500 });
  }
}
