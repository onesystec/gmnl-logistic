import { conTiempo } from "./gps";
import { baseUrl } from "./trasporti";
import { inicioDiaRoma, parseOneTrackKm, sumarDias, type KmOneTrack } from "./km";

const TIMEOUT_MS = 5000;

// OneTrack solo se usa para km si está en GPS_PROVIDERS y tiene su URL y su clave.
export function onetrackConfigurado(env: Record<string, string | undefined> = process.env): { url: string; key: string } | null {
  const url = baseUrl(env.ONETRACK_API_URL);
  const key = env.ONETRACK_API_KEY?.trim();
  const activo = (env.GPS_PROVIDERS ?? "velocity").split(",").map((s) => s.trim().toLowerCase()).includes("onetrack");
  return url && key && activo ? { url, key } : null;
}

// Km de TODA la flota en un día (Roma): GET /v1/driving-style?from=&to= de la API pública de OneTrack. Solo lectura.
// Un día = un tramo de 24 h (OneTrack admite como máximo 31 días por consulta).
export async function pedirKmDia(cfg: { url: string; key: string }, dia: string, fetchFn: typeof fetch = fetch): Promise<KmOneTrack[]> {
  const q = new URLSearchParams({ from: inicioDiaRoma(dia).toISOString(), to: inicioDiaRoma(sumarDias(dia, 1)).toISOString() });
  const res = await conTiempo(
    fetchFn(`${cfg.url}/v1/driving-style?${q}`, { headers: { Authorization: `Bearer ${cfg.key}`, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(TIMEOUT_MS) }),
    TIMEOUT_MS, "OneTrack",
  );
  if (!res.ok) throw new Error(`OneTrack respondió ${res.status}`);
  return parseOneTrackKm(await res.json());
}
