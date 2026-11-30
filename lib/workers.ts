import { randomInt } from "node:crypto";
import type { Role } from "./auth";

export type Puesto = "chofer" | "oficina" | "almacen" | "administrador";
export const PUESTOS: { puesto: Puesto; nombre: string; rolSugerido: Role }[] = [
  { puesto: "chofer", nombre: "Chofer", rolSugerido: "lectura" },
  { puesto: "oficina", nombre: "Oficina", rolSugerido: "oficina" },
  { puesto: "almacen", nombre: "Almacén", rolSugerido: "oficina" },
  { puesto: "administrador", nombre: "Administrador", rolSugerido: "admin" },
];
export const isPuesto = (s: string): s is Puesto => PUESTOS.some((p) => p.puesto === s);
export const puestoNombre = (p: Puesto) => PUESTOS.find((x) => x.puesto === p)?.nombre ?? p;
export const rolSugerido = (p: Puesto): Role => PUESTOS.find((x) => x.puesto === p)?.rolSugerido ?? "lectura";

export const ROL_NOMBRE: Record<Role, string> = { admin: "Administrador", oficina: "Oficina", lectura: "Solo lectura" };

// Sin caracteres que se confunden al leerlos (0/O, 1/l/I).
const ALFABETO = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";

// Contraseña temporal aleatoria (criptográficamente segura), de 12 caracteres.
export function passwordTemporal(longitud = 12, rand: (max: number) => number = (max) => randomInt(max)): string {
  let out = "";
  for (let i = 0; i < longitud; i++) out += ALFABETO[rand(ALFABETO.length)];
  return out;
}

export const nombreCompleto = (w: { nombre: string; apellidos: string | null }) => [w.nombre, w.apellidos].filter(Boolean).join(" ");

export const emailValido = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

export const escapeHtml = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
