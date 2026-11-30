import { sign } from "./events";
import { HUB_APPS, isHubApp } from "./hubApps";
import type { EventApp, HubEvent } from "./events";

// Propagación: cuando una app avisa de un cambio, el hub puede reenviarlo (webhook firmado) a otras apps según reglas.
// Todo lo que escribe en otra app está detrás de un interruptor por app (HUB_PROPAGAR_<APP>=1), apagado por defecto.

export const MAX_INTENTOS = 5;
export const BACKOFF_MIN = [1, 5, 30, 120, 720]; // minutos de espera antes del reintento 1, 2, 3...

export type Regla = { id: number; entidad: string; origen: EventApp; destino: EventApp; activa: boolean };

export type Estado = "pendiente" | "ok" | "fallo" | "conflicto" | "apagado";

export const switchName = (app: EventApp) => `HUB_PROPAGAR_${app.toUpperCase()}`;
export const switchOn = (app: EventApp, env: Record<string, string | undefined> = process.env) => env[switchName(app)]?.trim() === "1";

export const webhookUrlName = (app: EventApp) => `HUB_WEBHOOK_URL_${app.toUpperCase()}`;
export const webhookKeyName = (app: EventApp) => `HUB_WEBHOOK_KEY_${app.toUpperCase()}`;

// Dirección y clave del webhook de una app destino, o null si falta algo.
export function webhookConfig(app: EventApp, env: Record<string, string | undefined> = process.env): { url: string; secret: string } | null {
  const url = env[webhookUrlName(app)]?.trim();
  const secret = env[webhookKeyName(app)]?.trim();
  if (!url || !secret || secret.length < 24) return null;
  try {
    const u = new URL(url);
    return u.protocol === "https:" || u.protocol === "http:" ? { url, secret } : null;
  } catch {
    return null;
  }
}

// A qué apps hay que reenviar este evento: reglas activas con la misma entidad y origen, sin repetir y sin volver al origen.
export function destinosDe(reglas: Regla[], e: Pick<HubEvent, "app" | "entidad">): { regla: Regla; destino: EventApp }[] {
  const vistos = new Set<string>();
  const out: { regla: Regla; destino: EventApp }[] = [];
  for (const r of reglas) {
    if (!r.activa || r.entidad !== e.entidad || r.origen !== e.app || r.destino === e.app) continue;
    if (vistos.has(r.destino)) continue;
    vistos.add(r.destino);
    out.push({ regla: r, destino: r.destino });
  }
  return out;
}

export const proximoIntento = (intentos: number, ahora = new Date()): Date =>
  new Date(ahora.getTime() + (BACKOFF_MIN[Math.min(intentos, BACKOFF_MIN.length) - 1] ?? 720) * 60_000);

// Qué hacer con la respuesta de la app destino: 2xx ok; 409 conflicto (la app no quiso pisar sus datos); otro error, se reintenta.
export function clasificar(status: number): "ok" | "conflicto" | "fallo" {
  if (status >= 200 && status < 300) return "ok";
  if (status === 409) return "conflicto";
  return "fallo";
}

export type Entrega = { url: string; headers: Record<string, string>; body: string };

export function construirEntrega(
  cfg: { url: string; secret: string }, e: HubEvent, destino: EventApp, reglaId: number, entregaId: number, now = Date.now(),
): Entrega {
  const body = JSON.stringify({ evento: e, origen: e.app, destino, reglaId, entregaId });
  const ts = String(Math.floor(now / 1000));
  return {
    url: cfg.url,
    body,
    headers: {
      "Content-Type": "application/json",
      "X-GMNL-Destino": destino,
      "X-GMNL-Timestamp": ts,
      "X-GMNL-Signature": sign(cfg.secret, ts, body),
    },
  };
}

export const parseRegla = (entidad: string, origen: string, destino: string): { entidad: string; origen: EventApp; destino: EventApp } | null => {
  const e = entidad.trim().toLowerCase();
  if (!/^[a-z][a-z0-9_]{0,39}$/.test(e) || !isHubApp(origen) || !isHubApp(destino) || origen === destino) return null;
  return { entidad: e, origen, destino };
};

export const appsDestino = HUB_APPS;
