"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

// Ventana emergente (diálogo) para editar o ver detalles sin salir de la página.
// `disparador`: lo que se pulsa para abrirla (botón o tarjeta). `ancla`: si la dirección lleva #ancla, se abre sola.
export default function Modal({ titulo, subtitulo, disparador, claseDisparador = "btn ghost", ancla, ancho = 760, children }: {
  titulo: string; subtitulo?: string; disparador: ReactNode; claseDisparador?: string; ancla?: string; ancho?: number; children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [abierto, setAbierto] = useState(false);
  const abrir = () => { ref.current?.showModal(); setAbierto(true); };
  const cerrar = () => { ref.current?.close(); setAbierto(false); };

  useEffect(() => {
    if (!ancla) return;
    const mirar = () => { if (window.location.hash === `#${ancla}`) abrir(); };
    mirar();
    window.addEventListener("hashchange", mirar);
    return () => window.removeEventListener("hashchange", mirar);
  }, [ancla]);

  return (
    <>
      <button type="button" className={claseDisparador} onClick={abrir} aria-haspopup="dialog">{disparador}</button>
      <dialog ref={ref} className="modal" style={{ width: `min(${ancho}px, 96vw)` }} onClose={() => setAbierto(false)}
        onClick={(e) => { if (e.target === ref.current) cerrar(); }} aria-label={titulo}>
        <div className="modal-caja">
          <header className="modal-cab">
            <div>
              <h2>{titulo}</h2>
              {subtitulo && <span className="muted">{subtitulo}</span>}
            </div>
            <button type="button" className="ghost modal-cerrar" onClick={cerrar} aria-label="Cerrar">✕</button>
          </header>
          <div className="modal-cuerpo">{abierto ? children : null}</div>
        </div>
      </dialog>
    </>
  );
}
