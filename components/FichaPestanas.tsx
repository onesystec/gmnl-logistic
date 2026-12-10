"use client";

import { useEffect, useState, type ReactNode } from "react";

export type Pestana = { id: string; etiqueta: string; contador?: number; aviso?: boolean; contenido: ReactNode };

// Pestañas de una ficha (como en Krezka Gestión). Todas las pestañas se pintan y solo se ocultan, así los formularios
// siguen funcionando igual. Recuerda la última pestaña de cada ficha en esta pestaña del navegador (para volver a ella
// después de guardar), y si la dirección lleva #algo que está dentro de una pestaña, abre esa pestaña.
export default function FichaPestanas({ clave, pestanas }: { clave: string; pestanas: Pestana[] }) {
  const [activa, setActiva] = useState(pestanas[0]?.id ?? "");

  useEffect(() => {
    const irAlAncla = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return false;
      const el = document.getElementById(id);
      const panel = el?.closest<HTMLElement>("[data-pestana]");
      if (!el || !panel?.dataset.pestana) return false;
      setActiva(panel.dataset.pestana);
      requestAnimationFrame(() => {
        if (el instanceof HTMLDetailsElement) el.open = true;
        el.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      return true;
    };
    if (!irAlAncla()) {
      try {
        const g = sessionStorage.getItem(`gmnl-pestana-${clave}`);
        if (g && pestanas.some((p) => p.id === g)) setActiva(g);
      } catch { /* sin almacenamiento */ }
    }
    // Un enlace a la misma ancla (#editar-perfil) no dispara «hashchange» si ya estaba en la dirección: se atiende el clic también.
    const alClic = (e: MouseEvent) => {
      const a = (e.target as HTMLElement | null)?.closest?.("a[href^='#']");
      if (a) setTimeout(irAlAncla, 0);
    };
    window.addEventListener("hashchange", irAlAncla);
    document.addEventListener("click", alClic);
    return () => { window.removeEventListener("hashchange", irAlAncla); document.removeEventListener("click", alClic); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clave]);

  const elegir = (id: string) => {
    setActiva(id);
    try { sessionStorage.setItem(`gmnl-pestana-${clave}`, id); } catch { /* vale solo para esta visita */ }
  };

  return (
    <div className="ficha-pestanas">
      <div className="ficha-tabs" role="tablist">
        {pestanas.map((p) => (
          <button key={p.id} type="button" role="tab" id={`tab-${p.id}`} aria-selected={activa === p.id} aria-controls={`panel-${p.id}`}
            className={activa === p.id ? "activa" : ""} onClick={() => elegir(p.id)}>
            {p.etiqueta}
            {p.contador != null && <span className="ficha-tab-n">{p.contador}</span>}
            {p.aviso && <span className="ficha-tab-aviso" aria-label="tiene avisos" />}
          </button>
        ))}
      </div>
      {pestanas.map((p) => (
        <div key={p.id} id={`panel-${p.id}`} role="tabpanel" aria-labelledby={`tab-${p.id}`} data-pestana={p.id} hidden={activa !== p.id} className="ficha-panel">
          {p.contenido}
        </div>
      ))}
    </div>
  );
}
