import { timingSafeEqual } from "node:crypto";
import { EVENT_APPS, type EventApp } from "./events";
import { validIntegrationKey } from "./auth";

// Las cinco apps que se conectan al hub. Mismo identificador que usan los eventos.
export const HUB_APPS: { id: EventApp; nombre: string }[] = [
  { id: "farmacia", nombre: "One Driver Salute" },
  { id: "trasporti", nombre: "ONE DRIVER Express (Trasporti)" },
  { id: "onetrack", nombre: "OneTrack" },
  { id: "finanzas", nombre: "Gamonal Finanzas" },
  { id: "secretary", nombre: "MY SECRETARY" },
];
export const appNombre = (id: string) => HUB_APPS.find((a) => a.id === id)?.nombre ?? id;
export const isHubApp = (s: string): s is EventApp => (EVENT_APPS as readonly string[]).includes(s);

// Clave de integración de cada app: GMNL_API_KEYS_<APP> (varias separadas por coma, mínimo 24 caracteres cada una).
export const keysEnvName = (app: EventApp) => `GMNL_API_KEYS_${app.toUpperCase()}`;

const same = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

export type KeyOwner = { app: EventApp | null }; // app = null: clave general antigua (GMNL_API_KEYS), sin app asociada

// A qué app pertenece una clave. Las claves por app limitan lo que se devuelve a esa app; la clave general
// de siempre (GMNL_API_KEYS) sigue funcionando igual que antes. null = clave inválida.
export function appForKey(key: string | null, env: Record<string, string | undefined> = process.env): KeyOwner | null {
  if (!key) return null;
  for (const a of HUB_APPS) {
    const raw = env[keysEnvName(a.id)];
    if (!raw) continue;
    const ok = raw.split(",").map((s) => s.trim()).filter((s) => s.length >= 24).some((valid) => same(valid, key));
    if (ok) return { app: a.id };
  }
  return validIntegrationKey(key, env.GMNL_API_KEYS) ? { app: null } : null;
}

export type Permiso = { ver: boolean; editar: boolean };
export type Matriz = Record<EventApp, Permiso>;

export const matrizVacia = (): Matriz =>
  Object.fromEntries(HUB_APPS.map((a) => [a.id, { ver: false, editar: false }])) as Matriz;

// "Editar" implica "ver": una app que puede editar tiene que poder ver.
export const normalizarPermiso = (p: Permiso): Permiso => ({ ver: p.ver || p.editar, editar: p.editar });

export const permisoTexto = (p: Permiso) => (p.editar ? "ver y editar" : p.ver ? "ver" : "sin acceso");

// Lee una matriz de un formulario: campos ver_<app> y editar_<app> (casillas).
export function matrizDeForm(get: (name: string) => string | null): Matriz {
  const m = matrizVacia();
  for (const a of HUB_APPS) m[a.id] = normalizarPermiso({ ver: get(`ver_${a.id}`) === "on", editar: get(`editar_${a.id}`) === "on" });
  return m;
}

// Resumen para el registro de actividad: { farmacia: "ver", trasporti: "ver y editar" } (solo las apps con acceso).
export function matrizResumen(m: Matriz): Record<string, string> {
  return Object.fromEntries(HUB_APPS.filter((a) => m[a.id].ver || m[a.id].editar).map((a) => [a.id, permisoTexto(m[a.id])]));
}

export const GPS_PROVEEDORES = ["velocity", "onetrack", "mock"] as const;
export const isGpsProveedor = (s: string) => (GPS_PROVEEDORES as readonly string[]).includes(s);
