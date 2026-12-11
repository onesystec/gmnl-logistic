// Lo que GMNL comparte con las apps de cada vehículo: documentos (Libretto, Seguro, Bollo y «Otro documento»), foto y km.
// La lista del hub lleva una firma de cada archivo (md5) para que la app solo lo descargue cuando cambia.
import type { DocTipo } from "./vehicles";

export const DOCS_PARA_APPS: DocTipo[] = ["libretto", "seguro", "bollo", "otro"];
export const esDocParaApps = (t: string): t is "libretto" | "seguro" | "bollo" | "otro" => (DOCS_PARA_APPS as string[]).includes(t);

export type DocFirmaRow = { vehicle_id: number; tipo: string; firma: string; mime: string; nombre_original: string | null; bytes: number };
export type DocApp = { firma: string; mime: string; nombre: string | null; bytes: number };
export type DocsApp = Record<"libretto" | "seguro" | "bollo" | "otro", DocApp | null>;

// { libretto, seguro, bollo, otro } de un vehículo; null si GMNL no tiene el archivo.
export function documentosDe(filas: DocFirmaRow[], vehicleId: number): DocsApp {
  const sacar = (tipo: string): DocApp | null => {
    const r = filas.find((f) => f.vehicle_id === vehicleId && f.tipo === tipo);
    return r ? { firma: r.firma, mime: r.mime, nombre: r.nombre_original, bytes: Number(r.bytes) } : null;
  };
  return { libretto: sacar("libretto"), seguro: sacar("seguro"), bollo: sacar("bollo"), otro: sacar("otro") };
}

export type FotoFirmaRow = { id: number; firma: string; mime: string; bytes: number };
export type FotoApp = { firma: string; mime: string; bytes: number };
export const fotoDe = (filas: FotoFirmaRow[], vehicleId: number): FotoApp | null => {
  const r = filas.find((f) => f.id === vehicleId);
  return r ? { firma: r.firma, mime: r.mime, bytes: Number(r.bytes) } : null;
};

// Km de uso del vehículo: el odómetro estimado (base que puso una persona + km diarios que suma el hub desde esa fecha) y el próximo service.
// Los km de PRUEBA (modo mock) no cuentan. Sin odómetro base no hay odómetro: la app no toca los suyos.
export type KmBaseRow = { id: number; km_base: number | null; km_base_desde: string | null };
export type KmDiaRow = { targa: string; dia: string; km: number; prueba?: boolean };
export type KmApp = { odometro: number | null; proximoService: number | null };
export function kmDe(v: { id: number; targa: string; proximoServiceKm: number | null }, bases: KmBaseRow[], dias: KmDiaRow[], canon: (t: string) => string): KmApp {
  const base = bases.find((b) => b.id === v.id);
  let odometro: number | null = null;
  if (base && base.km_base != null) {
    const desde = base.km_base_desde ? base.km_base_desde.slice(0, 10) : null;
    const k = canon(v.targa);
    const suma = dias.filter((f) => !f.prueba && canon(f.targa) === k && (!desde || f.dia.slice(0, 10) >= desde)).reduce((s, f) => s + Number(f.km), 0);
    odometro = Math.round((Number(base.km_base) + suma) * 10) / 10;
  }
  return { odometro, proximoService: v.proximoServiceKm ?? null };
}
