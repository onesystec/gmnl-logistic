import { docEstado } from "./vehicles";

// Vistas de las listas de Flota y Trabajadores. Parte pura: se prueba sola.
export const VISTAS = ["lista", "tarjetas", "cuadricula", "vencimiento"] as const;
export type VistaId = (typeof VISTAS)[number];
export const isVista = (s: string | null | undefined): s is VistaId => VISTAS.includes(s as VistaId);
export const VISTA_TEXTO: Record<VistaId, string> = { tarjetas: "Tarjetas", cuadricula: "Cuadrícula", lista: "Lista", vencimiento: "Por vencimiento" };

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

// Grupos de las listas: arriba quien entra a GMNL, luego las dos apps, Express, Salute y sin app.
export const GRUPOS_LISTA = [
  { id: "gmnl", titulo: "GMNL · Administración" },
  { id: "ambas", titulo: "ONE DRIVER Express y One Driver Salute" },
  { id: "trasporti", titulo: "ONE DRIVER Express" },
  { id: "farmacia", titulo: "One Driver Salute" },
  { id: "ninguna", titulo: "Sin app asignada" },
] as const;
export type GrupoLista = (typeof GRUPOS_LISTA)[number]["id"];
export function grupoLista(apps: string[], enGmnl = false): GrupoLista {
  return enGmnl ? "gmnl" : grupoApp(apps);
}

// Agrupa por un texto libre (área, puesto, empresa…): orden alfabético y «sin dato» al final.
export function agruparPorTexto<T>(items: T[], clave: (i: T) => string | null | undefined, sinDato: string): { id: string; titulo: string; items: T[] }[] {
  const mapa = new Map<string, T[]>();
  for (const i of items) { const k = (clave(i) ?? "").trim(); mapa.set(k, [...(mapa.get(k) ?? []), i]); }
  return [...mapa.entries()]
    .sort(([a], [b]) => (a === "" ? 1 : b === "" ? -1 : a.localeCompare(b, "es", { sensitivity: "base" })))
    .map(([k, its]) => ({ id: k || "_sin", titulo: k || sinDato, items: its }));
}

// Apps de una persona contando también su área (EXPRESS → Express, FARMACIA/SALUTE → Salute), aunque todavía no esté activada.
export function appsConArea(apps: string[], area: string | null): string[] {
  const a = (area ?? "").toLowerCase();
  const r = new Set(apps);
  if (/express|trasporti/.test(a)) r.add("trasporti");
  if (/farmacia|salute|salud/.test(a)) r.add("farmacia");
  return [...r];
}
// ¿Va en el grupo de GMNL? Si tiene acceso activo, o si su área o puesto es de administración u oficina.
export function enGmnl(accesoActivo: boolean, puesto: string, area: string | null): boolean {
  if (accesoActivo) return true;
  const a = (area ?? "").toLowerCase();
  if (/express|salute|farmacia|trasporti|salud/.test(a)) return false;
  return /admin|oficina/.test(a) || /^(administrador|oficina)$/i.test(puesto);
}
