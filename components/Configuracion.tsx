"use client";

import { useEffect, useRef, useState } from "react";
import { aplicarModo, aplicarTema, CLAVE_MODO, CLAVE_TEMA, isModo, isTema, MODO_TEXTO, MODOS, TEMA_TEXTO, TEMAS_PRINCIPALES, temaPrincipal, type Modo, type Tema } from "@/lib/tema";
import { hayNuevaVersion } from "@/lib/version";
import { Icono } from "./Iconos";

const leer = (k: string) => {
  try { return localStorage.getItem(k); } catch { return null; }
};
const guardar = (k: string, v: string) => {
  try { localStorage.setItem(k, v); } catch { /* sin almacenamiento: vale solo para esta visita */ }
};
const ICONO_MODO: Record<Modo, string> = { auto: "auto", claro: "sol", oscuro: "luna" };
const ICONO_TEMA: Record<string, string> = { auto: "auto", primavera: "primavera", verano: "verano", otono: "otono", invierno: "invierno" };
const EPOCAS: Tema[] = ["auto", "primavera", "verano", "otono", "invierno"];
const VERSION_PAGINA = process.env.NEXT_PUBLIC_BUILD_ID ?? "local";

// Un solo botón de Configuración (engranaje): modo claro/oscuro, tema por época y búsqueda de actualizaciones.
export default function Configuracion({ modoBase, temaBase, lateral = false }: { modoBase?: string | null; temaBase?: string | null; lateral?: boolean }) {
  const [abierto, setAbierto] = useState(false);
  const [modo, setModo] = useState<Modo>("auto");
  const [tema, setTema] = useState<Tema>("gmnl");
  const [act, setAct] = useState<"" | "buscando" | "al_dia" | "nueva" | "error">("");
  const caja = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const m = leer(CLAVE_MODO), t = leer(CLAVE_TEMA);
    const m2: Modo = isModo(m) ? m : isModo(modoBase) ? modoBase : "auto";
    const t2: Tema = isTema(t) ? t : isTema(temaBase) ? temaBase : "gmnl";
    setModo(m2); setTema(t2); aplicarModo(m2); aplicarTema(t2);
  }, [modoBase, temaBase]);

  useEffect(() => {
    if (!abierto) return;
    const fuera = (e: MouseEvent) => { if (!caja.current?.contains(e.target as Node)) setAbierto(false); };
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierto(false); };
    document.addEventListener("mousedown", fuera);
    document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("mousedown", fuera); document.removeEventListener("keydown", tecla); };
  }, [abierto]);

  function persistir(m: Modo, t: Tema) {
    guardar(CLAVE_MODO, m); guardar(CLAVE_TEMA, t);
    void fetch("/api/tema", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ modo: m, tema: t }) }).catch(() => undefined);
  }
  const cambiarModo = (m: Modo) => { setModo(m); aplicarModo(m); persistir(m, tema); };
  const cambiarTema = (t: Tema) => { setTema(t); aplicarTema(t); persistir(modo, t); };
  const elegirPrincipal = (t: Tema, m: Modo | null) => {
    const m2 = m ?? modo;
    setTema(t); setModo(m2); aplicarTema(t); aplicarModo(m2); persistir(m2, t);
    window.dispatchEvent(new Event("gmnl-modo"));
  };
  const actual = temaPrincipal(tema, modo);

  async function buscar() {
    setAct("buscando");
    try {
      const r = await fetch("/api/version", { cache: "no-store" });
      if (!r.ok) throw new Error("x");
      const j = (await r.json()) as { version?: string };
      setAct(hayNuevaVersion(VERSION_PAGINA, j.version) ? "nueva" : "al_dia");
    } catch {
      setAct("error");
    }
  }

  // Recarga limpiando la caché del navegador (y el service worker, si lo hubiera).
  async function actualizar() {
    try {
      if ("caches" in window) for (const k of await caches.keys()) await caches.delete(k);
      if ("serviceWorker" in navigator) for (const r of await navigator.serviceWorker.getRegistrations()) await r.unregister();
    } catch { /* se recarga igualmente */ }
    const u = new URL(window.location.href);
    u.searchParams.set("v", String(Date.now()));
    window.location.replace(u.toString());
  }

  // El interruptor de arriba (BarraSup) también cambia el modo: se vuelve a leer para que aquí se vea el mismo.
  useEffect(() => {
    const releer = () => { const m = leer(CLAVE_MODO); if (isModo(m)) setModo(m); };
    window.addEventListener("gmnl-modo", releer);
    return () => window.removeEventListener("gmnl-modo", releer);
  }, []);

  return (
    <>
    <div className="config" ref={caja}>
      <button type="button" className="ghost icono-btn" aria-label="Configuración" title="Configuración" aria-expanded={abierto} aria-haspopup="dialog" onClick={() => setAbierto((a) => !a)}>
        <Icono name="engranaje" size={20} />
      </button>
      {abierto && (
        <div className={lateral ? "config-panel en-lateral" : "config-panel"} role="dialog" aria-label="Configuración">
          <strong>Configuración</strong>
          <div className="config-bloque">
            <span className="config-titulo">Tema</span>
            <div className="config-temas-4" role="group" aria-label="Tema">
              {TEMAS_PRINCIPALES.map((t) => (
                <button key={t.id} type="button" className={`tema-op tema-op-${t.id}`} aria-pressed={actual === t.id} onClick={() => elegirPrincipal(t.tema, t.modo)}>
                  <span className="tema-op-muestra" aria-hidden="true"><i /><i /><i /></span>
                  {t.texto}
                </button>
              ))}
            </div>
          </div>
          <div className="config-bloque">
            <span className="config-titulo">Claro u oscuro</span>
            <div className="config-segmento" role="group" aria-label="Modo claro u oscuro">
              {MODOS.map((m) => (
                <button key={m} type="button" className="ghost" aria-pressed={modo === m} onClick={() => cambiarModo(m)}>
                  <Icono name={ICONO_MODO[m]} size={16} /> {MODO_TEXTO[m]}
                </button>
              ))}
            </div>
          </div>
          <details className="config-bloque config-epocas">
            <summary className="config-titulo">Más temas: épocas del año</summary>
            <div className="config-temas" role="group" aria-label="Épocas del año">
              {EPOCAS.map((t) => (
                <button key={t} type="button" className="ghost" aria-pressed={tema === t} onClick={() => cambiarTema(t)} title={TEMA_TEXTO[t]}>
                  <Icono name={ICONO_TEMA[t]} size={16} /> {t === "auto" ? "Según la fecha" : TEMA_TEXTO[t]}
                </button>
              ))}
            </div>
          </details>
          <div className="config-bloque">
            <span className="config-titulo">Actualizaciones</span>
            <button type="button" className="ghost" onClick={() => void buscar()} disabled={act === "buscando"}>
              <Icono name="refrescar" size={16} /> {act === "buscando" ? "Buscando…" : "Buscar actualizaciones"}
            </button>
            <span role="status" className="muted" style={{ fontSize: 13 }}>
              {act === "al_dia" && "Ya tienes la última versión."}
              {act === "error" && "No se pudo comprobar. Inténtalo de nuevo."}
              {act === "nueva" && "Hay una versión nueva."}
            </span>
            {act === "nueva" && <button type="button" onClick={() => void actualizar()}><Icono name="refrescar" size={16} /> Actualizar ahora</button>}
          </div>
        </div>
      )}
    </div>
    </>
  );
}
