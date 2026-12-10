"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Icono } from "./Iconos";

// Documentos de una ficha en lista (por defecto) o en cuadros. La elección se recuerda en el navegador.
// Los hijos son las filas (.doc-fila); el CSS las pinta de una forma u otra según la vista.
export default function DocsVista({ children, resumen }: { children: ReactNode; resumen?: ReactNode }) {
  const [vista, setVista] = useState<"lista" | "cuadros">("lista");
  useEffect(() => { try { if (localStorage.getItem("gmnl-docs-vista") === "cuadros") setVista("cuadros"); } catch { /* sin almacenamiento */ } }, []);
  const elegir = (v: "lista" | "cuadros") => { setVista(v); try { localStorage.setItem("gmnl-docs-vista", v); } catch { /* solo esta visita */ } };
  return (
    <div className="docs-vista">
      <div className="docs-vista-barra">
        <div className="docs-vista-resumen">{resumen}</div>
        <div className="lv-vistas" role="group" aria-label="Vista de documentos">
          <button type="button" className="ghost" aria-pressed={vista === "lista"} title="Lista" aria-label="Ver en lista" onClick={() => elegir("lista")}><Icono name="vista_lista" size={16} /></button>
          <button type="button" className="ghost" aria-pressed={vista === "cuadros"} title="Cuadros" aria-label="Ver en cuadros" onClick={() => elegir("cuadros")}><Icono name="vista_cuadricula" size={16} /></button>
        </div>
      </div>
      <div className={`docs-${vista}`}>{children}</div>
    </div>
  );
}
