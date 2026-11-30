import { MockProvider } from "./mock";
import { OneTrackProvider } from "./onetrack";
import { normalizeTarga, type GpsProvider, type VehiclePosition } from "./types";
import { VelocityFleetProvider } from "./velocity";

const MAX_AGE_MS = 30 * 60 * 1000; // una posición más vieja se considera "sin señal"

export function buildProviders(env: NodeJS.ProcessEnv = process.env): GpsProvider[] {
  const names = (env.GPS_PROVIDERS ?? "velocity")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  const out: GpsProvider[] = [];
  for (const n of names) {
    if (n === "velocity" && env.VELOCITY_FLEET_REFRESH_TOKEN) {
      out.push(new VelocityFleetProvider(env.VELOCITY_FLEET_REFRESH_TOKEN));
    } else if (n === "mock") {
      out.push(new MockProvider());
    } else if (n === "onetrack" && env.ONETRACK_API_URL && env.ONETRACK_API_KEY) {
      out.push(new OneTrackProvider(env.ONETRACK_API_URL, env.ONETRACK_API_KEY));
    }
  }
  return out;
}

// Une las posiciones de todos los proveedores. Si una placa aparece en varios, gana el primero de la lista.
// Un proveedor caído no rompe a los demás: se devuelve su error aparte.
// `preferred`: matrícula -> proveedor que se prefiere para ese vehículo (si ese proveedor tiene su posición, gana).
export async function mergePositions(providers: GpsProvider[], preferred?: Map<string, string>) {
  const results = await Promise.allSettled(providers.map((p) => p.listPositions()));
  const byTarga = new Map<string, VehiclePosition>();
  const byProvider = new Map<string, Map<string, VehiclePosition>>(); // matrícula -> proveedor -> posición
  const errors: { provider: string; message: string }[] = [];
  results.forEach((r, i) => {
    if (r.status === "rejected") {
      errors.push({ provider: providers[i].name, message: String(r.reason?.message ?? r.reason) });
      return;
    }
    for (const pos of r.value) {
      const key = normalizeTarga(pos.targa);
      if (!byTarga.has(key)) byTarga.set(key, pos);
      if (!byProvider.has(key)) byProvider.set(key, new Map());
      if (!byProvider.get(key)!.has(providers[i].name)) byProvider.get(key)!.set(providers[i].name, pos);
    }
  });
  for (const [targa, name] of preferred ?? []) {
    const own = byProvider.get(normalizeTarga(targa))?.get(name);
    if (own) byTarga.set(normalizeTarga(targa), own);
  }
  const now = Date.now();
  const positions = [...byTarga.values()].sort((a, b) => a.targa.localeCompare(b.targa));
  return {
    positions: positions.map((p) => ({
      ...p,
      stale: !p.updatedAt || now - new Date(p.updatedAt).getTime() > MAX_AGE_MS,
    })),
    errors,
    generatedAt: new Date(now).toISOString(),
  };
}

let shared: GpsProvider[] | null = null;
export const getProviders = () => (shared ??= buildProviders());
