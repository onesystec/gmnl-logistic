import type { ReactNode } from "react";
import { Icono } from "./Iconos";

export type Kpi = { etiqueta: string; valor: number | string; tono?: "azul" | "indigo" | "cian" | "verde" | "ambar" | "rojo" | "violeta"; nota?: string };

// Cabecera de módulo (Trabajadores, Flota): título con icono, acciones principales arriba a la derecha
// y una fila de indicadores. Mismos azules que el inicio de sesión.
export default function CabeceraModulo({ titulo, subtitulo, icono, kpis, acciones }: { titulo: string; subtitulo: string; icono: string; kpis: Kpi[]; acciones?: ReactNode }) {
  return (
    <header className="mod-cab">
      <div className="mod-cab-fila">
        <div className="mod-cab-titulo">
          <span className="mod-cab-icono"><Icono name={icono} size={22} strokeWidth={1.7} /></span>
          <div>
            <h1>{titulo}</h1>
            <span>{subtitulo}</span>
          </div>
        </div>
        {acciones && <div className="mod-cab-acciones">{acciones}</div>}
      </div>
      {kpis.length > 0 && (
        <div className="mod-kpis">
          {kpis.map((k) => (
            <div key={k.etiqueta} className={`mod-kpi ${k.tono ?? "azul"}`}>
              <strong>{k.valor}</strong>
              <span>{k.etiqueta}</span>
              {k.nota && <small>{k.nota}</small>}
            </div>
          ))}
        </div>
      )}
    </header>
  );
}
