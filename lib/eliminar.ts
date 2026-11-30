import { APP_OP_NOMBRE, type AppOp } from "./activacion";

// Reglas puras de las eliminaciones: la confirmación escrita y el bloqueo si algo sigue activo en otras apps.
export const comparable = (s: string | null | undefined) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");

// Lo escrito debe coincidir con alguno de los textos esperados (placa, código, nombre…), sin mayúsculas, acentos ni signos.
export function coincideConfirmacion(escrito: string | null | undefined, esperados: (string | null | undefined)[]): boolean {
  const e = comparable(escrito);
  return e.length >= 3 && esperados.some((x) => comparable(x) === e);
}

// Si está activo en Trasporti o Farmacia no se borra de golpe: se desactiva antes para no dejar datos huérfanos en esas apps.
export function bloqueoPorApps(apps: AppOp[], que: "vehículo" | "trabajador"): string | null {
  if (apps.length === 0) return null;
  const lista = apps.map((a) => APP_OP_NOMBRE[a]).join(" y ");
  return `Este ${que} sigue activo en ${lista}. Desactívalo primero (o usa «Archivar», que lo desactiva y deja el aviso de baja) para no dejar datos huérfanos en esas apps.`;
}

export const ACCIONES_ELIMINAR = ["foto", "archivo_doc", "documento", "vehiculo_archivar", "vehiculo_eliminar", "trabajador_archivar", "trabajador_eliminar", "trabajador_foto", "trabajador_archivo_doc", "trabajador_documento"] as const;
export type AccionEliminar = (typeof ACCIONES_ELIMINAR)[number];
export const isAccionEliminar = (s: string): s is AccionEliminar => (ACCIONES_ELIMINAR as readonly string[]).includes(s);
