"use client";

import { useEffect, useState } from "react";
import { Icono } from "./Iconos";

type Props = { src: string; esPdf: boolean; tieneMiniatura: boolean; titulo: string };

// Miniatura de un documento guardado (foto o PDF) que se abre en grande (visor) con opción de descargar.
// La miniatura es ligera (se guarda al subir) y carga en diferido; el archivo completo solo se pide al abrir el visor.
export default function VisorDocumento({ src, esPdf, tieneMiniatura, titulo }: Props) {
  const [abierto, setAbierto] = useState(false);

  useEffect(() => {
    if (!abierto) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierto(false); };
    document.addEventListener("keydown", tecla);
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", tecla); document.body.style.overflow = antes; };
  }, [abierto]);

  return (
    <>
      <button type="button" className="visor-mini ghost" onClick={() => setAbierto(true)} aria-label={`Abrir ${titulo} en grande`} title="Abrir en grande">
        {esPdf ? (
          <>
            <iframe src={`${src}#page=1&toolbar=0&navpanes=0&scrollbar=0&view=FitH`} title={`Vista previa de ${titulo}`} loading="lazy" tabIndex={-1} aria-hidden="true" />
            <span className="visor-etiqueta"><Icono name="libretto" size={14} /> PDF</span>
          </>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={tieneMiniatura ? `${src}?mini=1` : src} alt={titulo} loading="lazy" decoding="async" />
        )}
      </button>
      {abierto && (
        <div className="visor-fondo" role="dialog" aria-modal="true" aria-label={titulo} onClick={() => setAbierto(false)}>
          <div className="visor-caja" onClick={(e) => e.stopPropagation()}>
            <div className="visor-barra">
              <strong>{titulo}</strong>
              <span style={{ display: "flex", gap: 8 }}>
                <a className="btn ghost" href={`${src}?dl=1`} download>Descargar</a>
                <button type="button" onClick={() => setAbierto(false)} aria-label="Cerrar"><Icono name="cerrar" size={16} /> Cerrar</button>
              </span>
            </div>
            {esPdf ? <iframe className="visor-grande" src={src} title={titulo} /> : /* eslint-disable-next-line @next/next/no-img-element */ <img className="visor-grande" src={src} alt={titulo} />}
          </div>
        </div>
      )}
    </>
  );
}
