import type { Lectura } from "./docLectura";
import type { LecturaPersona } from "./docLecturaPersona";

// Comprobaciones sobre lo que leyó la IA: ¿hay datos de verdad? ¿el tipo detectado es el que se eligió? Parte pura.
export const MENSAJE_SIN_DATOS_PERSONA =
  "Este archivo no parece un documento de este trabajador (no se encontraron datos: nombre, codice fiscale, número…). Sube otra foto más nítida o el documento correcto.";
export const MENSAJE_SIN_DATOS_VEHICULO =
  "Este archivo no parece un documento de este vehículo (no se encontraron datos: placa, telaio, marca, modelo, fechas…). Sube otra foto más nítida o el documento correcto.";

// Persona: sin nombre, codice fiscale, número de documento ni fechas (o la IA dice que no se lee y no hay ni CF ni número).
export function lecturaVaciaPersona(l: LecturaPersona): boolean {
  const identidad = Boolean(l.nombre || l.apellidos || l.codiceFiscale || l.numero);
  const fechas = Boolean(l.fechaNacimiento || l.emision || l.vence);
  if (l.legible === false && !(l.codiceFiscale || l.numero)) return true;
  return !identidad && !fechas;
}

// Vehículo: sin placa, telaio, marca, modelo ni fechas.
export function lecturaVaciaVehiculo(l: Lectura): boolean {
  const datos = Boolean(l.targa || l.vin || l.marca || l.modelo || l.emision || l.vence || l.primeraMatricula || l.numero);
  if (l.legible === false && !(l.targa || l.vin)) return true;
  return !datos;
}

// El tipo que detectó la IA no es el elegido (p. ej. se eligió «Carta d'identità» y es una patente). null = coincide o no se puede saber.
export function tipoNoCoincide(detectado: string | null | undefined, elegido: string, nombres: Record<string, string>): string | null {
  if (!detectado || detectado === "otro" || elegido === "otro" || detectado === elegido) return null;
  const par = new Set([detectado, elegido]);
  if (par.has("patente") && par.has("patente_traduccion")) return null; // la traducción se lee como una patente
  if (!nombres[detectado] || !nombres[elegido]) return null;
  return `Parece «${nombres[detectado]}», no «${nombres[elegido]}»: comprueba que has elegido el tipo correcto.`;
}
