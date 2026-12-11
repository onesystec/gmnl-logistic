import { randomUUID } from "node:crypto";
import { sign, type EventApp } from "./events";
import { switchOn, webhookConfig } from "./propagation";

// Avisos a las apps que leen del hub su flota (ONE DRIVER Express y One Driver Salute) y su personal (hoy solo Express).
// El hub es la fuente principal: no manda los datos, solo avisa; la app vuelve a pedir /api/v1/apps/<app>/vehiculos.
// Usa el mismo webhook firmado y el mismo interruptor que la Propagación (HUB_PROPAGAR_<APP>=1, HUB_WEBHOOK_URL_<APP>,
// HUB_WEBHOOK_KEY_<APP>). Sin eso no sale nada. Un fallo nunca rompe el guardado: la app igual se sincroniza sola cada 15 min.
const APPS_FLOTA = ["trasporti", "farmacia"] as const;
const TIEMPO_MS = 4000;

type Env = Record<string, string | undefined>;

export function cuerpoAviso(destino: string, entidadId: string, accion: "crear" | "editar" | "borrar", usuario: string | null, ahora = new Date()) {
  return {
    evento: { id: `gmnl-flota-${randomUUID()}`, app: "gmnl", entidad: "vehiculo", entidadId, accion, usuario, fecha: ahora.toISOString(), antes: null, despues: null, detalles: { motivo: "flota_cambiada" } },
    origen: "gmnl", destino, reglaId: null, entregaId: null,
  };
}

// Manda un aviso firmado a una app. true = la app respondió 2xx. Nunca lanza.
async function postFirmado(app: EventApp, cuerpo: unknown, env: Env, tiempoMs = TIEMPO_MS): Promise<{ ok: boolean; respuesta?: unknown }> {
  const cfg = webhookConfig(app, env);
  if (!cfg || !switchOn(app, env)) return { ok: false };
  const body = JSON.stringify(cuerpo);
  const ts = String(Math.floor(Date.now() / 1000));
  try {
    const r = await fetch(cfg.url, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-GMNL-Destino": app, "X-GMNL-Timestamp": ts, "X-GMNL-Signature": sign(cfg.secret, ts, body) },
      body, cache: "no-store", signal: AbortSignal.timeout(tiempoMs),
    });
    return { ok: r.ok, respuesta: await r.json().catch(() => null) };
  } catch (e) {
    console.warn(`[aviso] no se pudo avisar a ${app}: ${e instanceof Error ? e.message : "error"}`);
    return { ok: false };
  }
}

export async function avisarFlota(entidadId: string, accion: "crear" | "editar" | "borrar", usuario: string | null, env: Env = process.env): Promise<void> {
  await Promise.all(APPS_FLOTA.map((app) => postFirmado(app, cuerpoAviso(app, entidadId, accion, usuario), env)));
}

// Aviso de «cambió el personal» (datos, documentos, foto o acceso de una persona) a las apps donde está esa persona.
export async function avisarPersonal(apps: EventApp[], workerId: number, usuario: string | null, env: Env = process.env): Promise<void> {
  await Promise.all(apps.map((app) => {
    const c = cuerpoAviso(app, String(workerId), "editar", usuario);
    return postFirmado(app, { ...c, evento: { ...c.evento, entidad: "trabajador", detalles: { motivo: "personal_cambiado" } } }, env);
  }));
}

// Contraseña nueva para la app: la app sincroniza (crea la cuenta o aplica el hash) y manda por correo los datos de acceso a
// `avisarA` (un responsable o admin, que se los da a la persona). La contraseña viaja solo en este aviso firmado: no se guarda.
export async function enviarClaveApp(app: EventApp, workerId: number, clave: string, avisarA: string, usuario: string, env: Env = process.env): Promise<{ ok: boolean; motivo: string | null }> {
  const c = cuerpoAviso(app, String(workerId), "editar", usuario);
  const r = await postFirmado(app, { ...c, evento: { ...c.evento, entidad: "trabajador", detalles: { motivo: "clave_app", trabajadorId: workerId, avisarA, clave } } }, env, 25_000); // Express crea la cuenta y manda el correo antes de responder
  const resp = (r.respuesta ?? {}) as { correo?: boolean; motivo?: string };
  if (!r.ok) return { ok: false, motivo: webhookConfig(app, env) && switchOn(app, env) ? "la app no respondió" : "el aviso a la app no está configurado" };
  return { ok: resp.correo === true, motivo: resp.correo === true ? null : resp.motivo ?? "la app no confirmó el correo" };
}
