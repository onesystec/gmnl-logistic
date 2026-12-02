// Activación masiva de vehículos y trabajadores para las dos apps operativas (Trasporti y Farmacia).
// Regla anti-cruce: algo activo en una app NO pasa a estar activo también en la otra, salvo decisión explícita del administrador.
export const APPS_OPERATIVAS = ["trasporti", "farmacia"] as const;
export type AppOp = (typeof APPS_OPERATIVAS)[number];
export const APP_OP_NOMBRE: Record<AppOp, string> = { trasporti: "Trasporti", farmacia: "Farmacia" };
export const MAX_ACTIVACION = 500;

export const ACCIONES = ["activar_trasporti", "activar_farmacia", "desactivar"] as const;
export type AccionActivacion = (typeof ACCIONES)[number];
export const isAccion = (s: string): s is AccionActivacion => (ACCIONES as readonly string[]).includes(s);
export const appDeAccion = (a: AccionActivacion): AppOp | null => (a === "activar_trasporti" ? "trasporti" : a === "activar_farmacia" ? "farmacia" : null);

export type ItemActivacion = { id: number; nombre: string; apps: AppOp[] }; // apps = dónde está activo ahora

export type Cambio = { id: number; nombre: string; antes: AppOp[]; despues: AppOp[]; excepcion: boolean };
export type Omitido = { id: number; nombre: string; motivo: string };
export type Plan = { total: number; cambios: Cambio[]; sinCambio: Omitido[]; conflictos: (Omitido & { enApp: AppOp })[] };

const lista = (a: AppOp[]) => a.map((x) => APP_OP_NOMBRE[x]).join(" y ") || "ninguna";

// Calcula qué pasaría, sin tocar nada. `permitirAmbas`: el administrador acepta explícitamente que quede activo en las dos apps.
export function planificar(items: ItemActivacion[], accion: AccionActivacion, permitirAmbas: boolean): Plan {
  const app = appDeAccion(accion);
  const plan: Plan = { total: items.length, cambios: [], sinCambio: [], conflictos: [] };
  for (const it of items) {
    if (!app) {
      if (it.apps.length === 0) plan.sinCambio.push({ id: it.id, nombre: it.nombre, motivo: "No estaba activo en ninguna app" });
      else plan.cambios.push({ id: it.id, nombre: it.nombre, antes: it.apps, despues: [], excepcion: false });
      continue;
    }
    if (it.apps.includes(app)) { plan.sinCambio.push({ id: it.id, nombre: it.nombre, motivo: `Ya estaba activo en ${APP_OP_NOMBRE[app]}` }); continue; }
    const otra = it.apps.find((a) => a !== app);
    if (otra && !permitirAmbas) {
      plan.conflictos.push({ id: it.id, nombre: it.nombre, enApp: otra, motivo: `Ya está activo en ${APP_OP_NOMBRE[otra]}` });
      continue;
    }
    plan.cambios.push({ id: it.id, nombre: it.nombre, antes: it.apps, despues: [...it.apps, app], excepcion: Boolean(otra) });
  }
  return plan;
}

export function resumenPlan(plan: Plan, accion: AccionActivacion): string {
  const app = appDeAccion(accion);
  const que = app ? `se activan para ${APP_OP_NOMBRE[app]}` : "se desactivan";
  const partes = [`De ${plan.total}: ${plan.cambios.length} ${que}`];
  if (plan.conflictos.length) partes.push(`${plan.conflictos.length} no se tocan porque ya están en la otra app`);
  if (plan.sinCambio.length) partes.push(`${plan.sinCambio.length} ya estaban así`);
  return partes.join(", ") + ".";
}

export const textoApps = lista;

// Identificadores únicos: matrícula y documento/correo comparados sin mayúsculas, espacios ni signos.
export const claveUnica = (s: string | null | undefined) => String(s ?? "").toUpperCase().replace(/[^A-Z0-9@.]/g, "");

// ---- Fase 2: destinos explícitos. «En las dos apps» es una opción normal (sin alerta ni excepción). ----
export const DESTINOS = ["solo_trasporti", "solo_farmacia", "ambas", "quitar"] as const;
export type Destino = (typeof DESTINOS)[number];
export const isDestino = (s: string): s is Destino => (DESTINOS as readonly string[]).includes(s);
export const DESTINO_TEXTO: Record<Destino, string> = { solo_trasporti: "Solo Trasporti", solo_farmacia: "Solo Farmacia", ambas: "En las dos apps", quitar: "Quitar de las apps" };
export const appsDeDestino = (d: Destino): AppOp[] => (d === "solo_trasporti" ? ["trasporti"] : d === "solo_farmacia" ? ["farmacia"] : d === "ambas" ? ["trasporti", "farmacia"] : []);

export type CambioD = { id: number; nombre: string; antes: AppOp[]; despues: AppOp[]; quita: AppOp[]; mueve: boolean };
export type PlanD = { total: number; cambios: CambioD[]; sinCambio: Omitido[]; mueven: number };

// Qué pasaría al dejar cada elemento exactamente en las apps del destino. «mueve» = estaba en una app y pasa por completo a la otra (se quita de la que tenía).
export function planificarDestino(items: ItemActivacion[], destino: Destino): PlanD {
  const meta = new Set(appsDeDestino(destino));
  const plan: PlanD = { total: items.length, cambios: [], sinCambio: [], mueven: 0 };
  for (const it of items) {
    const antes = new Set(it.apps);
    const igual = antes.size === meta.size && [...meta].every((a) => antes.has(a));
    if (igual) { plan.sinCambio.push({ id: it.id, nombre: it.nombre, motivo: destino === "quitar" ? "No estaba en ninguna app" : `Ya estaba en ${textoApps([...meta])}` }); continue; }
    const quita = it.apps.filter((a) => !meta.has(a));
    const mueve = destino !== "quitar" && it.apps.length > 0 && !it.apps.some((a) => meta.has(a)); // pasa por completo de una app a otra
    if (mueve) plan.mueven++;
    plan.cambios.push({ id: it.id, nombre: it.nombre, antes: it.apps, despues: [...meta], quita, mueve });
  }
  return plan;
}

export function resumenPlanD(plan: PlanD, destino: Destino): string {
  const partes = [`De ${plan.total}: ${plan.cambios.length} quedan ${destino === "quitar" ? "sin apps" : `en ${textoApps(appsDeDestino(destino))}`}`];
  if (plan.mueven) partes.push(`${plan.mueven} pasan de una app a otra (se quitan de la que tenían)`);
  if (plan.sinCambio.length) partes.push(`${plan.sinCambio.length} ya estaban así`);
  return partes.join(", ") + ".";
}
