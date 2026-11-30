import { canon } from "./verification";

// Kilómetros por vehículo y día (Europe/Rome). Parte pura: fechas, lectura de OneTrack, datos de prueba y resúmenes.
export const ZONA = "Europe/Rome";
export const MAX_DIAS_RANGO = 31; // OneTrack no admite tramos de más de 31 días

export type KmFila = { targa: string; dia: string; km: number; fuente: string; prueba: boolean };

const fmtDia = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA, year: "numeric", month: "2-digit", day: "2-digit" });
export const diaRoma = (t: Date) => fmtDia.format(t);
export const hoyRoma = (ahora = new Date()) => diaRoma(ahora);

export function sumarDias(dia: string, n: number): string {
  const [y, m, d] = dia.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
}

export const esDia = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;

// Instante en que empieza un día en Roma (cambia con el horario de verano).
export function inicioDiaRoma(dia: string): Date {
  const [y, m, d] = dia.split("-").map(Number);
  for (const h of [22, 23]) {
    const t = new Date(Date.UTC(y, m - 1, d - 1, h));
    if (diaRoma(t) === dia && diaRoma(new Date(t.getTime() - 3_600_000)) !== dia) return t;
  }
  return new Date(Date.UTC(y, m - 1, d - 1, 23)); // no debería pasar
}

// Todos los días entre dos fechas, ambas incluidas.
export function diasRango(desde: string, hasta: string): string[] {
  const out: string[] = [];
  for (let d = desde; d <= hasta && out.length < 400; d = sumarDias(d, 1)) out.push(d);
  return out;
}

export type KmOneTrack = { targa: string; km: number; horas: number; viajes: number };

// Respuesta de GET /v1/driving-style de OneTrack -> km por matrícula. Las placas vacías se ignoran; si una placa sale dos veces se suman.
export function parseOneTrackKm(json: unknown): KmOneTrack[] {
  const lista = (json as { vehicles?: unknown })?.vehicles;
  if (!Array.isArray(lista)) throw new Error("respuesta inesperada de OneTrack");
  const por = new Map<string, KmOneTrack>();
  for (const v of lista as Record<string, unknown>[]) {
    const targa = canon(typeof v.plate === "string" ? v.plate : "");
    const km = Number(v.distanceKm);
    if (!targa || !Number.isFinite(km) || km < 0) continue;
    const x = por.get(targa) ?? { targa, km: 0, horas: 0, viajes: 0 };
    x.km += km;
    x.horas += Number(v.drivingHours) || 0;
    x.viajes += Number(v.trips) || 0;
    por.set(targa, x);
  }
  return [...por.values()].map((x) => ({ ...x, km: Math.round(x.km * 100) / 100 }));
}

// Km de PRUEBA (modo mock): siempre los mismos para una placa y un día, entre 30 y 190. Se guardan marcados como prueba.
export function kmPrueba(targa: string, dia: string): number {
  let h = 0;
  for (const c of `${canon(targa)}|${dia}`) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return 30 + (h % 161);
}

export type ResumenKm = { hoy: number; ayer: number; sieteDias: number; mes: number; total: number; dias: number; prueba: boolean };

// Km de hoy, ayer, últimos 7 días, mes en curso y total acumulado, a partir de las filas de UNA placa.
export function resumenKm(filas: { dia: string; km: number; prueba?: boolean }[], hoy = hoyRoma()): ResumenKm {
  const ayer = sumarDias(hoy, -1);
  const hace7 = sumarDias(hoy, -6);
  const mes = hoy.slice(0, 7);
  const r: ResumenKm = { hoy: 0, ayer: 0, sieteDias: 0, mes: 0, total: 0, dias: 0, prueba: false };
  for (const f of filas) {
    r.total += f.km;
    r.dias += 1;
    if (f.dia === hoy) r.hoy += f.km;
    if (f.dia === ayer) r.ayer += f.km;
    if (f.dia >= hace7 && f.dia <= hoy) r.sieteDias += f.km;
    if (f.dia.startsWith(mes)) r.mes += f.km;
    if (f.prueba) r.prueba = true;
  }
  const red = (n: number) => Math.round(n * 10) / 10;
  return { ...r, hoy: red(r.hoy), ayer: red(r.ayer), sieteDias: red(r.sieteDias), mes: red(r.mes), total: red(r.total) };
}

// Odómetro ESTIMADO: el odómetro base que puso una persona + los km que el hub ha sumado desde la fecha del base. No es el real.
export function odometroEstimado(kmBase: number | null, desde: string | null, filas: { dia: string; km: number }[]): number | null {
  if (kmBase === null) return null;
  const suma = filas.filter((f) => !desde || f.dia >= desde).reduce((s, f) => s + f.km, 0);
  return Math.round((kmBase + suma) * 10) / 10;
}

// Días del rango que todavía no tienen ningún dato guardado.
export function diasFaltantes(desde: string, hasta: string, conDatos: Set<string>): string[] {
  return diasRango(desde, hasta).filter((d) => !conDatos.has(d));
}

export function lotes<T>(a: T[], n: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < a.length; i += n) out.push(a.slice(i, i + n));
  return out;
}
