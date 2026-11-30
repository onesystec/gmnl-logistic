import { envKeyName, type EventApp } from "./events";
import { keysEnvName } from "./hubApps";
import { switchOn, webhookConfig } from "./propagation";

// Estado de conexión de una app con el hub, a partir de lo que hay configurado y de la última comunicación.
export type Conexion = {
  lectura: boolean; // tiene clave para leer del hub (GMNL_API_KEYS_<APP>)
  eventos: boolean; // tiene clave para avisar de cambios (HUB_EVENTS_KEY_<APP>)
  webhook: boolean; // el hub puede enviarle cambios (dirección + clave) y el interruptor está encendido
  estado: "sin_configurar" | "configurada" | "conectada";
};

const largo = (v: string | undefined) => (v?.trim().length ?? 0) >= 24;

export function conexionDe(app: EventApp, ultima: string | null, env: Record<string, string | undefined> = process.env): Conexion {
  const lectura = (env[keysEnvName(app)] ?? "").split(",").some((k) => largo(k));
  const eventos = largo(env[envKeyName(app)]);
  const webhook = webhookConfig(app, env) !== null && switchOn(app, env);
  const configurada = lectura || eventos || webhook;
  return { lectura, eventos, webhook, estado: !configurada ? "sin_configurar" : ultima ? "conectada" : "configurada" };
}

export const ESTADO_TEXTO = { sin_configurar: "Sin configurar", configurada: "Configurada, sin comunicación todavía", conectada: "Conectada" } as const;

// "hace 5 min", "hace 2 h", "hace 3 días"
export function hace(iso: string, ahora = Date.now()): string {
  const min = Math.max(0, Math.round((ahora - new Date(iso).getTime()) / 60_000));
  if (min < 1) return "ahora mismo";
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 48) return `hace ${h} h`;
  return `hace ${Math.round(h / 24)} días`;
}
