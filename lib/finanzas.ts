// Conector de SOLO LECTURA con Gamonal Finanzas: los módulos de GAMONAL TRASPORTI SRL
// (resumen, gastos del mes, clientes, proveedores y socios). Nunca Planilla ni Recursos Humanos.
// URL y clave en Vercel: FINANZAS_API_URL (p. ej. https://gamonal-finanzas.vercel.app) y FINANZAS_API_KEY
// (la misma que GMNL_LECTURA_KEY en Finanzas). Solo los administradores ven esta pantalla.
import { baseUrl } from "./trasporti";

export { FINANZAS_VARS } from "./modules";

export type Movimiento = { id: string | number; f: string; a: number; cat: string; cp: string; d: string };
export type FacturaCliente = {
  num: string; f: string; cliente: string; mes: string; tot: number; cobrado: number; pend: number;
  estado: string; vence: string | null; dias_venc: number | null; nc: boolean;
};
export type MesCliente = { cliente: string; mes: string; facturado: number; cobrado: number; dif: number; vence: string | null; vencido: boolean };
export type FacturaProveedor = { prov: string; f: string; num: string; tipo: string; tot: number; pagado: number; pend: number; estado: string };
export type FinanzasData = {
  empresa: string;
  meta: { cuenta: string; desde: string; hasta: string; saldo_final: number; extracto_recibido: string | null; facturas_hasta: string | null; facturas_actualizado: string | null };
  movimientos: Movimiento[];
  facturas: FacturaCliente[];
  meses_clientes: MesCliente[];
  proveedores: FacturaProveedor[];
  generatedAt: string;
};

export const finanzasUrl = (base: string) => `${base}/api/onedriver?mod=gmnl`;

// Movimientos de socios (préstamos, aportes y abonos): van en su propia sección y no cuentan como gasto del mes.
export const esSocio = (cat: string) => /socio/i.test(cat);
export const esCobro = (cat: string) => /^Cobro/.test(cat);

const r2 = (n: number) => Math.round(n * 100) / 100;

export function mesesDisponibles(movs: Movimiento[]): string[] {
  return [...new Set(movs.map((m) => m.f.slice(0, 7)))].sort();
}

// Mes a mostrar: el pedido si existe; si no, el último con datos.
export function elegirMes(pedido: string | undefined, meses: string[]): string | null {
  if (pedido && meses.includes(pedido)) return pedido;
  return meses.length ? meses[meses.length - 1] : null;
}

export type ResumenMes = {
  mes: string; entradas: number; cobros: number; salidas: number; neto: number;
  porCategoria: { cat: string; total: number; n: number }[]; // gastos (en positivo), de mayor a menor
};

// Resumen del mes: entradas, gastos por categoría y neto. Los movimientos de socios se cuentan aparte.
export function resumenMes(movs: Movimiento[], mes: string): ResumenMes {
  const delMes = movs.filter((m) => m.f.startsWith(mes) && !esSocio(m.cat));
  const entradas = delMes.filter((m) => m.a > 0).reduce((s, m) => s + m.a, 0);
  const cobros = delMes.filter((m) => m.a > 0 && esCobro(m.cat)).reduce((s, m) => s + m.a, 0);
  const gastos = delMes.filter((m) => m.a < 0);
  const cats = new Map<string, { total: number; n: number }>();
  for (const m of gastos) {
    const c = cats.get(m.cat) ?? { total: 0, n: 0 };
    c.total += -m.a; c.n += 1; cats.set(m.cat, c);
  }
  const salidas = gastos.reduce((s, m) => s - m.a, 0);
  return {
    mes, entradas: r2(entradas), cobros: r2(cobros), salidas: r2(salidas), neto: r2(entradas - salidas),
    porCategoria: [...cats].map(([cat, v]) => ({ cat, total: r2(v.total), n: v.n })).sort((a, b) => b.total - a.total),
  };
}

export const facturasPorCobrar = (fs: FacturaCliente[]) =>
  fs.filter((f) => !f.nc && f.pend > 0.005).sort((a, b) => (a.vence ?? "9999").localeCompare(b.vence ?? "9999"));

export const proveedoresPorPagar = (ps: FacturaProveedor[]) =>
  ps.filter((p) => p.pend > 0.005).sort((a, b) => b.pend - a.pend);

export const movimientosSocios = (movs: Movimiento[]) => movs.filter((m) => esSocio(m.cat)).sort((a, b) => b.f.localeCompare(a.f));

// Total pendiente por cliente (o proveedor), de mayor a menor.
export function totalPor<T>(items: T[], clave: (x: T) => string, valor: (x: T) => number): { nombre: string; total: number; n: number }[] {
  const m = new Map<string, { total: number; n: number }>();
  for (const x of items) {
    const k = clave(x); const v = m.get(k) ?? { total: 0, n: 0 };
    v.total += valor(x); v.n += 1; m.set(k, v);
  }
  return [...m].map(([nombre, v]) => ({ nombre, total: r2(v.total), n: v.n })).sort((a, b) => b.total - a.total);
}

export async function loadFinanzas(env: Record<string, string | undefined> = process.env, timeoutMs = 15_000): Promise<FinanzasData> {
  const base = baseUrl(env.FINANZAS_API_URL);
  const key = env.FINANZAS_API_KEY?.trim();
  if (!base || !key) throw new Error("Falta FINANZAS_API_URL o FINANZAS_API_KEY");
  const res = await fetch(finanzasUrl(base), {
    headers: { "X-Integration-Key": key, Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (res.status === 401) throw new Error("Finanzas rechazó la clave (FINANZAS_API_KEY no coincide con GMNL_LECTURA_KEY)");
  if (res.status === 409) throw new Error("Finanzas todavía no tiene activada la lectura (falta GMNL_LECTURA_KEY en Vercel)");
  if (!res.ok) throw new Error(`Finanzas respondió ${res.status}`);
  const j = (await res.json()) as FinanzasData;
  if (!j || !Array.isArray(j.movimientos) || !j.meta) throw new Error("Respuesta inesperada de Finanzas");
  return j;
}
