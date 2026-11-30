import { NextResponse } from "next/server";
import { validIntegrationKey } from "@/lib/auth";
import { getProviders, mergePositions } from "@/lib/gps";

// Para las otras apps (Trasporti, Farmacia): header `X-Integration-Key`. Solo lectura.
// Respuesta: { positions: [{ targa, lat, lng, speed, speedUnit, ignition, direction, updatedAt, provider, stale }], errors, generatedAt }
// Parámetro opcional ?targa=AB123CD para pedir un solo vehículo.
export async function GET(req: Request) {
  if (!validIntegrationKey(req.headers.get("x-integration-key"))) {
    return NextResponse.json({ error: "Clave de integración inválida" }, { status: 401 });
  }
  const data = await mergePositions(getProviders());
  const targa = new URL(req.url).searchParams.get("targa")?.replace(/\s+/g, "").toUpperCase();
  const positions = targa ? data.positions.filter((p) => p.targa === targa) : data.positions;
  return NextResponse.json({ ...data, positions }, { headers: { "Cache-Control": "no-store" } });
}
