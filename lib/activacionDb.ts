import { audit } from "./auditDb";
import { ensureSchema, sql } from "./db";
import { APPS_OPERATIVAS, APP_OP_NOMBRE, appDeAccion, DESTINO_TEXTO, planificar, planificarDestino, resumenPlan, resumenPlanD, textoApps, type Destino, type PlanD, type AccionActivacion, type AppOp, type ItemActivacion, type Plan } from "./activacion";

export type Entidad = "vehiculos" | "trabajadores";
const esOp = (s: string): s is AppOp => (APPS_OPERATIVAS as readonly string[]).includes(s);

// Estado actual (dónde está activo cada uno) de los ids pedidos.
export async function cargarItems(entidad: Entidad, ids: number[]): Promise<ItemActivacion[]> {
  await ensureSchema();
  const db = sql();
  if (entidad === "vehiculos") {
    const v = (await db`SELECT id, targa FROM vehicles WHERE id = ANY(${ids}::int[])`) as { id: number; targa: string }[];
    const a = (await db`SELECT vehicle_id AS id, app FROM vehiculo_apps WHERE ver AND vehicle_id = ANY(${ids}::int[])`) as { id: number; app: string }[];
    return v.map((r) => ({ id: r.id, nombre: r.targa, apps: a.filter((x) => x.id === r.id && esOp(x.app)).map((x) => x.app as AppOp) }));
  }
  const w = (await db`SELECT id, nombre, apellidos FROM workers WHERE id = ANY(${ids}::int[])`) as { id: number; nombre: string; apellidos: string | null }[];
  const a = (await db`SELECT worker_id AS id, app FROM trabajador_apps WHERE worker_id = ANY(${ids}::int[])`) as { id: number; app: string }[];
  return w.map((r) => ({ id: r.id, nombre: [r.nombre, r.apellidos].filter(Boolean).join(" "), apps: a.filter((x) => x.id === r.id && esOp(x.app)).map((x) => x.app as AppOp) }));
}

export async function previsualizar(entidad: Entidad, ids: number[], accion: AccionActivacion, permitirAmbas: boolean): Promise<Plan> {
  return planificar(await cargarItems(entidad, ids), accion, permitirAmbas);
}

type Tx = (strings: TemplateStringsArray, ...values: unknown[]) => unknown;

// Aplica el plan (todo junto o nada) y deja un evento por cada cambio, un resumen y, si los hubo, una alerta de conflictos.
// El plan se vuelve a calcular con los datos de ahora: si alguien cambió algo entre la vista previa y la confirmación, manda lo de ahora.
export async function aplicar(entidad: Entidad, ids: number[], accion: AccionActivacion, permitirAmbas: boolean, actor: string): Promise<Plan> {
  const plan = await previsualizar(entidad, ids, accion, permitirAmbas);
  const app = appDeAccion(accion);
  const ops: ((tx: Tx) => unknown)[] = [];
  for (const c of plan.cambios) {
    if (entidad === "vehiculos") {
      if (app) ops.push((tx) => tx`INSERT INTO vehiculo_apps (vehicle_id, app, ver, editar) VALUES (${c.id}, ${app}, true, false) ON CONFLICT (vehicle_id, app) DO UPDATE SET ver = true`);
      else ops.push((tx) => tx`DELETE FROM vehiculo_apps WHERE vehicle_id = ${c.id} AND app = ANY(${[...APPS_OPERATIVAS]}::text[])`);
    } else if (app) ops.push((tx) => tx`INSERT INTO trabajador_apps (worker_id, app, nivel) VALUES (${c.id}, ${app}, 'ver') ON CONFLICT (worker_id, app) DO NOTHING`);
    else ops.push((tx) => tx`DELETE FROM trabajador_apps WHERE worker_id = ${c.id} AND app = ANY(${[...APPS_OPERATIVAS]}::text[])`);
  }
  if (ops.length) {
    const db = sql() as unknown as { transaction: (fn: (tx: Tx) => unknown[]) => Promise<unknown> };
    await db.transaction((tx) => ops.map((op) => op(tx)));
  }
  const ent = entidad === "vehiculos" ? "asignacion_vehiculo" : "asignacion_trabajador";
  for (const c of plan.cambios) {
    await audit({
      usuario: actor, entidad: ent, entidadId: c.nombre, accion: "editar",
      antes: { apps: textoApps(c.antes) }, despues: { apps: textoApps(c.despues) },
      detalles: { origen: "activacion_masiva", ...(c.excepcion ? { excepcion: "activo en las dos apps por decisión del administrador" } : {}) },
    });
  }
  if (plan.total > 0) {
    await audit({
      usuario: actor, entidad: "activacion_masiva", entidadId: entidad, accion: "editar",
      despues: { accion, cambiados: plan.cambios.length, sin_cambio: plan.sinCambio.length, conflictos: plan.conflictos.length },
      detalles: { resumen: resumenPlan(plan, accion), permitirAmbas },
    });
  }
  if (plan.conflictos.length) {
    await audit({
      usuario: actor, entidad: "alerta_conflicto", entidadId: entidad, accion: "crear",
      despues: { destino: app ? APP_OP_NOMBRE[app] : null, no_aplicados: plan.conflictos.length },
      detalles: { motivo: "Ya activos en la otra app: no se pisaron", elementos: plan.conflictos.slice(0, 50).map((c) => `${c.nombre} (${APP_OP_NOMBRE[c.enApp]})`) },
    });
  }
  return plan;
}

// Para pintar las listas: id -> apps operativas donde está activo.
export async function appsDeTrabajadores(): Promise<Map<number, AppOp[]>> {
  await ensureSchema();
  const rows = (await sql()`SELECT worker_id, app FROM trabajador_apps`) as { worker_id: number; app: string }[];
  const out = new Map<number, AppOp[]>();
  for (const r of rows) if (esOp(r.app)) out.set(r.worker_id, [...(out.get(r.worker_id) ?? []), r.app]);
  return out;
}

// ---- Fase 2: destino explícito (solo una app, las dos o ninguna). Sin alertas de conflicto: lo elige el administrador. ----
export async function previsualizarDestino(entidad: Entidad, ids: number[], destino: Destino): Promise<PlanD> {
  return planificarDestino(await cargarItems(entidad, ids), destino);
}

export async function aplicarDestino(entidad: Entidad, ids: number[], destino: Destino, actor: string): Promise<PlanD> {
  const plan = await previsualizarDestino(entidad, ids, destino);
  const meta = (destino === "solo_trasporti" ? ["trasporti"] : destino === "solo_farmacia" ? ["farmacia"] : destino === "ambas" ? ["trasporti", "farmacia"] : []) as AppOp[];
  const ops: ((tx: Tx) => unknown)[] = [];
  for (const c of plan.cambios) {
    for (const app of c.quita) {
      if (entidad === "vehiculos") ops.push((tx) => tx`DELETE FROM vehiculo_apps WHERE vehicle_id = ${c.id} AND app = ${app}`);
      else ops.push((tx) => tx`DELETE FROM trabajador_apps WHERE worker_id = ${c.id} AND app = ${app}`);
    }
    for (const app of meta) {
      if (c.antes.includes(app)) continue;
      if (entidad === "vehiculos") ops.push((tx) => tx`INSERT INTO vehiculo_apps (vehicle_id, app, ver, editar) VALUES (${c.id}, ${app}, true, false) ON CONFLICT (vehicle_id, app) DO UPDATE SET ver = true`);
      else ops.push((tx) => tx`INSERT INTO trabajador_apps (worker_id, app, nivel) VALUES (${c.id}, ${app}, 'ver') ON CONFLICT (worker_id, app) DO NOTHING`);
    }
  }
  if (ops.length) {
    const db = sql() as unknown as { transaction: (fn: (tx: Tx) => unknown[]) => Promise<unknown> };
    await db.transaction((tx) => ops.map((op) => op(tx)));
  }
  const ent = entidad === "vehiculos" ? "asignacion_vehiculo" : "asignacion_trabajador";
  for (const c of plan.cambios) {
    await audit({
      usuario: actor, entidad: ent, entidadId: c.nombre, accion: "editar",
      antes: { apps: textoApps(c.antes) }, despues: { apps: textoApps(c.despues) },
      detalles: { origen: "activacion_masiva", destino: DESTINO_TEXTO[destino], ...(c.mueve ? { movido: "pasó de una app a otra por decisión del admin" } : {}) },
    });
  }
  if (plan.total > 0) {
    await audit({
      usuario: actor, entidad: "activacion_masiva", entidadId: entidad, accion: "editar",
      despues: { destino: DESTINO_TEXTO[destino], cambiados: plan.cambios.length, sin_cambio: plan.sinCambio.length, movidos: plan.mueven },
      detalles: { resumen: resumenPlanD(plan, destino) },
    });
  }
  return plan;
}
