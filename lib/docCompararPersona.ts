import { docEstado } from "./vehicles";
import { canon } from "./verification";
import type { LecturaPersona } from "./docLecturaPersona";

export type PersonaRef = {
  nombre: string; apellidos: string | null; documento?: string | null; // documento = codice fiscale
  fechaNacimiento?: string | null; lugarNacimiento?: string | null; nacionalidad?: string | null; direccion?: string | null;
};
export type DifPersona = { campo: "documento" | "fechaNacimiento" | "lugarNacimiento" | "nacionalidad" | "direccion"; etiqueta: string; actual: string | null; nuevo: string; vacio: boolean };
export type ComparacionPersona = {
  coincideNombre: boolean | null; coincideCF: boolean | null; coincideNacimiento: boolean | null;
  bloquear: boolean; diferencias: DifPersona[];
  reemplazo: { existe: boolean; aviso: string | null; requiereConfirmar: boolean };
};

const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
const tokens = (s: string) => new Set(sinAcentos(s).split(/[^A-Z0-9]+/).filter((t) => t.length >= 2));

// "ROSSI MARIO" y "Mario Rossi" son la misma persona: todas las palabras del nombre más corto están en el más largo.
export function mismoNombre(a: string, b: string): boolean {
  const x = tokens(a), y = tokens(b);
  if (x.size === 0 || y.size === 0) return false;
  const [c, g] = x.size <= y.size ? [x, y] : [y, x];
  return [...c].every((t) => g.has(t));
}

const ETIQ = { documento: "Codice fiscale", fechaNacimiento: "Fecha de nacimiento", lugarNacimiento: "Lugar de nacimiento", nacionalidad: "Nacionalidad", direccion: "Dirección" } as const;

export function compararPersona(l: LecturaPersona, p: PersonaRef, actual: { vence: string | null; tieneDatos: boolean } | null, hoy = new Date()): ComparacionPersona {
  const nombreLeido = [l.nombre, l.apellidos].filter(Boolean).join(" ");
  const coincideNombre = nombreLeido ? mismoNombre(nombreLeido, [p.nombre, p.apellidos].filter(Boolean).join(" ")) : null;
  const coincideCF = l.codiceFiscale && p.documento ? canon(l.codiceFiscale) === canon(p.documento) : null;
  const coincideNacimiento = l.fechaNacimiento && p.fechaNacimiento ? l.fechaNacimiento === p.fechaNacimiento : null;
  const diferencias: DifPersona[] = [];
  const mira = (campo: DifPersona["campo"], nuevo: string | null, a: string | null | undefined) => {
    if (!nuevo) return;
    if (!a) diferencias.push({ campo, etiqueta: ETIQ[campo], actual: null, nuevo, vacio: true });
    else if (canon(a) !== canon(nuevo)) diferencias.push({ campo, etiqueta: ETIQ[campo], actual: a, nuevo, vacio: false });
  };
  mira("documento", l.codiceFiscale, p.documento); mira("fechaNacimiento", l.fechaNacimiento, p.fechaNacimiento);
  mira("lugarNacimiento", l.lugarNacimiento, p.lugarNacimiento); mira("nacionalidad", l.nacionalidad, p.nacionalidad); mira("direccion", l.direccion, p.direccion);

  let aviso: string | null = null;
  let requiereConfirmar = false;
  if (actual?.tieneDatos) {
    if (docEstado(actual.vence, hoy).estado === "vencido") aviso = "El documento actual está vencido: se reemplaza y el anterior queda en el historial.";
    else if (l.vence && actual.vence && l.vence < actual.vence) { aviso = `Ojo: el documento nuevo vence antes (${l.vence}) que el actual, que sigue vigente (${actual.vence}). ¿Seguro que quieres reemplazarlo?`; requiereConfirmar = true; }
    else aviso = "Reemplaza al documento actual; el anterior queda en el historial.";
  }
  return {
    coincideNombre, coincideCF, coincideNacimiento,
    bloquear: coincideNombre === false || coincideCF === false || coincideNacimiento === false,
    diferencias, reemplazo: { existe: Boolean(actual?.tieneDatos), aviso, requiereConfirmar },
  };
}
