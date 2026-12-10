import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { leerExpressChofer } from "@/lib/lecturaApps";

// Resumen de pago de un chofer de Express (solo lectura). Lo pide la ventana de detalle de Trabajadores → Pagos.
export async function GET(req: Request) {
  const s = await getSession();
  if (!s || s.mc || s.role !== "admin") return NextResponse.json({ error: "Solo administradores." }, { status: 403 });
  const u = new URL(req.url);
  const mes = u.searchParams.get("mes") ?? "";
  const chofer = u.searchParams.get("chofer") ?? "";
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mes) || !/^[0-9a-f-]{36}$/i.test(chofer)) return NextResponse.json({ error: "Datos no válidos." }, { status: 400 });
  try {
    return NextResponse.json(await leerExpressChofer(mes, chofer, s.email), { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: `No se pudo leer Express: ${e instanceof Error ? e.message : "error"}` }, { status: 502 });
  }
}
