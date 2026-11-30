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
