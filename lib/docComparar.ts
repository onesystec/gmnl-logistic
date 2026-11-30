import { canon } from "./verification";
import { docEstado } from "./vehicles";
import type { Lectura } from "./docLectura";

export type VehiculoRef = { targa: string; vin: string | null; marca: string | null; modelo: string | null; anio: number | null; combustible: string | null };
export type DocActual = { vence: string | null; tieneDatos: boolean } | null;

export type Diferencia = { campo: "vin" | "marca" | "modelo" | "anio" | "combustible"; etiqueta: string; actual: string | null; nuevo: string; vacio: boolean };
export type Comparacion = {
  coincideTarga: boolean | null; // null = el documento no trae placa
  coincideVin: boolean | null; // null = no se puede comparar
  bloquear: boolean; // placa o telaio distintos: no se guarda sin decisión del admin
  diferencias: Diferencia[]; // datos del vehículo que el documento cambiaría
  reemplazo: { existe: boolean; aviso: string | null; requiereConfirmar: boolean };
};

const igual = (a: string | null | undefined, b: string | null | undefined) => canon(a) === canon(b);
const ETIQ = { vin: "Número de telaio (VIN)", marca: "Marca", modelo: "Modelo", anio: "Año", combustible: "Combustible" } as const;

// Compara lo leído con el vehículo donde se sube y con el documento que ya hubiera de ese tipo. No guarda nada.
export function compararLectura(l: Lectura, v: VehiculoRef, actual: DocActual, hoy = new Date()): Comparacion {
  const coincideTarga = l.targa ? igual(l.targa, v.targa) : null;
  const coincideVin = l.vin && v.vin ? igual(l.vin, v.vin) : null;
  const diferencias: Diferencia[] = [];
  const mira = (campo: Diferencia["campo"], nuevo: string | number | null, actualV: string | number | null) => {
    if (nuevo === null || nuevo === "") return;
    const a = actualV === null || actualV === "" ? null : String(actualV);
    if (a === null) diferencias.push({ campo, etiqueta: ETIQ[campo], actual: null, nuevo: String(nuevo), vacio: true });
    else if (canon(a) !== canon(String(nuevo))) diferencias.push({ campo, etiqueta: ETIQ[campo], actual: a, nuevo: String(nuevo), vacio: false });
  };
  mira("vin", l.vin, v.vin); mira("marca", l.marca, v.marca); mira("modelo", l.modelo, v.modelo); mira("anio", l.anio, v.anio); mira("combustible", l.combustible, v.combustible);

  let aviso: string | null = null;
  let requiereConfirmar = false;
  if (actual && actual.tieneDatos) {
    const e = docEstado(actual.vence, hoy);
    if (e.estado === "vencido") aviso = "El documento actual está vencido: se reemplaza y el anterior queda en el historial.";
    else if (l.vence && actual.vence && l.vence < actual.vence) { aviso = `Ojo: el documento nuevo vence antes (${l.vence}) que el actual, que sigue vigente (${actual.vence}). ¿Seguro que quieres reemplazarlo?`; requiereConfirmar = true; }
    else aviso = "Reemplaza al documento actual; el anterior queda en el historial.";
  }
  return { coincideTarga, coincideVin, bloquear: coincideTarga === false || coincideVin === false, diferencias, reemplazo: { existe: Boolean(actual?.tieneDatos), aviso, requiereConfirmar } };
}
