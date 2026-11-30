import type { Role } from "./auth";
import type { EventApp } from "./events";
import { HUB_APPS } from "./hubApps";

// Nivel de acceso de una persona en una app. Sin fila = sin acceso a esa app.
export const NIVELES = ["ver", "editar", "admin"] as const;
export type Nivel = (typeof NIVELES)[number];
export const isNivel = (s: string): s is Nivel => (NIVELES as readonly string[]).includes(s);
export const NIVEL_TEXTO: Record<Nivel, string> = { ver: "Ver", editar: "Editar", admin: "Administrar" };

export type AppsAcceso = Partial<Record<EventApp, Nivel>>;

export type Plantilla = {
  id: string;
  nombre: string;
  rol: Role; // rol de acceso al hub
  apps: AppsAcceso; // nivel en cada app
};

// Perfiles predefinidos. Son un punto de partida: se pueden editar en Trabajadores → Plantillas de permisos.
export const PLANTILLAS_INICIALES: Plantilla[] = [
  { id: "administrador", nombre: "Administrador", rol: "admin", apps: { farmacia: "admin", trasporti: "admin", onetrack: "admin", finanzas: "admin", secretary: "admin" } },
  { id: "oficina", nombre: "Oficina", rol: "oficina", apps: { farmacia: "ver", trasporti: "editar", onetrack: "ver", finanzas: "ver" } },
  { id: "chofer", nombre: "Chofer", rol: "lectura", apps: { farmacia: "ver", trasporti: "ver" } },
  { id: "almacen", nombre: "Almacén", rol: "oficina", apps: { farmacia: "editar" } },
  { id: "solo_lectura", nombre: "Solo lectura", rol: "lectura", apps: { farmacia: "ver", trasporti: "ver", onetrack: "ver" } },
];

// Plantilla que se sugiere según el puesto del trabajador.
export const PLANTILLA_POR_PUESTO: Record<string, string> = {
  chofer: "chofer", oficina: "oficina", almacen: "almacen", administrador: "administrador",
};

// Lee los niveles de un formulario: campos nivel_<app> con "", "ver", "editar" o "admin".
export function appsDeForm(get: (name: string) => string | null): AppsAcceso {
  const out: AppsAcceso = {};
  for (const a of HUB_APPS) {
    const v = get(`nivel_${a.id}`) ?? "";
    if (isNivel(v)) out[a.id] = v;
  }
  return out;
}

// Resumen para la actividad: { farmacia: "ver", trasporti: "editar" }.
export const appsResumen = (a: AppsAcceso): Record<string, string> =>
  Object.fromEntries(HUB_APPS.filter((x) => a[x.id]).map((x) => [x.id, a[x.id] as string]));

// Para dibujar una fila de selección. `todas` pone el mismo nivel en todas las apps (atajo "todas").
export function todasLasApps(nivel: Nivel | null): AppsAcceso {
  const out: AppsAcceso = {};
  if (nivel) for (const a of HUB_APPS) out[a.id] = nivel;
  return out;
}

export function sanitizarApps(raw: unknown): AppsAcceso {
  const out: AppsAcceso = {};
  if (typeof raw !== "object" || raw === null) return out;
  for (const a of HUB_APPS) {
    const v = (raw as Record<string, unknown>)[a.id];
    if (typeof v === "string" && isNivel(v)) out[a.id] = v;
  }
  return out;
}
