// Cumpleaños del personal. Parte pura: se prueba sola.
export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];

export type ConFecha = { id: number; nombre: string; fechaNacimiento: string | null };
export type Cumple = { id: number; nombre: string; dia: number; mes: number; edad: number | null };

// «2026-12» → { anio: 2026, mes: 12 }; si no es válido, el mes de `hoy`.
export function leerMes(s: string | null | undefined, hoy = new Date()): { anio: number; mes: number } {
  const m = /^(\d{4})-(\d{2})$/.exec(s ?? "");
  if (m) { const anio = Number(m[1]), mes = Number(m[2]); if (anio >= 2000 && anio <= 2100 && mes >= 1 && mes <= 12) return { anio, mes }; }
  return { anio: hoy.getFullYear(), mes: hoy.getMonth() + 1 };
}
export const claveMes = (anio: number, mes: number) => `${anio}-${String(mes).padStart(2, "0")}`;
export function moverMes(anio: number, mes: number, delta: number): { anio: number; mes: number } {
  const t = anio * 12 + (mes - 1) + delta;
  return { anio: Math.floor(t / 12), mes: (t % 12) + 1 };
}
export const nombreMes = (mes: number) => MESES[mes - 1] ?? "";

function partes(iso: string | null): { a: number; m: number; d: number } | null {
  const x = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  return x ? { a: Number(x[1]), m: Number(x[2]), d: Number(x[3]) } : null;
}

// Los que cumplen años en ese mes, ordenados por día. Los nacidos el 29 de febrero cumplen el 28 si el año no es bisiesto.
export function cumpleanosDelMes(personas: ConFecha[], anio: number, mes: number): Cumple[] {
  const bisiesto = (anio % 4 === 0 && anio % 100 !== 0) || anio % 400 === 0;
  const r: Cumple[] = [];
  for (const p of personas) {
    const f = partes(p.fechaNacimiento);
    if (!f || f.m !== mes) continue;
    const dia = f.m === 2 && f.d === 29 && !bisiesto ? 28 : f.d;
    r.push({ id: p.id, nombre: p.nombre, dia, mes, edad: anio - f.a > 0 && anio - f.a < 120 ? anio - f.a : null });
  }
  return r.sort((a, b) => a.dia - b.dia || a.nombre.localeCompare(b.nombre, "es"));
}

// Próximos cumpleaños desde hoy (incluido), en los próximos `dias` días.
export function proximosCumpleanos(personas: ConFecha[], hoy: Date, dias = 30): (Cumple & { faltan: number })[] {
  const base = Date.UTC(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
  const r: (Cumple & { faltan: number })[] = [];
  for (const p of personas) {
    const f = partes(p.fechaNacimiento);
    if (!f) continue;
    for (const anio of [hoy.getFullYear(), hoy.getFullYear() + 1]) {
      const c = cumpleanosDelMes([p], anio, f.m)[0];
      if (!c) continue;
      const faltan = Math.round((Date.UTC(anio, f.m - 1, c.dia) - base) / 86400000);
      if (faltan >= 0) { if (faltan <= dias) r.push({ ...c, faltan }); break; }
    }
  }
  return r.sort((a, b) => a.faltan - b.faltan);
}

// Cuadrícula del calendario (lunes a domingo): null en los huecos antes del día 1 y después del último.
export function semanasDelMes(anio: number, mes: number): (number | null)[][] {
  const primero = new Date(Date.UTC(anio, mes - 1, 1)).getUTCDay(); // 0 = domingo
  const hueco = (primero + 6) % 7;
  const total = new Date(Date.UTC(anio, mes, 0)).getUTCDate();
  const celdas: (number | null)[] = [...Array(hueco).fill(null), ...Array.from({ length: total }, (_, i) => i + 1)];
  while (celdas.length % 7) celdas.push(null);
  const sem: (number | null)[][] = [];
  for (let i = 0; i < celdas.length; i += 7) sem.push(celdas.slice(i, i + 7));
  return sem;
}
