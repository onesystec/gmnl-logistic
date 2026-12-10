import Link from "next/link";
import type { EstadoDia } from "@/lib/asistencia";
import { diaSemana } from "@/lib/asistencia";
import FotoMarco from "./FotoMarco";

export type FilaAsistencia = { clave: string; nombre: string; fichaId: number | null; foto: string | null; dias: Record<string, EstadoDia>; total: number };
export type SeccionAsistencia = { id: string; titulo: string; tono: string; nota?: string; filas: FilaAsistencia[] };

const LETRA = ["D", "L", "M", "X", "J", "V", "S"];
const TEXTO: Record<Exclude<EstadoDia, null>, string> = { trabajo: "Trabajó", vacaciones: "Vacaciones", justificada: "Ausencia justificada", descanso: "Descanso", pendiente: "Permiso por revisar" };

// Cuadro del mes: una fila por chofer, una casilla por día (como el de Express), con totales a la derecha.
export default function AsistenciaTabla({ dias, hoy, feriados, secciones }: { dias: string[]; hoy: string; feriados: Set<string>; secciones: SeccionAsistencia[] }) {
  const finde = (d: string) => diaSemana(d) === 0 || diaSemana(d) === 6 || feriados.has(d);
  return (
    <div className="asis-caja">
      <table className="asis" style={{ ["--n" as string]: dias.length }}>
        <thead>
          <tr>
            <th className="asis-nombre">Trabajador</th>
            {dias.map((d) => (
              <th key={d} className={`${finde(d) ? "finde" : ""}${d === hoy ? " hoy" : ""}`}>
                <small>{LETRA[diaSemana(d)]}</small>{Number(d.slice(8))}
              </th>
            ))}
            <th className="asis-total">Días</th>
          </tr>
        </thead>
        {secciones.map((s) => (
          <tbody key={s.id} className={s.tono}>
            <tr className="asis-sec">
              <td colSpan={dias.length + 2}><strong>{s.titulo}</strong> · {s.filas.length}{s.nota ? <span className="muted"> · {s.nota}</span> : null}</td>
            </tr>
            {s.filas.length === 0 && <tr><td colSpan={dias.length + 2} className="muted asis-vacio">Sin datos este mes.</td></tr>}
            {s.filas.map((f) => (
              <tr key={f.clave}>
                <td className="asis-nombre">
                  <span className="asis-persona">
                    <FotoMarco src={f.foto} tipo="persona" clase="asis-foto" />
                    {f.fichaId ? <Link href={`/trabajadores/${f.fichaId}`}>{f.nombre}</Link> : <span title="Sin ficha en GMNL con este nombre">{f.nombre}</span>}
                  </span>
                </td>
                {dias.map((d) => {
                  const e = f.dias[d] ?? null;
                  const futuro = d > hoy;
                  return (
                    <td key={d} className={finde(d) ? "finde" : ""}>
                      <span className={`asis-c ${e ?? (futuro ? "futuro" : "vacio")}`} title={`${Number(d.slice(8))}/${d.slice(5, 7)} · ${e ? TEXTO[e] : futuro ? "Todavía no" : "Sin registro"}`} />
                    </td>
                  );
                })}
                <td className="asis-total"><strong>{f.total}</strong></td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      <div className="asis-leyenda">
        <span><i className="asis-c trabajo" /> Trabajó</span>
        <span><i className="asis-c justificada" /> Ausencia justificada</span>
        <span><i className="asis-c vacaciones" /> Vacaciones</span>
        <span><i className="asis-c descanso" /> Descanso</span>
        <span><i className="asis-c pendiente" /> Permiso por revisar</span>
        <span><i className="asis-c vacio" /> Sin registro</span>
        <span><i className="asis-finde">S D</i> sábado, domingo y feriado</span>
      </div>
    </div>
  );
}
