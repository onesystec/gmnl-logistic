// Registro de módulos del hub. Cada módulo se alimenta de la app real correspondiente, solo en lectura.
// Si esa conexión no está configurada, la página dice claramente qué falta: nunca se inventan datos.
export type ModuleId = "flota" | "envios" | "almacen" | "facturacion" | "farmacia" | "express" | "onetrack";

export type ModuleDef = {
  id: ModuleId;
  nombre: string;
  href: string;
  descripcion: string;
  fuente: string; // app de la que salen los datos
  variables: string[]; // variables de entorno necesarias para conectarla
  pendiente?: string; // motivo por el que todavía no se puede conectar
  soloAdmin?: boolean; // solo lo ven los administradores
};

export const TRASPORTI_VARS = ["TRASPORTI_API_URL", "TRASPORTI_INTEGRATION_KEY"];
export const FINANZAS_VARS = ["FINANZAS_API_URL", "FINANZAS_API_KEY"];
export const FARMACIA_VARS = ["FARMACIA_WEB_URL", "GMNL_API_KEYS_FARMACIA"];
export const EXPRESS_VARS = ["EXPRESS_WEB_URL"];

export const MODULES: ModuleDef[] = [
  {
    id: "flota",
    nombre: "Flota",
    href: "/",
    descripcion: "Mapa y panel de la flota con el GPS de todos los proveedores.",
    fuente: "GPS (Velocity Fleet / OneTrack)",
    variables: [],
  },
  {
    id: "envios",
    nombre: "Envíos",
    href: "/modulos/envios",
    descripcion: "Servicios de transporte: quién los hace, con qué vehículo y en qué estado.",
    fuente: "ONE DRIVER Express (Trasporti)",
    variables: TRASPORTI_VARS,
  },
  {
    id: "almacen",
    nombre: "Almacén",
    href: "/modulos/almacen",
    descripcion: "Inventario por producto y stock mínimo.",
    fuente: "One Driver Salute (Farmacia)",
    variables: [],
    pendiente: "Farmacia todavía no ofrece una API de solo lectura con el inventario.",
  },
  {
    id: "facturacion",
    nombre: "Gamonal Finanzas",
    href: "/modulos/facturacion",
    descripcion: "La app Gamonal Finanzas con los módulos de Gamonal Trasporti SRL (dashboard, gastos del mes, clientes, proveedores, socios y contributi). Solo lectura y solo administradores.",
    fuente: "Gamonal Finanzas",
    variables: FINANZAS_VARS,
    soloAdmin: true,
  },
  {
    id: "farmacia",
    nombre: "One Driver Salute",
    href: "/modulos/farmacia",
    descripcion: "La app One Driver Salute (reparto de farmacia) con sus mismos módulos. Solo lectura y solo administradores.",
    fuente: "One Driver Salute",
    variables: FARMACIA_VARS,
    soloAdmin: true,
  },
  {
    id: "express",
    nombre: "One Driver Express",
    href: "/modulos/express",
    descripcion: "La app ONE DRIVER Express (servicios DHL, Piazza y demás) con sus mismos módulos, sin Recursos Humanos. Solo lectura y solo administradores.",
    fuente: "ONE DRIVER Express",
    variables: EXPRESS_VARS,
    soloAdmin: true,
  },
  {
    id: "onetrack",
    nombre: "OneTrack",
    href: "/modulos/onetrack",
    descripcion: "La app OneTrack (GPS de la flota) con sus mismos módulos. Solo lectura y solo administradores.",
    fuente: "OneTrack",
    variables: [],
    pendiente: "Integración en preparación: es la siguiente app que se conecta a GMNL.",
    soloAdmin: true,
  },
];

// Puede este rol ver el módulo.
export const puedeVerModulo = (m: ModuleDef, role: string) => !m.soloAdmin || role === "admin";

export const findModule = (id: string): ModuleDef | undefined => MODULES.find((m) => m.id === id);

export type ModuleStatus =
  | { estado: "conectado" }
  | { estado: "sin_conexion"; faltan: string[] }
  | { estado: "pendiente"; motivo: string };

// Dice si el módulo puede leer datos. `env` se pasa para poder probarlo.
export function moduleStatus(m: ModuleDef, env: Record<string, string | undefined> = process.env): ModuleStatus {
  if (m.pendiente) return { estado: "pendiente", motivo: m.pendiente };
  const faltan = m.variables.filter((v) => !env[v]?.trim());
  return faltan.length ? { estado: "sin_conexion", faltan } : { estado: "conectado" };
}
