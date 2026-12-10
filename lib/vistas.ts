import { docEstado } from "./vehicles";

// Vistas de las listas de Flota y Trabajadores. Parte pura: se prueba sola.
export const VISTAS = ["lista", "tarjetas", "cuadricula", "vencimiento", "apps"] as const;
export type VistaId = (typeof VISTAS)[number];
export const isVista = (s: string | null | undefined): s is VistaId => VISTAS.includes(s as VistaId);
export const VISTA_TEXTO: Record<VistaId, string> = { tarjetas: "Tarjetas", cuadricula: "Cuadrícula", lista: "Lista", vencimiento: "Por vencimiento", apps: "Por app" };

export type Grupo = "vencido" | "30" | "60" | "vigente" | "sin";
export const GRUPOS: { id: Grupo; titulo: string }[] = [
  { id: "vencido", titulo: "Vencido" }, { id: "30", titulo: "Vence en 30 días" }, { id: "60", titulo: "Vence en 60 días" },
  { id: "vigente", titulo: "Vigente" }, { id: "sin", titulo: "Sin vencimientos" },
];

// Días hasta el vencimiento más próximo (negativo = ya vencido); null si no hay ninguno con fecha.
export function proximoVencimiento(docs: { vence: string | null }[], hoy = new Date()): number | null {
  let min: number | null = null;
  for (const d of docs) {
    const e = docEstado(d.vence, hoy);
    if (e.dias === null) continue;
    if (min === null || e.dias < min) min = e.dias;
  }
  return min;
}

export function grupoDe(dias: number | null): Grupo {
  if (dias === null) return "sin";
  if (dias < 0) return "vencido";
  if (dias <= 30) return "30";
  if (dias <= 60) return "60";
  return "vigente";
}

// Agrupa por el vencimiento más próximo y ordena cada grupo del más urgente al menos. Los grupos vacíos no salen.
export function agruparPorVencimiento<T extends { proximo: number | null }>(items: T[]): { id: Grupo; titulo: string; items: T[] }[] {
  return GRUPOS.map((g) => ({
    ...g,
    items: items.filter((i) => grupoDe(i.proximo) === g.id).sort((a, b) => (a.proximo ?? 0) - (b.proximo ?? 0)),
  })).filter((g) => g.items.length > 0);
}

// Orden estable: lo que no tiene dato (null) va siempre al final.
export function comparar(a: string | number | null, b: string | number | null): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return typeof a === "number" && typeof b === "number" ? a - b : String(a).localeCompare(String(b), "es", { sensitivity: "base", numeric: true });
}

export const claseVence = (iso: string | null, hoy = new Date()): "veh-ok" | "veh-aviso" | "veh-mal" | "veh-gris" => {
  const e = docEstado(iso, hoy);
  return e.estado === "vencido" ? "veh-mal" : e.estado === "por_vencer" ? "veh-aviso" : e.estado === "al_dia" ? "veh-ok" : "veh-gris";
};
export const textoVence = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "—");

// Vista «Por app»: en qué aplicación operativa está cada uno (Express = trasporti, Salute = farmacia).
export const GRUPOS_APP = [
  { id: "ambas", titulo: "En las dos apps" },
  { id: "trasporti", titulo: "Solo ONE DRIVER Express" },
  { id: "farmacia", titulo: "Solo One Driver Salute" },
  { id: "ninguna", titulo: "Sin app asignada" },
] as const;
export function grupoApp(apps: string[]): (typeof GRUPOS_APP)[number]["id"] {
  const t = apps.includes("trasporti"), f = apps.includes("farmacia");
  return t && f ? "ambas" : t ? "trasporti" : f ? "farmacia" : "ninguna";
}

// Grupos de las listas (arriba administración, luego las dos apps, Express, Salute y sin app).
export const GRUPOS_LISTA = [
  { id: "admin", titulo: "Administración y oficina" },
  { id: "ambas", titulo: "En las dos apps" },
  { id: "trasporti", titulo: "ONE DRIVER Express" },
  { id: "farmacia", titulo: "One Driver Salute" },
  { id: "ninguna", titulo: "Sin app asignada" },
] as const;
export type GrupoLista = (typeof GRUPOS_LISTA)[number]["id"];
export function grupoLista(apps: string[], esAdmin = false): GrupoLista {
  return esAdmin ? "admin" : grupoApp(apps);
}

// ¿Va en el grupo «Administración y oficina»? Por puesto o área; si el área dice Express o Salute, va con su app.
export function esAdministracion(puesto: string, area: string | null): boolean {
  const a = (area ?? "").toLowerCase();
  if (/express|salute|farmacia|trasporti|chofer/.test(a)) return false;
  return /^(administrador|oficina)$/i.test(puesto) || /admin|oficina/.test(a);
}
