"use client";

import BarraActivacion from "./BarraActivacion";

// «Pertenece a»: elegir en la ficha si la persona o el vehículo va a Trasporti (ONE DRIVER Express), a Farmacia
// (One Driver Salute), a las dos o a ninguna. Usa la misma activación de la lista (con resumen y confirmación).
export default function PerteneceA({ entidad, id }: { entidad: "vehiculos" | "trabajadores"; id: number }) {
  return <BarraActivacion entidad={entidad} ids={[id]} onLimpiar={() => {}} unico />;
}
