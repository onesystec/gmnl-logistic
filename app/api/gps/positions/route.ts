import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { leerPosiciones } from "@/lib/gps";

// Para la pantalla del hub (usuario con sesión).
export async function GET() {
  if (!(await getSession())) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  return NextResponse.json(await leerPosiciones(), { headers: { "Cache-Control": "no-store" } });
}
