// Conector de solo lectura con el backend de ONE DRIVER Express (Trasporti).
// Usa las rutas /api/integraciones/onesystec/* con la clave de servicio en X-Integration-Key.
// La URL y la clave salen de TRASPORTI_API_URL y TRASPORTI_INTEGRATION_KEY (se ponen en Vercel, nunca en el código).

export type Chofer = {
  id: string | number;
  nombre: string;
  telefono: string | null;
  activo: boolean;
  vehiculoHabitual: string | null;
};

export type Uso = {
  servicioId: string | number;
  choferId: string | number | null;
  placa: string | null;
  placaFinal: string | null;
  desde: string;
  hasta: string | null;
  declarada: boolean;
  estado: string;
};

export type Servicio = Uso & { chofer: string | null; telefono: string | null };

const DAY_MS = 24 * 60 * 60 * 1000;
export const DAYS_BACK = 3;
export const DAYS_AHEAD = 2;

export function baseUrl(raw: string | undefined): string | null {
  const s = (raw ?? "").trim().replace(/\/+$/, "");
  if (!s) return null;
  try {
    const u = new URL(s);
    return u.protocol === "https:" || u.protocol === "http:" ? s : null;
  } catch {
    return null;
  }
}

export function usosUrl(base: string, desde: Date, hasta: Date): string {
  const q = new URLSearchParams({ desde: desde.toISOString(), hasta: hasta.toISOString() });
  return `${base}/api/integraciones/onesystec/usos?${q}`;
}

export const choferesUrl = (base: string) => `${base}/api/integraciones/onesystec/choferes`;

// Rango de servicios que muestra la pantalla: unos días atrás y unos pocos hacia delante.
export function defaultRange(now = new Date()): { desde: Date; hasta: Date } {
  return { desde: new Date(now.getTime() - DAYS_BACK * DAY_MS), hasta: new Date(now.getTime() + DAYS_AHEAD * DAY_MS) };
}

// Une cada servicio con el nombre del chofer. Más recientes primero.
export function joinServicios(usos: Uso[], choferes: Chofer[]): Servicio[] {
  const byId = new Map(choferes.map((c) => [String(c.id), c]));
  return usos
    .map((u) => {
      const c = u.choferId == null ? undefined : byId.get(String(u.choferId));
      return { ...u, chofer: c?.nombre ?? null, telefono: c?.telefono ?? null };
    })
    .sort((a, b) => b.desde.localeCompare(a.desde));
}

type Envelope<T> = { success?: boolean; data?: T };

async function get<T>(url: string, key: string, timeoutMs: number): Promise<T> {
  const res = await fetch(url, {
    headers: { "X-Integration-Key": key, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`Trasporti respondió ${res.status}`);
  const json = (await res.json()) as Envelope<T>;
  if (!json || json.data === undefined) throw new Error("Respuesta inesperada de Trasporti");
  return json.data;
}

export type TrasportiData = { servicios: Servicio[]; choferes: Chofer[]; desde: string; hasta: string };

export async function loadTrasporti(env: Record<string, string | undefined> = process.env, now = new Date(), timeoutMs = 10_000): Promise<TrasportiData> {
  const base = baseUrl(env.TRASPORTI_API_URL);
  const key = env.TRASPORTI_INTEGRATION_KEY?.trim();
  if (!base || !key) throw new Error("Falta TRASPORTI_API_URL o TRASPORTI_INTEGRATION_KEY");
  const { desde, hasta } = defaultRange(now);
  const [ch, us] = await Promise.all([
    get<{ choferes: Chofer[] }>(choferesUrl(base), key, timeoutMs),
    get<{ usos: Uso[] }>(usosUrl(base, desde, hasta), key, timeoutMs),
  ]);
  const choferes = ch.choferes ?? [];
  return {
    servicios: joinServicios(us.usos ?? [], choferes),
    choferes,
    desde: desde.toISOString(),
    hasta: hasta.toISOString(),
  };
}
