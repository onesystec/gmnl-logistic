import Link from "next/link";
import { claveMes, moverMes, nombreMes } from "@/lib/cumpleanos";

// Barra para pasar de mes: ‹ anterior · mes año · siguiente › (y «Este mes» si no es el actual).
export default function MesNav({ ruta, anio, mes, hoy = new Date() }: { ruta: string; anio: number; mes: number; hoy?: Date }) {
  const ant = moverMes(anio, mes, -1), sig = moverMes(anio, mes, 1);
  const esEste = anio === hoy.getFullYear() && mes === hoy.getMonth() + 1;
  return (
    <div className="cum-mesbar">
      <Link className="btn ghost lv-btn" href={`${ruta}?mes=${claveMes(ant.anio, ant.mes)}`}>‹ {nombreMes(ant.mes)}</Link>
      <h2>{nombreMes(mes)} <span>{anio}</span></h2>
      <Link className="btn ghost lv-btn" href={`${ruta}?mes=${claveMes(sig.anio, sig.mes)}`}>{nombreMes(sig.mes)} ›</Link>
      {!esEste && <Link className="btn ghost lv-btn" href={ruta}>Este mes</Link>}
    </div>
  );
}
