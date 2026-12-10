"use client";

import { Icono } from "./Iconos";

// Descarga el informe de la lista en PDF con el «Imprimir → Guardar como PDF» del navegador.
// Al imprimir se ocultan el menú y los botones (ver @media print en globals.css) y sale la lista tal como se ve, con título y fecha.
export default function BotonPdf({ titulo }: { titulo: string }) {
  const imprimir = () => {
    const antes = document.title;
    const hoy = new Date().toLocaleDateString("es-PE");
    document.title = `${titulo} - ${hoy}`;
    const cab = document.createElement("div");
    cab.className = "informe-titulo";
    cab.textContent = `GMNL Logística — ${titulo} · ${hoy}`;
    const main = document.querySelector("main");
    main?.prepend(cab);
    window.print();
    cab.remove();
    document.title = antes;
  };
  return (
    <button type="button" className="ghost lv-btn" onClick={imprimir} title="Descargar el informe en PDF">
      <Icono name="descargar" size={16} /> PDF
    </button>
  );
}
