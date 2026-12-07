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
