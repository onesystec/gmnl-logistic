import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { diasRango, esDia, hoyRoma, sumarDias } from "@/lib/km";
import { kmDeTodos, kmDeVehiculo } from "@/lib/kmDb";
import { excelKm } from "@/lib/kmXlsx";

// Descarga Excel de km: ?desde=AAAA-MM-DD&hasta=AAAA-MM-DD[&targa=XX123XX]. Máximo 366 días.
export async function GET(req: Request) {
  const s = await getSession();
  if (!s || s.mc) return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  if (!dbEnabled()) return NextResponse.json({ error: "Sin base de datos" }, { status: 503 });
  const q = new URL(req.url).searchParams;
  const hasta = q.get("hasta") ?? hoyRoma();
  const desde = q.get("desde") ?? sumarDias(hasta, -29);
  if (!esDia(desde) || !esDia(hasta) || desde > hasta || diasRango(desde, hasta).length > 366) return NextResponse.json({ error: "Rango de fechas no válido" }, { status: 400 });
  const targa = q.get("targa")?.trim();
  const filas = targa ? await kmDeVehiculo(targa, desde, hasta) : await kmDeTodos(desde, hasta);
  const archivo = `km-${targa ? targa.replace(/[^A-Za-z0-9]/g, "").toUpperCase() : "flota"}-${desde}-${hasta}.xlsx`;
  return new NextResponse(new Uint8Array(await excelKm(filas, desde, hasta)), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${archivo}"`,
      "Cache-Control": "no-store",
    },
  });
}
