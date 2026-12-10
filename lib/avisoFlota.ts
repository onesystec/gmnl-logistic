import { randomUUID } from "node:crypto";
import { sign } from "./events";
import { switchOn, webhookConfig } from "./propagation";

// Aviso de «cambió la flota» a las apps que leen sus vehículos del hub (hoy solo ONE DRIVER Express).
// El hub es la fuente principal: no manda los datos, solo avisa; la app vuelve a pedir /api/v1/apps/<app>/vehiculos.
// Usa el mismo webhook firmado y el mismo interruptor que la Propagación (HUB_PROPAGAR_<APP>=1, HUB_WEBHOOK_URL_<APP>,
// HUB_WEBHOOK_KEY_<APP>). Sin eso no sale nada. Un fallo nunca rompe el guardado: la app igual se sincroniza sola cada 15 min.
const APPS_FLOTA = ["trasporti"] as const;
const TIEMPO_MS = 4000;

type Env = Record<string, string | undefined>;

export function cuerpoAviso(destino: string, entidadId: string, accion: "crear" | "editar" | "borrar", usuario: string | null, ahora = new Date()) {
  return {
    evento: { id: `gmnl-flota-${randomUUID()}`, app: "gmnl", entidad: "vehiculo", entidadId, accion, usuario, fecha: ahora.toISOString(), antes: null, despues: null, detalles: { motivo: "flota_cambiada" } },
    origen: "gmnl", destino, reglaId: null, entregaId: null,
  };
}

export async function avisarFlota(entidadId: string, accion: "crear" | "editar" | "borrar", usuario: string | null, env: Env = process.env): Promise<void> {
  await Promise.all(APPS_FLOTA.map(async (app) => {
    const cfg = webhookConfig(app, env);
    if (!cfg || !switchOn(app, env)) return;
    const body = JSON.stringify(cuerpoAviso(app, entidadId, accion, usuario));
    const ts = String(Math.floor(Date.now() / 1000));
    try {
      await fetch(cfg.url, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-GMNL-Destino": app, "X-GMNL-Timestamp": ts, "X-GMNL-Signature": sign(cfg.secret, ts, body) },
        body, cache: "no-store", signal: AbortSignal.timeout(TIEMPO_MS),
      });
    } catch (e) {
      console.warn(`[flota] no se pudo avisar a ${app}: ${e instanceof Error ? e.message : "error"}`);
    }
  }));
}
