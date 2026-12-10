// Importación desde AppSheet (hoja «APP GT 1.0»): lectura de los CSV de «Hoja 1» (personas) y «Hoja 2» (vehículos)
// y cruce con lo que ya está en GMNL. Parte pura, sin base de datos: se usa en el navegador y se prueba sola.
// Regla: solo se completan las fichas que YA existen en GMNL; nunca se crea a nadie ni se pisa lo que ya hay.

export type FilaPersona = {
  fila: number; nombre: string; cargo: string; estado: string; nacionalidad: string; nacimiento: string | null; foto: string;
  telefono: string; email: string; direccion: string; area: string;
  docs: { tipo: string; archivo: string; vence: string | null }[];
};
export type FilaVehiculo = {
  fila: number; targa: string; modelo: string; anio: number | null; foto: string;
  docs: { tipo: string; archivo: string; vence: string | null }[];
};

// ---- CSV (como lo descarga Google Sheets: comas, comillas dobles) ----
export function parseCsv(texto: string): string[][] {
  const out: string[][] = [];
  let fila: string[] = [];
  let campo = "";
  let comillas = false;
  const t = texto.replace(/^﻿/, "");
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (comillas) {
      if (c === '"' && t[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') comillas = false;
      else campo += c;
    } else if (c === '"') comillas = true;
    else if (c === ",") { fila.push(campo); campo = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      fila.push(campo); out.push(fila); fila = []; campo = "";
    } else campo += c;
  }
  if (campo !== "" || fila.length) { fila.push(campo); out.push(fila); }
  return out;
}

const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
export const normTitulo = (s: string) => sinAcentos(s).toUpperCase().replace(/[^A-Z0-9]+/g, " ").trim();

// dd/mm/aaaa (o d/m/aa) -> aaaa-mm-dd. Lo demás -> null.
export function fechaAppsheet(s: string): string | null {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/.exec((s ?? "").trim());
  if (!m) return /^\d{4}-\d{2}-\d{2}$/.test((s ?? "").trim()) ? s.trim() : null;
  const d = Number(m[1]), mes = Number(m[2]);
  let a = Number(m[3]);
  if (a < 100) a += 2000;
  if (mes < 1 || mes > 12 || d < 1 || d > 31 || a < 1900 || a > 2100) return null;
  return `${a}-${String(mes).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

// Fila de títulos: la primera de las 5 primeras que contiene las columnas pedidas.
function cabecera(m: string[][], requeridas: string[]): { i: number; col: Map<string, number[]> } | null {
  for (let i = 0; i < Math.min(5, m.length); i++) {
    const col = new Map<string, number[]>();
    m[i].forEach((t, k) => { const n = normTitulo(t); if (n) col.set(n, [...(col.get(n) ?? []), k]); });
    if (requeridas.every((r) => col.has(r))) return { i, col };
  }
  return null;
}
const v = (fila: string[], col: Map<string, number[]>, titulo: string, n = 0) => {
  const k = col.get(normTitulo(titulo))?.[n];
  return k === undefined ? "" : String(fila[k] ?? "").trim();
};

// Columna de AppSheet -> tipo de documento de GMNL (con su columna de vencimiento).
export const DOCS_PERSONA: { col: string; vence: string; tipo: string }[] = [
  { col: "CARTA DI IDENTITA", vence: "SCADENZA CARTA IDENTITA", tipo: "carta_identita" },
  { col: "C. FISCALE", vence: "SCADENZA C. FISCALE", tipo: "codice_fiscale" },
  { col: "PERMESSO DI SOGGIORNO", vence: "SCADENZA SOGGIORNO", tipo: "permesso_soggiorno" },
  { col: "PASSAPORTO", vence: "SCADENZA PASSAPORTO", tipo: "pasaporte" },
  { col: "PATENTE", vence: "SCADENZA PATENTE", tipo: "patente" },
  { col: "TRADUZIONE PATENTE", vence: "SCADENZA TRADUZIONE", tipo: "patente_traduccion" },
];

export function leerPersonas(m: string[][]): FilaPersona[] | null {
  const h = cabecera(m, ["NOMBRE", "CARGO"]);
  if (!h) return null;
  const out: FilaPersona[] = [];
  for (let i = h.i + 1; i < m.length; i++) {
    const f = m[i];
    const nombre = v(f, h.col, "NOMBRE");
    if (!nombre) continue;
    const nac = fechaAppsheet(v(f, h.col, "CUMPLEAÑOS"));
    out.push({
      fila: i + 1, nombre, cargo: v(f, h.col, "CARGO"), estado: v(f, h.col, "ESTADO"), nacionalidad: v(f, h.col, "NACIONALIDAD"),
      nacimiento: nac && nac < "2010-01-01" ? nac : null, // un «cumpleaños» reciente no es una fecha de nacimiento
      foto: v(f, h.col, "IMAGEN"), telefono: v(f, h.col, "TELEFONO"), email: v(f, h.col, "CORREO ELECTRONICO"), direccion: v(f, h.col, "DIRECCION"), area: v(f, h.col, "AREA"),
      docs: DOCS_PERSONA.map((d) => ({ tipo: d.tipo, archivo: v(f, h.col, d.col), vence: fechaAppsheet(v(f, h.col, d.vence)) })).filter((d) => d.archivo || d.vence),
    });
  }
  return out;
}

// Hoja 2: «ASEGURAZIONE» sale dos veces: la 1.ª es el archivo, la 2.ª la fecha de vencimiento.
export function leerVehiculos(m: string[][]): FilaVehiculo[] | null {
  const h = cabecera(m, ["TARGA", "MODELO"]);
  if (!h) return null;
  const out: FilaVehiculo[] = [];
  for (let i = h.i + 1; i < m.length; i++) {
    const f = m[i];
    const targa = canonTarga(v(f, h.col, "TARGA"));
    if (!targa) continue;
    const seguro1 = v(f, h.col, "ASEGURAZIONE", 0), seguro2 = v(f, h.col, "ASEGURAZIONE", 1);
    const archivoSeguro = fechaAppsheet(seguro1) ? "" : seguro1;
    const venceSeguro = fechaAppsheet(seguro2) ?? fechaAppsheet(seguro1);
    const anio = Number(v(f, h.col, "AÑO"));
    out.push({
      fila: i + 1, targa, modelo: v(f, h.col, "MODELO"), anio: Number.isInteger(anio) && anio > 1950 && anio < 2100 ? anio : null, foto: v(f, h.col, "IMAGEN"),
      docs: [
        { tipo: "libretto", archivo: v(f, h.col, "LIBRETO"), vence: null },
        { tipo: "seguro", archivo: archivoSeguro, vence: venceSeguro },
        { tipo: "revision", archivo: "", vence: fechaAppsheet(v(f, h.col, "R.TECNICA")) },
      ].filter((d) => d.archivo || d.vence),
    });
  }
  return out;
}

export const canonTarga = (s: string) => (s ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

// ---- Cruce de nombres: «CESAR PLUA» con «César Plúa», tolerando una letra de más o de menos ----
const tokens = (s: string) => sinAcentos(s).toUpperCase().replace(/[^A-Z ]+/g, " ").split(/\s+/).filter((t) => t.length > 1);
function casiIgual(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  // distancia de edición ≤ 1
  let i = 0, j = 0, dif = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) { i++; j++; continue; }
    if (++dif > 1) return false;
    if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
  }
  return dif + (a.length - i) + (b.length - j) <= 1;
}
// Puntuación: cuántas palabras del nombre corto están en el largo (todas = coincide).
export function coincideNombre(a: string, b: string): boolean {
  const x = tokens(a), y = tokens(b);
  if (!x.length || !y.length) return false;
  const [corto, largo] = x.length <= y.length ? [x, y] : [y, x];
  return corto.length >= 2 ? corto.every((t) => largo.some((u) => casiIgual(t, u))) : corto.length === 1 && largo.length === 1 && casiIgual(corto[0], largo[0]);
}

// Para cada ficha de GMNL, la única fila de AppSheet que coincide (si hay dos o más, no se elige ninguna).
export function emparejar<T extends { id: number; nombre: string }>(gmnl: T[], filas: FilaPersona[]): Map<number, number | null> {
  const out = new Map<number, number | null>();
  for (const w of gmnl) {
    const c = filas.filter((f) => coincideNombre(w.nombre, f.nombre));
    out.set(w.id, c.length === 1 ? c[0].fila : null);
  }
  return out;
}

// El archivo de AppSheet («Hoja 1_Files_/G008.PATENTE.172021.pdf») dentro de la carpeta elegida: por ruta y, si no, por nombre.
export function buscarArchivo<F extends { ruta: string }>(archivos: F[], ruta: string): F | null {
  if (!ruta) return null;
  const r = ruta.replace(/\\/g, "/").toLowerCase();
  const base = r.split("/").pop() ?? r;
  return archivos.find((a) => a.ruta.toLowerCase().endsWith(r)) ?? archivos.find((a) => (a.ruta.toLowerCase().split("/").pop() ?? "") === base) ?? null;
}
