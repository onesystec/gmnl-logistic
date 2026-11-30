import { NextResponse } from "next/server";
import { allowedTargas, gpsPreferences, touchApp } from "@/lib/assignDb";
import { dbEnabled } from "@/lib/db";
import { getProviders, mergePositions } from "@/lib/gps";
import { appForKey } from "@/lib/hubApps";

// Para las otras apps (Trasporti, Farmacia, OneTrack...): header `X-Integration-Key`. Solo lectura.
// Con la clave de una app (GMNL_API_KEYS_<APP>) solo se devuelven los vehículos que Flota tiene activados para esa app.
// La clave general de siempre (GMNL_API_KEYS) sigue devolviendo todo, como antes.
// Respuesta: { positions: [{ targa, lat, lng, speed, speedUnit, ignition, direction, updatedAt, provider, stale }], errors, generatedAt }
// Parámetro opcional ?targa=AB123CD para pedir un solo vehículo.
export async function GET(req: Request) {
  const who = appForKey(req.headers.get("x-integration-key"));
  if (!who) return NextResponse.json({ error: "Clave de integración inválida" }, { status: 401 });

  const preferred = dbEnabled() ? await gpsPreferences().catch(() => undefined) : undefined;
  const data = await mergePositions(getProviders(), preferred);
  let positions = data.positions;
  if (who.app) {
    // Una app con clave propia solo ve lo que se le asignó (sin base de datos no hay asignaciones: no ve nada).
    const permitidas = dbEnabled() ? await allowedTargas(who.app).catch(() => new Set<string>()) : new Set<string>();
    positions = positions.filter((p) => permitidas.has(p.targa));
    void touchApp(who.app, "/api/v1/positions");
  }
  const targa = new URL(req.url).searchParams.get("targa")?.replace(/\s+/g, "").toUpperCase();
  if (targa) positions = positions.filter((p) => p.targa === targa);
  return NextResponse.json({ ...data, positions }, { headers: { "Cache-Control": "no-store" } });
}
