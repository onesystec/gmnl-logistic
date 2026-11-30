import { audit } from "./auditDb";
import { dbEnabled } from "./db";
import { diasConDatos, guardarKm } from "./kmDb";
import { diasRango, hoyRoma, kmPrueba, lotes, MAX_DIAS_RANGO, sumarDias } from "./km";
import { onetrackConfigurado, pedirKmDia } from "./kmOnetrack";
import { listVehicles } from "./vehiclesDb";

export type ResultadoSync = { modo: "onetrack" | "prueba" | "sin_config"; dias: number; filas: number; errores: string[] };

const PARALELO = 4; // días pedidos a la vez: así 31 días caben en el límite de la función

// Trae los km de un rango de días y los guarda (idempotente). Con OneTrack real usa su API; en modo prueba (mock) crea km de PRUEBA
// marcados como tales; sin ninguna de las dos cosas no hace nada.
export async function sincronizarKm(desde: string, hasta: string, env: Record<string, string | undefined> = process.env): Promise<ResultadoSync> {
  const hoy = hoyRoma();
  const dias = diasRango(desde, hasta < hoy ? hasta : hoy).slice(-MAX_DIAS_RANGO);
  const cfg = onetrackConfigurado(env);
  const r: ResultadoSync = { modo: cfg ? "onetrack" : "sin_config", dias: 0, filas: 0, errores: [] };
  if (cfg) {
    for (const lote of lotes(dias, PARALELO)) {
      const res = await Promise.allSettled(lote.map((d) => pedirKmDia(cfg, d)));
      for (const [i, x] of res.entries()) {
        if (x.status === "rejected") { r.errores.push(`${lote[i]}: ${String(x.reason?.message ?? x.reason).slice(0, 100)}`); continue; }
        r.filas += await guardarKm(lote[i], x.value, "onetrack", false);
        r.dias++;
      }
    }
    return r;
  }
  const mock = (env.GPS_PROVIDERS ?? "velocity").split(",").map((s) => s.trim().toLowerCase()).includes("mock");
  if (!mock || !dbEnabled()) return r;
  r.modo = "prueba";
  const placas = (await listVehicles()).filter((v) => v.activo).map((v) => v.targa);
  for (const d of dias) {
    r.filas += await guardarKm(d, placas.map((t) => ({ targa: t, km: kmPrueba(t, d) })), "mock", true);
    r.dias++;
  }
  return r;
}

// Tarea diaria: vuelve a pedir ayer y rellena los huecos de la última semana.
export async function sincronizarDiario(env: Record<string, string | undefined> = process.env): Promise<ResultadoSync> {
  const ayer = sumarDias(hoyRoma(), -1);
  const desde = sumarDias(ayer, -6);
  const con = await diasConDatos(desde, ayer);
  const faltan = diasRango(desde, ayer).filter((d) => !con.has(d) || d === ayer);
  if (faltan.length === 0) return { modo: "sin_config", dias: 0, filas: 0, errores: [] };
  const r = await sincronizarKm(faltan[0], ayer, env);
  await audit({ usuario: "sistema", entidad: "km", entidadId: "sync", accion: "editar", detalles: { origen: "cron", modo: r.modo, dias: r.dias, filas: r.filas, errores: r.errores.length } }).catch(() => {});
  return r;
}
