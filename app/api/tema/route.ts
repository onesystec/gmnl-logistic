import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { dbEnabled, ensureSchema, sql } from "@/lib/db";
import { isModo, isTema } from "@/lib/tema";

// Guarda la preferencia de modo y tema en el perfil (para verla igual en otro dispositivo). Es un extra: el navegador ya la guarda.
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const body = (await req.json().catch(() => null)) as { modo?: string; tema?: string } | null;
  if (!body || !isModo(body.modo) || !isTema(body.tema)) return NextResponse.json({ error: "Valores inválidos" }, { status: 422 });
  if (!dbEnabled()) return NextResponse.json({ guardado: false });
  try {
    await ensureSchema();
    await sql()`UPDATE users SET modo = ${body.modo}, tema = ${body.tema} WHERE email = ${session.email.toLowerCase()}`;
    return NextResponse.json({ guardado: true });
  } catch {
    return NextResponse.json({ guardado: false });
  }
}
