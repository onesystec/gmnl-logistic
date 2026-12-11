// Documentos del vehículo que GMNL comparte con las apps (hoy: Libretto y Seguro). Solo estos dos: nada de Bollo ni «Otro».
// La lista del hub lleva una firma de cada archivo (md5) para que la app solo lo descargue cuando cambia.
import type { DocTipo } from "./vehicles";

export const DOCS_PARA_APPS: DocTipo[] = ["libretto", "seguro"];
export const esDocParaApps = (t: string): t is "libretto" | "seguro" => (DOCS_PARA_APPS as string[]).includes(t);

export type DocFirmaRow = { vehicle_id: number; tipo: string; firma: string; mime: string; nombre_original: string | null; bytes: number };
export type DocApp = { firma: string; mime: string; nombre: string | null; bytes: number };
export type DocsApp = Record<"libretto" | "seguro", DocApp | null>;

// { libretto, seguro } de un vehículo; null si GMNL no tiene el archivo.
export function documentosDe(filas: DocFirmaRow[], vehicleId: number): DocsApp {
  const sacar = (tipo: string): DocApp | null => {
    const r = filas.find((f) => f.vehicle_id === vehicleId && f.tipo === tipo);
    return r ? { firma: r.firma, mime: r.mime, nombre: r.nombre_original, bytes: Number(r.bytes) } : null;
  };
  return { libretto: sacar("libretto"), seguro: sacar("seguro") };
}
