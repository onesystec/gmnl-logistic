import { listAssignments, ultimasComunicaciones } from "./assignDb";
import { dbEnabled } from "./db";
import { buildProviders, conTiempo, PROVEEDOR_TIMEOUT_MS } from "./gps";
import { HUB_APPS } from "./hubApps";
import { hoyRoma, sumarDias } from "./km";
import { kmDeTodos } from "./kmDb";
import { baseUrl, loadTrasporti } from "./trasporti";
import { listVehicles } from "./vehiclesDb";
import { listWorkers } from "./workersDb";
import { listAllWorkerDocs } from "./workerDocsDb";
import type { Entrada, GpsFuente } from "./verification";

// Carga las fuentes (GPS, Flota, Trabajadores, Trasporti) para cruzarlas y para ver cómo está cada conexión. Solo lee.

export type Estado = "ok" | "error" | "sin_configurar" | "inactivo";
export type FuenteEstado = {
  id: string; nombre: string; estado: Estado; latenciaMs: number | null; ultimoDato: string | null;
  detalle: string; faltan: string[]; // nombres de variables que faltan (nunca sus valores)
};

export const esDatosDePrueba = (env: Record<string, string | undefined> = process.env) =>
  (env.GPS_PROVIDERS ?? "velocity").split(",").map((s) => s.trim().toLowerCase()).includes("mock");

// Qué proveedores de GPS están activados en GPS_PROVIDERS y qué variables les faltan.
export function proveedoresConfig(env: Record<string, string | undefined> = process.env) {
  const activados = (env.GPS_PROVIDERS ?? "velocity").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const falta = (...vars: string[]) => vars.filter((v) => !env[v]?.trim());
  return [
    { id: "velocity", nombre: "Velocity Fleet", activado: activados.includes("velocity"), faltan: falta("VELOCITY_FLEET_REFRESH_TOKEN") },
    { id: "onetrack", nombre: "OneTrack", activado: activados.includes("onetrack"), faltan: falta("ONETRACK_API_URL", "ONETRACK_API_KEY") },
  ];
}

export type Cargado = {
  entrada: Entrada;
  estados: FuenteEstado[];
  generado: string;
};

const ms = (t0: number) => Date.now() - t0;
const masReciente = (iso: (string | null | undefined)[]) => iso.filter((x): x is string => !!x).sort().pop() ?? null;

let cache: { en: number; valor: Cargado } | null = null;
const CACHE_MS = 45_000; // el Panel y la Verificación comparten la misma lectura

export async function cargar(env: Record<string, string | undefined> = process.env): Promise<Cargado> {
  if (cache && Date.now() - cache.en < CACHE_MS) return cache.valor;
  const ahora = new Date();
  const estados: FuenteEstado[] = [];

  // ---- GPS, proveedor por proveedor ----
  const gps: GpsFuente[] = [];
  const providers = buildProviders(env as NodeJS.ProcessEnv);
  const hechos = await Promise.all(
    providers.map(async (p) => {
      const t0 = Date.now();
      try {
        return { name: p.name, ok: true, ms: ms(t0), pos: await conTiempo(p.listPositions(), PROVEEDOR_TIMEOUT_MS, p.name), error: "" };
      } catch (e) {
        return { name: p.name, ok: false, ms: ms(t0), pos: [], error: e instanceof Error ? e.message : "error" };
      }
    }),
  );
  for (const h of hechos) gps.push({ proveedor: h.name, ok: h.ok, posiciones: h.pos });
  for (const c of proveedoresConfig(env)) {
    const h = hechos.find((x) => x.name === c.id);
    if (h) {
      estados.push({
        id: c.id, nombre: c.nombre, estado: h.ok ? "ok" : "error", latenciaMs: h.ms,
        ultimoDato: masReciente(h.pos.map((p) => p.updatedAt)),
        detalle: h.ok ? `${h.pos.length} vehículos con posición` : `No respondió: ${h.error.slice(0, 120)}`, faltan: [],
      });
    } else if (c.activado && c.faltan.length) {
      estados.push({ id: c.id, nombre: c.nombre, estado: "sin_configurar", latenciaMs: null, ultimoDato: null, detalle: "Está en GPS_PROVIDERS pero falta configurarlo", faltan: c.faltan });
    } else {
      estados.push({ id: c.id, nombre: c.nombre, estado: "inactivo", latenciaMs: null, ultimoDato: null, detalle: `No está activado: añádelo a GPS_PROVIDERS${c.faltan.length ? " y configura sus variables" : ""}`, faltan: c.faltan });
    }
  }

  // ---- Flota y Trabajadores (base de datos del hub) ----
  let flota: Entrada["flota"] = [];
  let trabajadores: Entrada["trabajadores"] = [];
  if (dbEnabled()) {
    try {
      const [vs, asig, ws, wdocs] = await Promise.all([listVehicles(), listAssignments(), listWorkers(), listAllWorkerDocs()]);
      flota = vs.map((v) => ({
        targa: v.targa, activo: v.activo, gpsProvider: v.gpsProvider, docs: v.docs.map((d) => ({ tipo: d.tipo, vence: d.vence })),
        apps: HUB_APPS.filter((a) => asig.get(v.id)?.[a.id]?.ver).map((a) => a.id),
      }));
      trabajadores = ws.map((w) => ({
        id: w.id, nombre: w.nombre, apellidos: w.apellidos, telefono: w.telefono, email: w.email,
        trasportiId: w.trasportiId, activo: w.activo, vehiculoHabitual: w.vehiculoHabitual, docs: wdocs.get(w.id) ?? [],
      }));
    } catch {
      /* sin base de datos legible: se cruza lo que haya */
    }
  }

  // ---- Trasporti (solo lectura) ----
  let trasporti: Entrada["trasporti"] = null;
  const faltaT = ["TRASPORTI_API_URL", "TRASPORTI_INTEGRATION_KEY"].filter((v) => !env[v]?.trim() || (v === "TRASPORTI_API_URL" && !baseUrl(env[v])));
  if (faltaT.length) {
    estados.push({ id: "trasporti", nombre: "ONE DRIVER Express (Trasporti)", estado: "sin_configurar", latenciaMs: null, ultimoDato: null, detalle: "Falta configurar la lectura de Trasporti", faltan: faltaT });
  } else {
    const t0 = Date.now();
    try {
      const d = await loadTrasporti(env, new Date(), 5000); // una fuente lenta no cuelga la página
      trasporti = { choferes: d.choferes, servicios: d.servicios };
      estados.push({
        id: "trasporti", nombre: "ONE DRIVER Express (Trasporti)", estado: "ok", latenciaMs: ms(t0),
        ultimoDato: masReciente(d.servicios.map((s) => s.desde)),
        detalle: `${d.choferes.length} choferes y ${d.servicios.length} servicios leídos`, faltan: [],
      });
    } catch (e) {
      estados.push({ id: "trasporti", nombre: "ONE DRIVER Express (Trasporti)", estado: "error", latenciaMs: ms(t0), ultimoDato: null, detalle: `No respondió: ${(e instanceof Error ? e.message : "error").slice(0, 120)}`, faltan: [] });
    }
  }

  // ---- Farmacia (no se le puede preguntar: se ve cuándo habló con el hub) ----
  // Basta una de las dos claves: la de lectura (pide el GPS al hub) o la de avisos (avisa de cambios).
  const claveLectura = (env.GMNL_API_KEYS_FARMACIA ?? "").split(",").some((k) => k.trim().length >= 24);
  const claveAvisos = (env.HUB_EVENTS_KEY_FARMACIA ?? "").trim().length >= 24;
  let ultimaFarmacia: string | null = null;
  if (dbEnabled()) ultimaFarmacia = (await ultimasComunicaciones().catch(() => new Map<string, string>())).get("farmacia") ?? null;
  const que = [claveLectura ? "pide el GPS al hub" : null, claveAvisos ? "avisa de cambios" : null].filter(Boolean).join(" y ");
  estados.push(
    !claveLectura && !claveAvisos
      ? { id: "farmacia", nombre: "One Driver Salute (Farmacia)", estado: "sin_configurar", latenciaMs: null, ultimoDato: null, detalle: "Falta su clave para hablar con el hub", faltan: ["HUB_EVENTS_KEY_FARMACIA", "GMNL_API_KEYS_FARMACIA"] }
      : ultimaFarmacia
        ? { id: "farmacia", nombre: "One Driver Salute (Farmacia)", estado: "ok", latenciaMs: null, ultimoDato: ultimaFarmacia, detalle: `Ya habló con el hub (${que})`, faltan: [] }
        : { id: "farmacia", nombre: "One Driver Salute (Farmacia)", estado: "inactivo", latenciaMs: null, ultimoDato: null, detalle: `Configurada (${que}); todavía no ha hablado con el hub`, faltan: [] },
  );

  let km: Entrada["km"];
  if (dbEnabled()) {
    try { const hoy = hoyRoma(); km = await kmDeTodos(sumarDias(hoy, -13), hoy); } catch { /* sin km: no se cruza */ }
  }
  const valor: Cargado = { entrada: { ahora, gps, flota, trasporti, trabajadores, km }, estados, generado: ahora.toISOString() };
  cache = { en: Date.now(), valor };
  return valor;
}
