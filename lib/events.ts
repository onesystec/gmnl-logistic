import { createHmac, timingSafeEqual } from "node:crypto";

// Bus de eventos del hub: las apps avisan aquí de quién hizo qué cambio. Este archivo es la parte pura (validar y firmar).

export const EVENT_APPS = ["trasporti", "farmacia", "onetrack", "finanzas", "secretary"] as const;
export type EventApp = (typeof EVENT_APPS)[number];
export const isEventApp = (s: string): s is EventApp => (EVENT_APPS as readonly string[]).includes(s);

export const ACCIONES = ["crear", "editar", "borrar"] as const;
export type Accion = (typeof ACCIONES)[number];

export const MAX_BODY_BYTES = 64 * 1024;
export const TOLERANCIA_S = 5 * 60; // un evento firmado hace más de 5 minutos se rechaza (evita repeticiones)

export type HubEvent = {
  id: string; // identificador único del evento, lo pone la app emisora (sirve para no guardarlo dos veces)
  app: EventApp;
  entidad: string; // chofer, vehiculo, servicio, giro, factura...
  entidadId: string;
  accion: Accion;
  usuario: string | null; // quién hizo el cambio
  fecha: string; // ISO 8601: cuándo ocurrió
  antes: Record<string, unknown> | null;
  despues: Record<string, unknown> | null;
  detalles: Record<string, unknown> | null;
};

// Variable de entorno con la clave de cada app: HUB_EVENTS_KEY_TRASPORTI, HUB_EVENTS_KEY_FARMACIA...
export const envKeyName = (app: EventApp) => `HUB_EVENTS_KEY_${app.toUpperCase()}`;

export function secretFor(app: EventApp, env: Record<string, string | undefined> = process.env): string | null {
  const s = env[envKeyName(app)]?.trim();
  return s && s.length >= 24 ? s : null;
}

// Firma: HMAC-SHA256 en hexadecimal de `${timestamp}.${cuerpo}` con la clave de la app.
export function sign(secret: string, timestamp: string, body: string): string {
  return createHmac("sha256", secret).update(`${timestamp}.${body}`).digest("hex");
}

export type SigResult = { ok: true } | { ok: false; motivo: "sin_cabeceras" | "fecha_fuera" | "firma_mala" };

export function verifySignature(
  secret: string, timestamp: string | null, signature: string | null, body: string, nowMs = Date.now(),
): SigResult {
  if (!timestamp || !signature) return { ok: false, motivo: "sin_cabeceras" };
  const t = Number(timestamp);
  if (!Number.isFinite(t) || Math.abs(nowMs / 1000 - t) > TOLERANCIA_S) return { ok: false, motivo: "fecha_fuera" };
  const a = Buffer.from(signature.trim().toLowerCase());
  const b = Buffer.from(sign(secret, timestamp, body));
  return a.length === b.length && timingSafeEqual(a, b) ? { ok: true } : { ok: false, motivo: "firma_mala" };
}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const ID_RE = /^[A-Za-z0-9._:-]{1,100}$/;
const ENTIDAD_RE = /^[a-z][a-z0-9_]{0,39}$/;

const ACCION_ALIAS: Record<string, Accion> = {
  crear: "crear", create: "crear", created: "crear",
  editar: "editar", update: "editar", updated: "editar",
  borrar: "borrar", delete: "borrar", deleted: "borrar",
};

export type Validation = { ok: true; event: HubEvent } | { ok: false; error: string };

// Valida el cuerpo del evento. `appCabecera` es la app que firmó: tiene que coincidir con la del cuerpo.
export function validateEvent(body: unknown, appCabecera: EventApp, now = new Date()): Validation {
  if (!isObj(body)) return { ok: false, error: "El cuerpo debe ser un objeto JSON" };
  const id = String(body.id ?? "");
  if (!ID_RE.test(id)) return { ok: false, error: "id inválido (1 a 100 caracteres: letras, números, . _ : -)" };
  const app = String(body.app ?? appCabecera);
  if (app !== appCabecera) return { ok: false, error: "La app del cuerpo no coincide con la que firmó" };
  const entidad = String(body.entidad ?? "").toLowerCase();
  if (!ENTIDAD_RE.test(entidad)) return { ok: false, error: "entidad inválida (minúsculas, números y _, hasta 40)" };
  const entidadId = String(body.entidadId ?? body.entidad_id ?? "").trim();
  if (!entidadId || entidadId.length > 100) return { ok: false, error: "entidadId obligatorio (hasta 100 caracteres)" };
  const accion = ACCION_ALIAS[String(body.accion ?? "").toLowerCase()];
  if (!accion) return { ok: false, error: "accion debe ser crear, editar o borrar" };

  let fecha = now.toISOString();
  if (body.fecha !== undefined && body.fecha !== null) {
    const d = new Date(String(body.fecha));
    if (Number.isNaN(d.getTime())) return { ok: false, error: "fecha inválida (usa ISO 8601)" };
    fecha = d.toISOString();
  }
  const objeto = (v: unknown): Record<string, unknown> | null | undefined =>
    v === undefined || v === null ? null : isObj(v) ? v : undefined;
  const antes = objeto(body.antes);
  const despues = objeto(body.despues);
  const detalles = objeto(body.detalles);
  if (antes === undefined || despues === undefined || detalles === undefined) {
    return { ok: false, error: "antes, despues y detalles deben ser objetos" };
  }
  const usuario = body.usuario == null ? null : String(body.usuario).trim().slice(0, 120) || null;

  return { ok: true, event: { id, app: appCabecera, entidad, entidadId, accion, usuario, fecha, antes, despues, detalles } };
}

export type Cambio = { campo: string; antes: unknown; despues: unknown };

// Diferencias campo a campo entre `antes` y `despues` (para enseñar el detalle del cambio).
export function diff(antes: Record<string, unknown> | null, despues: Record<string, unknown> | null): Cambio[] {
  const a = antes ?? {};
  const d = despues ?? {};
  const campos = [...new Set([...Object.keys(a), ...Object.keys(d)])].sort();
  return campos
    .filter((c) => JSON.stringify(a[c]) !== JSON.stringify(d[c]))
    .map((c) => ({ campo: c, antes: a[c], despues: d[c] }));
}

export function resumenEvento(e: Pick<HubEvent, "app" | "entidad" | "entidadId" | "accion" | "usuario">): string {
  const verbo = { crear: "creó", editar: "editó", borrar: "borró" }[e.accion];
  return `${e.usuario ?? "Alguien"} ${verbo} ${e.entidad} ${e.entidadId} en ${e.app}`;
}
