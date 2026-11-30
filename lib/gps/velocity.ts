import { normalizeTarga, type GpsProvider, type VehiclePosition } from "./types";

// Velocity Fleet (https://api-docs.velocityfleet.com). Misma lógica que usa hoy el backend de
// Gamonal Trasporti: refresh token -> access token (30 días) -> posiciones del cliente "Telematics".
const BASE_URL = "https://www.velocityfleet.com";
const ACCESS_TOKEN_TTL_MS = 29 * 24 * 60 * 60 * 1000;
const POSITIONS_CACHE_MS = 25_000;
const TIMEOUT_MS = 15_000;

type RawDevice = {
  vehicle_registration?: string;
  lat?: number | null;
  lon?: number | null;
  speed?: number | null;
  speed_measure_text?: string | null;
  ignition?: string;
  direction?: number | null;
  timestamp?: string | number | null;
};

export class VelocityFleetProvider implements GpsProvider {
  readonly name = "velocity";
  private accessToken: string | null = null;
  private accessTokenExpiresAt = 0;
  private customerId: string | null = null;
  private cache: { at: number; value: VehiclePosition[] } | null = null;

  constructor(
    private readonly refreshToken: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  private async renewAccessToken(): Promise<string> {
    const form = new URLSearchParams({ token: this.refreshToken.trim() });
    const res = await this.fetchFn(`${BASE_URL}/vapi/v1/accounts/users/oauth2/refresh/`, {
      method: "POST",
      body: form,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`Velocity: no se pudo renovar el token (${res.status})`);
    const data = (await res.json()) as { token?: string };
    if (!data.token) throw new Error("Velocity: respuesta sin token. Revisa VELOCITY_FLEET_REFRESH_TOKEN");
    this.accessToken = data.token;
    this.accessTokenExpiresAt = Date.now() + ACCESS_TOKEN_TTL_MS;
    return data.token;
  }

  private async token(): Promise<string> {
    if (this.accessToken && Date.now() < this.accessTokenExpiresAt) return this.accessToken;
    return this.renewAccessToken();
  }

  private async authFetch(path: string, init: RequestInit = {}): Promise<Response> {
    const call = async (t: string) =>
      this.fetchFn(`${BASE_URL}${path}`, {
        ...init,
        headers: { ...init.headers, Authorization: `Bearer ${t}` },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    const res = await call(await this.token());
    if (res.status !== 401) return res;
    this.accessToken = null;
    return call(await this.renewAccessToken());
  }

  private async resolveCustomerId(): Promise<string> {
    if (this.customerId) return this.customerId;
    const res = await this.authFetch("/vapi/v1/accounts/users/customers");
    if (!res.ok) throw new Error(`Velocity: no se pudo listar clientes (${res.status})`);
    const customers = (await res.json()) as Record<string, { product?: unknown }>;
    const ids = Object.keys(customers);
    if (ids.length === 0) throw new Error("Velocity: la cuenta no tiene clientes");
    const hasTelematics = (p: unknown): boolean => {
      if (typeof p === "string") return p.includes("Telematics");
      if (Array.isArray(p)) return p.some((x) => String(x).includes("Telematics"));
      if (p && typeof p === "object") return Object.values(p).some((x) => String(x).includes("Telematics"));
      return false;
    };
    this.customerId = ids.find((id) => hasTelematics(customers[id].product)) ?? ids[0];
    return this.customerId;
  }

  async listPositions(): Promise<VehiclePosition[]> {
    if (this.cache && Date.now() - this.cache.at < POSITIONS_CACHE_MS) return this.cache.value;
    const customerId = await this.resolveCustomerId();
    const res = await this.authFetch(`/api/mobile/kinesis/device-live-positions/?customer=${customerId}`, {
      method: "POST",
    });
    if (!res.ok) throw new Error(`Velocity: no se pudieron consultar posiciones (${res.status})`);
    const data = (await res.json()) as { devices?: RawDevice[] };
    const value = (data.devices ?? [])
      .filter((d) => d.vehicle_registration && d.lat != null && d.lon != null)
      .map((d) => ({
        targa: normalizeTarga(d.vehicle_registration),
        lat: d.lat as number,
        lng: d.lon as number,
        speed: d.speed ?? null,
        speedUnit: d.speed_measure_text ?? null,
        ignition: d.ignition === "Y",
        direction: d.direction ?? null,
        updatedAt: d.timestamp ? new Date(Number(d.timestamp) * 1000).toISOString() : null,
        provider: this.name,
      }));
    this.cache = { at: Date.now(), value };
    return value;
  }
}
