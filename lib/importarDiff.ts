import type { VehiculoImport } from "./importar";

// Qué cambiaría una fila del Excel en un vehículo que ya existe: «antes → después». Parte pura.
export type VehiculoActual = {
  marca: string | null; modelo: string | null; anio: number | null; tipo: string | null; choferHabitual: string | null; codigo: string | null; empresa: string | null;
  estado: string | null; fechaCompra: string | null; companiaSeguro: string | null; estadoCobertura?: string | null; activo: boolean;
  docs: { tipo: string; vence: string | null }[];
};
export type Cambio = { campo: string; etiqueta: string; antes: string | null; despues: string | null };

const f = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : null);

// Sin `pisarVacios`, lo que viene vacío en el Excel NO borra lo que ya hay (igual que al guardar). Con él, las celdas vacías de columnas presentes sí lo borran.
export function diffVehiculo(d: VehiculoImport, a: VehiculoActual, pisarVacios: boolean): Cambio[] {
  const out: Cambio[] = [];
  const doc = (tipo: string) => a.docs.find((x) => x.tipo === tipo)?.vence ?? null;
  const campos: { campo: string; etiqueta: string; antes: string | null; nuevo: string | null; fecha?: boolean }[] = [
    { campo: "marca", etiqueta: "Marca", antes: a.marca, nuevo: d.marca }, { campo: "modelo", etiqueta: "Modelo", antes: a.modelo, nuevo: d.modelo },
    { campo: "anio", etiqueta: "Año", antes: a.anio === null ? null : String(a.anio), nuevo: d.anio === null ? null : String(d.anio) },
    { campo: "tipo", etiqueta: "Tipo", antes: a.tipo, nuevo: d.tipo }, { campo: "choferHabitual", etiqueta: "Chofer habitual", antes: a.choferHabitual, nuevo: d.choferHabitual },
    { campo: "codigo", etiqueta: "Código", antes: a.codigo, nuevo: d.codigo }, { campo: "empresa", etiqueta: "Empresa", antes: a.empresa, nuevo: d.empresa },
    { campo: "estado", etiqueta: "Estado", antes: a.estado, nuevo: d.estado }, { campo: "fechaCompra", etiqueta: "Fecha de compra", antes: a.fechaCompra, nuevo: d.fechaCompra, fecha: true },
    { campo: "compania", etiqueta: "Compañía de seguros", antes: a.companiaSeguro, nuevo: d.compania },
    { campo: "coberturaEstado", etiqueta: "Estado de la cobertura RCA", antes: a.estadoCobertura ?? null, nuevo: d.coberturaEstado },
    { campo: "seguroVence", etiqueta: "Seguro / RCA vence", antes: doc("seguro"), nuevo: d.seguroVence, fecha: true },
    { campo: "revisionVence", etiqueta: "Revisión vence", antes: doc("revision"), nuevo: d.revisionVence, fecha: true },
    { campo: "bolloVence", etiqueta: "Bollo vence", antes: doc("bollo"), nuevo: d.bolloVence, fecha: true },
  ];
  for (const c of campos) {
    const vaciar = pisarVacios && d.vacios.includes(c.campo) && c.antes !== null;
    const despues = c.nuevo !== null ? c.nuevo : vaciar ? null : undefined; // undefined = no se toca
    if (despues === undefined || despues === c.antes) continue;
    out.push({ campo: c.campo, etiqueta: c.etiqueta, antes: c.fecha ? f(c.antes) : c.antes, despues: c.fecha ? f(despues) : despues });
  }
  if (d.activo !== null && d.activo !== a.activo) out.push({ campo: "activo", etiqueta: "Activo", antes: a.activo ? "sí" : "no", despues: d.activo ? "sí" : "no" });
  return out;
}

export const textoCambios = (c: Cambio[]) => (c.length === 0 ? "Sin cambios" : c.map((x) => `${x.etiqueta}: ${x.antes ?? "—"} → ${x.despues ?? "—"}`).join("; "));
