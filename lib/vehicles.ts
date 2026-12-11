// Ficha de vehículos de la flota (como la pantalla Vehículos de One Driver Salute): datos, documentos con vencimiento y aviso.
export type DocTipo = "seguro" | "revision" | "bollo" | "libretto" | "otro";
export const DOC_TIPOS: { tipo: DocTipo; nombre: string }[] = [
  { tipo: "seguro", nombre: "Seguro (RCA)" },
  { tipo: "revision", nombre: "Revisión" },
  { tipo: "bollo", nombre: "Bollo" },
  { tipo: "libretto", nombre: "Libretto (carta de circulación)" },
  { tipo: "otro", nombre: "Otro documento" },
];
export const docNombre = (t: DocTipo) => DOC_TIPOS.find((d) => d.tipo === t)?.nombre ?? t;
export const isDocTipo = (s: string): s is DocTipo => DOC_TIPOS.some((d) => d.tipo === s);

export type DocEstado = "vencido" | "por_vencer" | "al_dia" | "sin_fecha";
export const DIAS_AVISO = 30; // igual que One Driver Salute: avisa 30 días antes

const DAY_MS = 24 * 60 * 60 * 1000;

// Días hasta el vencimiento (negativo si ya venció). `vence` es "AAAA-MM-DD"; se compara por día, sin horas.
export function diasHasta(vence: string, now = new Date()): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(vence);
  if (!m) return null;
  const target = Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  return Math.round((target - today) / DAY_MS);
}

export function docEstado(vence: string | null, now = new Date()): { estado: DocEstado; dias: number | null } {
  if (!vence) return { estado: "sin_fecha", dias: null };
  const dias = diasHasta(vence, now);
  if (dias === null) return { estado: "sin_fecha", dias: null };
  if (dias < 0) return { estado: "vencido", dias };
  if (dias <= DIAS_AVISO) return { estado: "por_vencer", dias };
  return { estado: "al_dia", dias };
}

export const DOC_ICONOS: Record<DocTipo, string> = { seguro: "🛡", revision: "🔧", bollo: "🧾", libretto: "📄", otro: "📎" };
export type VehicleDoc = { tipo: DocTipo; vence: string | null; numero: string | null; inicio?: string | null; nombreOriginal?: string | null; tieneArchivo?: boolean; esPdf?: boolean; tieneMiniatura?: boolean };
export type Aviso = { tipo: DocTipo; estado: DocEstado; dias: number | null } | null;

const ORDEN: Record<DocEstado, number> = { vencido: 0, por_vencer: 1, al_dia: 2, sin_fecha: 3 };

// El documento más urgente (vencido o por vencer). Si todo está al día o sin fecha, no hay aviso.
export function avisoMasUrgente(docs: VehicleDoc[], now = new Date()): Aviso {
  const lista = docs
    .map((d) => ({ tipo: d.tipo, ...docEstado(d.vence, now) }))
    .filter((d) => d.estado === "vencido" || d.estado === "por_vencer")
    .sort((a, b) => ORDEN[a.estado] - ORDEN[b.estado] || (a.dias ?? 0) - (b.dias ?? 0));
  return lista[0] ?? null;
}

export function avisoTexto(a: Aviso): string | null {
  if (!a) return null;
  const nombre = docNombre(a.tipo);
  if (a.estado === "vencido") return `${nombre} vencido hace ${Math.abs(a.dias ?? 0)} día(s)`;
  if (a.dias === 0) return `${nombre} vence hoy`;
  return `${nombre} vence en ${a.dias} día(s)`;
}

export const normalizeTargaInput = (t: string) => t.replace(/\s+/g, "").toUpperCase();

// "AAAA-MM-DD" válido o null. Devuelve undefined si el texto no es una fecha.
export function parseFecha(raw: string): string | null | undefined {
  const s = raw.trim();
  if (!s) return null;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return undefined;
  const d = new Date(`${s}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s ? undefined : s;
}

export function parseEntero(raw: string, max = 10_000_000): number | null | undefined {
  const s = raw.trim();
  if (!s) return null;
  if (!/^\d+$/.test(s)) return undefined;
  const n = Number(s);
  return n <= max ? n : undefined;
}

// Estado de movimiento a partir del GPS.
export type Movimiento = "en_marcha" | "parado" | "sin_senal" | "sin_gps";
export function movimiento(p: { speed: number | null; stale: boolean } | undefined): Movimiento {
  if (!p) return "sin_gps";
  if (p.stale) return "sin_senal";
  return (p.speed ?? 0) > 0 ? "en_marcha" : "parado";
}
export const MOVIMIENTO_TEXTO: Record<Movimiento, string> = {
  en_marcha: "En marcha",
  parado: "Parado",
  sin_senal: "Sin señal",
  sin_gps: "Sin GPS",
};

export type ChipDoc = { tipo: DocTipo; icono: string; clase: "veh-ok" | "veh-mal" | "veh-aviso"; texto: string; titulo: string };
const NOMBRE_CORTO: Record<DocTipo, string> = { seguro: "Seguro", revision: "Revisión", bollo: "Bollo", libretto: "Libretto", otro: "Otro" };

// Un chip por documento para las tarjetas de Flota. Verde: subido y vigente. Rojo: falta. Ámbar: vencido o vence en 30 días.
// El texto lleva siempre una palabra y un símbolo, para que no dependa solo del color. «Otro» solo sale si existe.
export function chipsDocumentos(docs: { tipo: DocTipo; vence: string | null; tieneArchivo?: boolean }[], now = new Date()): ChipDoc[] {
  const por = new Map(docs.map((d) => [d.tipo, d]));
  const tipos: DocTipo[] = ["seguro", "revision", "bollo", "libretto", ...(por.has("otro") ? (["otro"] as DocTipo[]) : [])];
  return tipos.map((tipo) => {
    const n = NOMBRE_CORTO[tipo];
    const d = por.get(tipo);
    if (!d) return { tipo, icono: "✕", clase: "veh-mal", texto: `${n}: falta`, titulo: `${n}: no está subido` };
    if (tipo === "libretto" && !d.vence) return { tipo, icono: "✓", clase: "veh-ok", texto: `${n} ✓`, titulo: `${n}: subido (sin vencimiento)` };
    const e = docEstado(d.vence, now);
    if (e.estado === "vencido") return { tipo, icono: "!", clase: "veh-aviso", texto: `${n}: vencido`, titulo: `${n}: vencido hace ${Math.abs(e.dias ?? 0)} día(s)` };
    if (e.estado === "por_vencer") return { tipo, icono: "!", clase: "veh-aviso", texto: `${n}: ${e.dias === 0 ? "vence hoy" : `${e.dias} d`}`, titulo: `${n}: vence en ${e.dias} día(s)` };
    if (e.estado === "sin_fecha") return { tipo, icono: "?", clase: "veh-aviso", texto: `${n}: sin fecha`, titulo: `${n}: subido pero sin fecha de vencimiento` };
    return { tipo, icono: "✓", clase: "veh-ok", texto: `${n} ✓`, titulo: `${n}: vigente hasta ${d.vence}` };
  });
}

// Combustible y categoría de consumo: se eligen aquí (GMNL) y las apps los leen sin poder cambiarlos. Express estima con ellos
// los litros y el costo de combustible de cada servicio, así que son valores fijos y no texto libre.
export const COMBUSTIBLES = [
  { valor: "diesel", texto: "Diésel" },
  { valor: "benzina", texto: "Benzina" },
] as const;
export const CATEGORIAS_CONSUMO = [
  { valor: "auto_furgoncino", texto: "Auto - Furgoncino", consumo: "6,5–7 L/100 km" },
  { valor: "h1_l1", texto: "H1 - L1", consumo: "8–8,5 L/100 km" },
  { valor: "h2_l2", texto: "H2 - L2", consumo: "9–10,5 L/100 km" },
  { valor: "casonato", texto: "Casonato", consumo: "11–14 L/100 km" },
] as const;
export type CategoriaConsumo = (typeof CATEGORIAS_CONSUMO)[number]["valor"];
export const isCategoriaConsumo = (s: string): s is CategoriaConsumo => CATEGORIAS_CONSUMO.some((c) => c.valor === s);
export const categoriaConsumoTexto = (v: string | null | undefined) => CATEGORIAS_CONSUMO.find((c) => c.valor === v)?.texto ?? null;

// "Gasolio", "DIESEL", "Diésel" → "diesel"; "BENZINA", "Gasolina" → "benzina". Lo que no es claramente uno de los dos
// (metano, eléctrico, benzina/GPL…) se guarda tal cual: no se pierde el dato, pero las apps no lo usan para estimar.
export function combustibleCanon(v: string | null | undefined): string | null {
  const s = String(v ?? "").trim();
  if (!s) return null;
  const n = s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (/(gpl|metano|elettric|electric|ibrid|hibrid|hybrid|gas naturale|lpg|cng)/.test(n)) return s;
  const diesel = /(diesel|gasolio|gasoil)/.test(n);
  const benzina = /(benzin|gasolin|nafta|petrol)/.test(n);
  if (diesel && !benzina) return "diesel";
  if (benzina && !diesel) return "benzina";
  return s;
}
export const combustibleTexto = (v: string | null | undefined) => COMBUSTIBLES.find((c) => c.valor === v)?.texto ?? (v || null);
