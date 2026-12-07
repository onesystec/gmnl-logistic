"use client";

import { useEffect, useState } from "react";
import { aplicarModo, CLAVE_MODO, isModo, type Modo } from "@/lib/tema";
import Campana from "./Campana";
import { Icono } from "./Iconos";

// Arriba a la derecha, flotando y sin quitar espacio: la campana de avisos y un interruptor día/noche.
// El interruptor guarda el modo igual que Configuración (en este navegador y en la cuenta).
export default function BarraSup({ conCampana, modoBase }: { conCampana: boolean; modoBase?: string | null }) {
  const [oscuro, setOscuro] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const leer = () => {
      const h = document.documentElement.getAttribute("data-modo");
      setOscuro(h === "oscuro" || (h !== "claro" && mq.matches));
    };
    leer();
    const obs = new MutationObserver(leer);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-modo"] });
    mq.addEventListener("change", leer);
    return () => { obs.disconnect(); mq.removeEventListener("change", leer); };
  }, []);

  const cambiar = () => {
    const m: Modo = oscuro ? "claro" : "oscuro";
    aplicarModo(m);
    try { localStorage.setItem(CLAVE_MODO, m); } catch { /* solo esta visita */ }
    let tema: string | null = null;
    try { tema = localStorage.getItem("gmnl-tema"); } catch { /* */ }
    void fetch("/api/tema", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ modo: m, tema: tema ?? "auto" }) }).catch(() => undefined);
    window.dispatchEvent(new Event("gmnl-modo"));
  };

  // Primera pintura: si no hay nada guardado en el navegador, el de la cuenta.
  useEffect(() => {
    let guardado: string | null = null;
    try { guardado = localStorage.getItem(CLAVE_MODO); } catch { /* */ }
    if (!isModo(guardado) && isModo(modoBase)) aplicarModo(modoBase);
  }, [modoBase]);

  return (
    <div className="barra-sup" role="toolbar" aria-label="Avisos y modo">
      {conCampana && <Campana />}
      <button
        type="button"
        role="switch"
        aria-checked={oscuro}
        aria-label={oscuro ? "Modo noche activado. Cambiar a modo día" : "Modo día activado. Cambiar a modo noche"}
        title={oscuro ? "Cambiar a modo día" : "Cambiar a modo noche"}
        className={oscuro ? "interruptor-modo noche" : "interruptor-modo"}
        onClick={cambiar}
      >
        <span className="im-pista" aria-hidden="true">
          <Icono name="sol" size={13} />
          <Icono name="luna" size={13} />
        </span>
        <span className="im-perilla" aria-hidden="true"><Icono name={oscuro ? "luna" : "sol"} size={14} /></span>
      </button>
    </div>
  );
}
