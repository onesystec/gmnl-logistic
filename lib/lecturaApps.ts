// Lectura de ONE DRIVER Express y One Driver Salute para Asistencia y Pagos (solo información, no cambia nada en esas apps).
// GMNL firma el mismo pase que usa su vista embebida (lib/finanzas.ts), lo cambia por una sesión de SOLO LECTURA
// (POST /api/auth/gmnl en Express, POST /auth/gmnl en Salute) y con ella hace solo GET.
import { clavesExpress, clavesFarmacia, paseConFirmas } from "./finanzas";
import { baseUrl } from "./trasporti";

// Backend de Salute (Railway). Se puede cambiar con FARMACIA_API_URL.
const FARMACIA_API_POR_DEFECTO = "https://gamonal-dryver-farmacia-production.up.railway.app";
const TIEMPO = 15_000;

type Env = Record<string, string | undefined>;
const sesiones = new Map<string, { token: string; hasta: number }>();

async function sesion(clave: string, url: string, pase: string, leer: (j: unknown) => string | undefined): Promise<string> {
  const s = sesiones.get(clave);
  if (s && s.hasta > Date.now()) return s.token;
  const r = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify({ pase }), cache: "no-store", signal: AbortSignal.timeout(TIEMPO) });
  if (!r.ok) throw new Error(`no aceptó el acceso de GMNL (${r.status})`);
  const token = leer(await r.json());
  if (!token) throw new Error("respuesta inesperada al iniciar la sesión de lectura");
  sesiones.set(clave, { token, hasta: Date.now() + 6 * 3600_000 });
  return token;
}

async function leerJson<T>(url: string, token: string): Promise<T> {
  const r = await fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: "application/json" }, cache: "no-store", signal: AbortSignal.timeout(TIEMPO) });
  if (!r.ok) throw new Error(`respondió ${r.status}`);
  return (await r.json()) as T;
}

// ---------- Express ----------
export type ExpressDia = { tipo: string; pendiente?: boolean };
export type ExpressDisponibilidad = { desde: string; hasta: string; hoy: string; dias: string[]; choferes: { id: string; nombre: string; dias: Record<string, ExpressDia[]> }[] };
export type ExpressPago = {
  driverId: string; nombre: string; servicios: number; km: number; horas: number; total: number;
  asistencia: { trabajados: number; noTrabajados: number; justificados: number; descansos: number; pendientes: number } | null;
};
export type DatosExpress = { disponibilidad: ExpressDisponibilidad; pagos: ExpressPago[] };

export async function leerExpress(mes: string, email: string, env: Env = process.env): Promise<DatosExpress> {
  const base = baseUrl(env.TRASPORTI_API_URL);
  const claves = clavesExpress(env);
  if (!base || claves.length === 0) throw new Error("falta la conexión con Express (TRASPORTI_API_URL y su clave)");
  const token = await sesion("express", `${base}/api/auth/gmnl`, paseConFirmas(email, "GMNL", claves), (j) => (j as { data?: { accessToken?: string } })?.data?.accessToken);
  const [anio, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(anio, m, 0)).getUTCDate();
  const [disp, pag] = await Promise.all([
    leerJson<{ data: { disponibilidad: ExpressDisponibilidad } }>(`${base}/api/disponibilidad?desde=${mes}-01&hasta=${mes}-${String(ultimo).padStart(2, "0")}`, token),
    leerJson<{ data: { pagos: { porChofer: ExpressPago[] } } }>(`${base}/api/finanzas/pagos?month=${mes}`, token),
  ]);
  const disponibilidad = disp.data?.disponibilidad;
  if (!disponibilidad?.choferes) throw new Error("respuesta inesperada de Disponibilità");
  return { disponibilidad, pagos: (pag.data?.pagos?.porChofer ?? []).map((p) => ({ driverId: p.driverId, nombre: p.nombre, servicios: p.servicios ?? 0, km: p.km ?? 0, horas: p.horas ?? 0, total: p.total ?? 0, asistencia: p.asistencia ?? null })) };
}

// ---------- Salute ----------
export type SaluteGiro = { codigo: string; nombre: string | null; minutos: number | null; bultos: number | null };
export type SaluteDia = { fecha: string; minutos: number; minutos_carga: number; giros: number; bultos: number; permiso: string | null; detalle: SaluteGiro[] };
export type SaluteChofer = { chofer_id: number; chofer: string; dias: SaluteDia[]; minutos: number; minutos_carga: number; giros: number; bultos: number; neto: number | null; bruto: number | null };
export type DatosSalute = { desde: string; hasta: string; choferes: SaluteChofer[]; tarifaNeto: number | null; tarifaBruto: number | null };

export async function leerSalute(mes: string, email: string, env: Env = process.env): Promise<DatosSalute> {
  const base = baseUrl(env.FARMACIA_API_URL) ?? FARMACIA_API_POR_DEFECTO;
  const claves = clavesFarmacia(env);
  if (claves.length === 0) throw new Error("falta la clave de Salute (FARMACIA_VISTA_KEY)");
  const token = await sesion("salute", `${base}/auth/gmnl`, paseConFirmas(email, "GMNL", claves), (j) => (j as { access_token?: string })?.access_token);
  const [anio, m] = mes.split("-").map(Number);
  const ultimo = new Date(Date.UTC(anio, m, 0)).getUTCDate();
  const h = await leerJson<{ desde: string; hasta: string; choferes: SaluteChofer[]; tarifa_neto?: number | null; tarifa_bruto?: number | null }>(
    `${base}/giros-realizados/horas?desde=${mes}-01&hasta=${mes}-${String(ultimo).padStart(2, "0")}`, token);
  return { desde: h.desde, hasta: h.hasta, choferes: h.choferes ?? [], tarifaNeto: h.tarifa_neto ?? null, tarifaBruto: h.tarifa_bruto ?? null };
}

// Lee las dos a la vez; si una falla, la otra se muestra igual y se explica qué pasó.
export async function leerApps(mes: string, email: string, env: Env = process.env) {
  const [e, s] = await Promise.allSettled([leerExpress(mes, email, env), leerSalute(mes, email, env)]);
  const motivo = (r: PromiseSettledResult<unknown>) => (r.status === "rejected" ? (r.reason instanceof Error ? r.reason.message : "no se pudo leer") : null);
  return {
    express: e.status === "fulfilled" ? e.value : null, errorExpress: motivo(e),
    salute: s.status === "fulfilled" ? s.value : null, errorSalute: motivo(s),
  };
}

// Detalle de un chofer de Express en un mes: el mismo resumen de «Pago a choferes» (desglose y cada servicio).
export type Bucket = { servicios: number; km: number; horas: number; pago: number };
export type ExpressDetalle = {
  chofer: ExpressPago & {
    pagoBase?: number; pagoEspera?: number; pagoReperibilidad?: number; horasDia?: number; horasNoche?: number;
    desglose?: {
      tarifas?: { kmh?: number; horaDiaEur?: number; horaNocheEur?: number; esperaHoraEur?: number; pagoPorKm?: boolean };
      dia: { porKm: Bucket; porRuta: Bucket; porHoras: Bucket }; noche: { porKm: Bucket; porRuta: Bucket; porHoras: Bucket };
      espera: { horas: number; pago: number; pendienteHoras: number; servicios: number };
      reperibilidad: { pago: number; salidas?: number; dia?: number; noche?: number };
      adicionales: { count: number; horas: number; pago: number };
      validaciones: { serviciosSinKm: number; kmARevisar: number; viajesIncluidos: number; horasPorAprobar: number };
    };
  } | null;
  servicios: { id: string; codigo: string; fecha: string; cliente: string | null; destinazione: string | null; modo?: string; km?: number | null; horas?: number; franja?: string; total: number; horasEstado?: string | null; incluidoEnViaje?: boolean; viajeCodigo?: string | null }[];
};

export async function leerExpressChofer(mes: string, driverId: string, email: string, env: Env = process.env): Promise<ExpressDetalle> {
  const base = baseUrl(env.TRASPORTI_API_URL);
  const claves = clavesExpress(env);
  if (!base || claves.length === 0) throw new Error("falta la conexión con Express");
  const token = await sesion("express", `${base}/api/auth/gmnl`, paseConFirmas(email, "GMNL", claves), (j) => (j as { data?: { accessToken?: string } })?.data?.accessToken);
  const r = await leerJson<{ data: { pagos: { porChofer: ExpressDetalle["chofer"][]; servicios: ExpressDetalle["servicios"] | null } } }>(
    `${base}/api/finanzas/pagos?month=${mes}&driverId=${encodeURIComponent(driverId)}`, token);
  return { chofer: r.data?.pagos?.porChofer?.[0] ?? null, servicios: r.data?.pagos?.servicios ?? [] };
}
