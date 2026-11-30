import { normalizeTarga, type GpsProvider, type VehiclePosition } from "./types";

// OneTrack (OneSystem Back, de ONESYSTEC). API pública de solo lectura: GET /v1/vehicles con
// `Authorization: Bearer osk_live_...` (la clave se crea en OneSystem > /api-keys).
// Doc viva: {ONETRACK_API_URL}/v1/docs
const TIMEOUT_MS = 15_000;
const CACHE_MS = 15_000;

type PublicVehicle = {
  id: string;
  name: string;
  plate: string | null;
  lastPosition: {
    ts: string;
    lat: number;
    lng: number;
    speed: number; // km/h
    angle: number;
    ignition: boolean | null;
  } | null;
};

export class OneTrackProvider implements GpsProvider {
  readonly name = "onetrack";
  private cache: { at: number; value: VehiclePosition[] } | null = null;

  constructor(
    private readonly baseUrl: string,
    private readonly apiKey: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async listPositions(): Promise<VehiclePosition[]> {
    if (this.cache && Date.now() - this.cache.at < CACHE_MS) return this.cache.value;
    const res = await this.fetchFn(`${this.baseUrl.replace(/\/+$/, "")}/v1/vehicles`, {
      headers: { Authorization: `Bearer ${this.apiKey.trim()}` },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`OneTrack: no se pudieron consultar vehículos (${res.status})`);
    const body = (await res.json()) as PublicVehicle[] | { vehicles?: PublicVehicle[] };
    const vehicles = Array.isArray(body) ? body : (body.vehicles ?? []);
    const value = vehicles
      // Sin matrícula no hay forma de cruzarlo con Trasporti/Farmacia; sin posición no hay nada que mostrar.
      .filter((v) => v.plate && v.lastPosition)
      .map((v) => {
        const p = v.lastPosition!;
        return {
          targa: normalizeTarga(v.plate),
          lat: p.lat,
          lng: p.lng,
          speed: p.speed ?? null,
          speedUnit: "km/h",
          ignition: p.ignition === true,
          direction: p.angle ?? null,
          updatedAt: p.ts ? new Date(p.ts).toISOString() : null,
          provider: this.name,
        };
      });
    this.cache = { at: Date.now(), value };
    return value;
  }
}
