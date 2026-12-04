// Fechas de Excel y de texto. Devuelve "AAAA-MM-DD", null si está vacía («-», «n/d»…) y undefined si no se entiende.
const MESES: Record<string, number> = {
  gen: 1, ene: 1, jan: 1, feb: 2, mar: 3, apr: 4, abr: 4, mag: 5, may: 5, giu: 6, jun: 6, lug: 7, jul: 7, ago: 8, aug: 8, set: 9, sep: 9, ott: 10, oct: 10, nov: 11, dic: 12, dec: 12,
};
const VACIOS = new Set(["", "-", "--", "—", "–", "n/d", "nd", "n.d.", "na", "n/a", "n.a.", "?", "??", "???", "ninguno", "nessuno"]);

const valida = (y: number, m: number, d: number): string | undefined => {
  const f = new Date(Date.UTC(y, m - 1, d));
  return y >= 1950 && y <= 2100 && f.getUTCFullYear() === y && f.getUTCMonth() === m - 1 && f.getUTCDate() === d ? f.toISOString().slice(0, 10) : undefined;
};
const anio = (s: string) => (s.length === 2 ? (+s < 70 ? 2000 + +s : 1900 + +s) : +s);

// Una fecha real de Excel (Date): se toma el día en UTC, que es como Excel guarda las fechas, para no correr un día por el huso horario.
export function fechaDeDate(d: Date): string | null {
  return Number.isNaN(d.getTime()) ? null : `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
}

export function parseFechaFlexible(texto: string): string | null | undefined {
  const t = String(texto ?? "").trim();
  if (VACIOS.has(t.toLowerCase())) return null;
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/.exec(t); // 2026-12-01 y 2026-12-01T00:00:00.000Z
  if (m) return valida(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{2}|\d{4})(?:\s.*)?$/.exec(t); // dd/mm/aaaa, dd-mm-aaaa, dd.mm.aaaa, d/m/aa
  if (m) return valida(anio(m[3]), +m[2], +m[1]);
  if (/^\d{5}(\.\d+)?$/.test(t)) { // número de serie de Excel
    const f = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(t)) * 86_400_000);
    return valida(f.getUTCFullYear(), f.getUTCMonth() + 1, f.getUTCDate());
  }
  m = /^[A-Za-z]{3},? ([A-Za-z]{3}) (\d{1,2}) (\d{4})(?:\s.*)?$/.exec(t); // «Tue Dec 01 2026 00:00:00 GMT+0000…» (una fecha convertida a texto)
  if (m && MESES[m[1].toLowerCase()]) return valida(+m[3], MESES[m[1].toLowerCase()], +m[2]);
  m = /^(\d{1,2})[\s\-\/.]*(?:de\s+)?([A-Za-zÀ-ÿ]{3,})\.?[\s\-\/.,]*(?:de\s+)?(\d{2}|\d{4})$/.exec(t); // 1 dicembre 2026, 01-dic-26, 1 de diciembre de 2026
  if (m) { const mes = MESES[m[2].slice(0, 3).toLowerCase()]; return mes ? valida(anio(m[3]), mes, +m[1]) : undefined; }
  return undefined;
}
