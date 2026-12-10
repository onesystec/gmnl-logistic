"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Icono } from "./Iconos";

type Props = {
  src: string | null; // null = sin foto (se muestra el icono)
  tipo: "persona" | "vehiculo";
  clase?: string; // tamaño/forma (fm-avatar, fm-veh, fm-cuadro, fm-ficha…)
  titulo?: string; // si se indica, al tocar la foto se abre en grande
};

// Foto bien encuadrada. Personas: recorte centrado arriba (la cara). Vehículos: la foto entera, sin cortar,
// sobre un fondo hecho con la misma foto desenfocada (se ve llena aunque la foto sea vertical u horizontal).
// Con `titulo`, al tocarla se abre en grande sin salir de la página.
export default function FotoMarco({ src, tipo, clase = "", titulo }: Props) {
  const [grande, setGrande] = useState(false);
  const [rota, setRota] = useState(false);

  useEffect(() => {
    if (!grande) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setGrande(false); };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [grande]);

  const hay = !!src && !rota;
  const cuerpo = hay ? (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {tipo === "vehiculo" && <img className="fm-fondo" src={src} alt="" aria-hidden="true" loading="lazy" />}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img className="fm-img" src={src} alt="" loading="lazy" decoding="async" onError={() => setRota(true)} />
    </>
  ) : <Icono name={tipo} size={20} strokeWidth={1.4} />;

  if (!titulo || !hay) return <span className={`fm fm-${tipo} ${clase}`}>{cuerpo}</span>;
  return (
    <>
      <button type="button" className={`fm fm-${tipo} fm-ampliable ${clase}`} title="Ver foto" aria-label={`Ver la foto de ${titulo}`}
        onClick={(e) => { e.preventDefault(); e.stopPropagation(); setGrande(true); }}>
        {cuerpo}
      </button>
      {grande && createPortal(
        <div className="fm-visor" role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setGrande(false); }}>
          <figure onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={src} alt={titulo} />
            <figcaption>
              <strong>{titulo}</strong>
              <button type="button" className="ghost" onClick={(e) => { e.stopPropagation(); setGrande(false); }}><Icono name="cerrar" size={14} /> Cerrar</button>
            </figcaption>
          </figure>
        </div>,
        document.body,
      )}
    </>
  );
}
