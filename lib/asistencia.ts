// Asistencia y pagos de Express y Salute: parte pura (se prueba sola). Los datos llegan de lib/lecturaApps.ts.
import type { ExpressDia, SaluteChofer, SaluteDia } from "./lecturaApps";

export type EstadoDia = "trabajo" | "falta" | "vacaciones" | "justificada" | "descanso" | "pendiente" | null;

// Feriados nacionales de Italia (incluido el Lunes de Pascua), como «AAAA-MM-DD».
export function feriadosItalia(anio: number): Set<string> {
  // Pascua (algoritmo anónimo gregoriano)
  const a = anio % 19, b = Math.floor(anio / 100), c = anio % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
    g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
    l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
    mes = Math.floor((h + l - 7 * m + 114) / 31), dia = ((h + l - 7 * m + 114) % 31) + 1;
  const lunes = new Date(Date.UTC(anio, mes - 1, dia + 1)).toISOString().slice(0, 10);
  const fijos = ["01-01", "01-06", "04-25", "05-01", "06-02", "08-15", "11-01", "12-08", "12-25", "12-26"].map((x) => `${anio}-${x}`);
  return new Set([...fijos, lunes]);
}

export const diaSemana = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay(); // 0 = domingo
export function diasDelMes(mes: string): string[] {
  const [anio, m] = mes.split("-").map(Number);
  const n = new Date(Date.UTC(anio, m, 0)).getUTCDate();
  return Array.from({ length: n }, (_, i) => `${mes}-${String(i + 1).padStart(2, "0")}`);
}

export function estadoExpress(items: ExpressDia[] | undefined): EstadoDia {
  if (!items?.length) return null;
  if (items.some((x) => x.tipo === "SERVICIO")) return "trabajo";
  const p = items[0];
  if (p.pendiente) return "pendiente";
  if (p.tipo === "VACACIONES") return "vacaciones";
  if (p.tipo === "DESCANSO") return "descanso";
  return "justificada";
}

export function estadoSalute(d: SaluteDia | undefined): EstadoDia {
  if (!d) return null;
  if (d.giros > 0 || d.minutos > 0) return "trabajo";
  const p = (d.permiso ?? "").toLowerCase();
  if (!p) return null;
  if (p.includes("vacac")) return "vacaciones";
  if (p.includes("descans")) return "descanso";
  return "justificada";
}

const esIntermedio = (g: { codigo: string; nombre: string | null }) => /interm/i.test(`${g.codigo} ${g.nombre ?? ""}`);

// Resumen de Salute de un chofer en el mes: días con giros, giros, intermedios, domingos y feriados trabajados.
export function resumenSalute(c: SaluteChofer, feriados: Set<string>) {
  let dias = 0, domingos = 0, festivos = 0, intermedios = 0;
  for (const d of c.dias) {
    if (estadoSalute(d) !== "trabajo") continue;
    dias += 1;
    if (diaSemana(d.fecha) === 0) domingos += 1;
    else if (feriados.has(d.fecha)) festivos += 1;
    intermedios += d.detalle.filter(esIntermedio).length;
  }
  return { dias, giros: c.giros, intermedios, domingos, festivos, horas: Math.round(((c.minutos + c.minutos_carga) / 60) * 10) / 10, bultos: c.bultos, neto: c.neto, bruto: c.bruto };
}

// Cuenta los días por estado de una fila.
export function contar(dias: Record<string, EstadoDia>) {
  const r = { trabajo: 0, falta: 0, vacaciones: 0, justificada: 0, descanso: 0, pendiente: 0 };
  for (const e of Object.values(dias)) if (e) r[e] += 1;
  return r;
}

// Busca la ficha de GMNL de un chofer de Express o Salute por su nombre (la única que coincide; si hay dudas, ninguna).
export function fichaPorNombre<T extends { id: number; nombre: string }>(nombre: string, fichas: T[], coincide: (a: string, b: string) => boolean): T | null {
  const c = fichas.filter((f) => coincide(nombre, f.nombre));
  return c.length === 1 ? c[0] : null;
}
