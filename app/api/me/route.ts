import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { getProfile } from "@/lib/users";

// Nombre y foto del usuario con sesión, para la cabecera.
export async function GET() {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  const p = await getProfile(session.email).catch(() => null);
  const nombre = [p?.nombre, p?.apellidos].filter(Boolean).join(" ") || null;
  return NextResponse.json({ nombre, avatar: p?.avatar ?? null, modo: p?.modo ?? null, tema: p?.tema ?? null }, { headers: { "Cache-Control": "private, no-store" } });
}
