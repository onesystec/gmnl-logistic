// Finanzas dentro de GMNL: se muestra la MISMA app de Gamonal Finanzas (mismos submódulos y dashboards),
// en modo solo lectura y solo con los módulos de GAMONAL TRASPORTI SRL (sin Planilla ni Recursos Humanos).
// GMNL firma un pase corto con FINANZAS_API_KEY (= GMNL_LECTURA_KEY en Finanzas) y abre <FINANZAS_API_URL>/gmnl#t=<pase>.
// Finanzas comprueba la firma, entra como usuario de lectura y rechaza cualquier cambio. Solo para administradores.
import { createHmac } from "node:crypto";
import { baseUrl } from "./trasporti";

export { FINANZAS_VARS } from "./modules";

export const PASE_HORAS = 8;

// Pase firmado: base64url({ e, n, exp }) + "." + HMAC-SHA256 con el prefijo "gmnl-vista:" (el mismo que verifica Finanzas).
export function paseFinanzas(email: string, nombre: string, key: string, now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ e: email, n: nombre, exp: Math.floor(now / 1000) + PASE_HORAS * 3600 })).toString("base64url");
  const mac = createHmac("sha256", `gmnl-vista:${key.trim()}`).update(body).digest("base64url");
  return `${body}.${mac}`;
}

// Dirección de la vista. El pase va después de "#": el navegador no lo manda al servidor ni queda en registros.
export function vistaFinanzasUrl(env: Record<string, string | undefined> = process.env, email: string, nombre: string, now = Date.now()): string | null {
  const base = baseUrl(env.FINANZAS_API_URL);
  const key = env.FINANZAS_API_KEY?.trim();
  if (!base || !key || key.length < 24) return null;
  return `${base}/gmnl#t=${paseFinanzas(email, nombre, key, now)}`;
}

// ---------- One Driver Salute (Farmacia) dentro de GMNL ----------
// Misma idea: la app de Farmacia, en solo lectura y sin su menú lateral. El pase lleva una firma por cada clave que
// GMNL tiene para Farmacia (FARMACIA_VISTA_KEY y las de GMNL_API_KEYS_FARMACIA): Farmacia acepta el pase si alguna
// coincide con las suyas (GMNL_VISTA_KEY, HUB_SYNC_KEY o HUB_API_KEY). Así no hace falta ninguna clave nueva.
export function clavesFarmacia(env: Record<string, string | undefined> = process.env): string[] {
  const todas = [env.FARMACIA_VISTA_KEY ?? "", ...(env.GMNL_API_KEYS_FARMACIA ?? "").split(",")].map((k) => k.trim());
  return [...new Set(todas.filter((k) => k.length >= 24))];
}

export function paseConFirmas(email: string, nombre: string, keys: string[], now = Date.now()): string {
  const body = Buffer.from(JSON.stringify({ e: email, n: nombre, exp: Math.floor(now / 1000) + PASE_HORAS * 3600 })).toString("base64url");
  const macs = keys.map((k) => createHmac("sha256", `gmnl-vista:${k.trim()}`).update(body).digest("base64url"));
  return [body, ...macs].join(".");
}

// ---------- ONE DRIVER Express dentro de GMNL ----------
// Igual que Farmacia: firma con EXPRESS_VISTA_KEY (si existe) y con las claves que GMNL ya comparte con Trasporti
// (HUB_WEBHOOK_KEY_TRASPORTI, HUB_EVENTS_KEY_TRASPORTI, GMNL_API_KEYS_TRASPORTI). Express acepta cualquiera de las suyas.
export function clavesExpress(env: Record<string, string | undefined> = process.env): string[] {
  const todas = [env.EXPRESS_VISTA_KEY, env.HUB_WEBHOOK_KEY_TRASPORTI, env.HUB_EVENTS_KEY_TRASPORTI, ...(env.GMNL_API_KEYS_TRASPORTI ?? "").split(",")]
    .map((k) => (k ?? "").trim());
  return [...new Set(todas.filter((k) => k.length >= 24))];
}

export function vistaExpressUrl(env: Record<string, string | undefined> = process.env, email: string, nombre: string, now = Date.now()): string | null {
  const base = baseUrl(env.EXPRESS_WEB_URL);
  const keys = clavesExpress(env);
  if (!base || keys.length === 0) return null;
  return `${base}/gmnl#t=${paseConFirmas(email, nombre, keys, now)}`;
}

// ---------- OneTrack dentro de GMNL ----------
// OneTrack no comparte claves con el hub: usa la suya, ONETRACK_VISTA_KEY (= GMNL_VISTA_KEY en el backend de OneTrack, en Railway).
export function vistaOnetrackUrl(env: Record<string, string | undefined> = process.env, email: string, nombre: string, now = Date.now()): string | null {
  const base = baseUrl(env.ONETRACK_WEB_URL);
  const keys = [...new Set((env.ONETRACK_VISTA_KEY ?? "").split(",").map((k) => k.trim()).filter((k) => k.length >= 24))];
  if (!base || keys.length === 0) return null;
  return `${base}/gmnl#t=${paseConFirmas(email, nombre, keys, now)}`;
}

export function vistaFarmaciaUrl(env: Record<string, string | undefined> = process.env, email: string, nombre: string, now = Date.now()): string | null {
  const base = baseUrl(env.FARMACIA_WEB_URL);
  const keys = clavesFarmacia(env);
  if (!base || keys.length === 0) return null;
  return `${base}/gmnl#t=${paseConFirmas(email, nombre, keys, now)}`;
}
