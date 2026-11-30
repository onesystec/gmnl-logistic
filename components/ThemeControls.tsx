"use client";

import { useEffect, useState } from "react";
import {
  aplicarModo, aplicarTema, CLAVE_MODO, CLAVE_TEMA, isModo, isTema, MODO_TEXTO, MODOS, TEMA_TEXTO, TEMAS, type Modo, type Tema,
} from "@/lib/tema";

const leer = (k: string) => {
  try { return localStorage.getItem(k); } catch { return null; }
};
const guardar = (k: string, v: string) => {
  try { localStorage.setItem(k, v); } catch { /* sin almacenamiento: el cambio vale solo para esta visita */ }
};

// Selector Claro / Oscuro / Automático y de tema de época. Se guarda en el navegador y, si hay perfil, en la base.
export default function ThemeControls({ compacto = false, modoBase, temaBase }: { compacto?: boolean; modoBase?: string | null; temaBase?: string | null }) {
  const [modo, setModo] = useState<Modo>("auto");
  const [tema, setTema] = useState<Tema>("auto");

  useEffect(() => {
    // Lo guardado en el navegador manda; si no hay nada, se usa lo del perfil (para otro dispositivo).
    const m = leer(CLAVE_MODO);
    const t = leer(CLAVE_TEMA);
    const m2: Modo = isModo(m) ? m : isModo(modoBase) ? modoBase : "auto";
    const t2: Tema = isTema(t) ? t : isTema(temaBase) ? temaBase : "auto";
    setModo(m2);
    setTema(t2);
    aplicarModo(m2);
    aplicarTema(t2);
  }, [modoBase, temaBase]);

  function persistir(m: Modo, t: Tema) {
    guardar(CLAVE_MODO, m);
    guardar(CLAVE_TEMA, t);
    void fetch("/api/tema", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ modo: m, tema: t }) }).catch(() => undefined);
  }
  const cambiarModo = (m: Modo) => { setModo(m); aplicarModo(m); persistir(m, tema); };
  const cambiarTema = (t: Tema) => { setTema(t); aplicarTema(t); persistir(modo, t); };

  return (
    <div className="tema-ctl">
      <label>{compacto ? "Modo" : "Modo claro u oscuro"}
        <select value={modo} onChange={(e) => cambiarModo(e.target.value as Modo)} aria-label="Modo claro u oscuro" title="Modo claro u oscuro">
          {MODOS.map((m) => <option key={m} value={m}>{MODO_TEXTO[m]}</option>)}
        </select>
      </label>
      <label>{compacto ? "Tema" : "Tema de época"}
        <select value={tema} onChange={(e) => cambiarTema(e.target.value as Tema)} aria-label="Tema de época" title="Tema de época">
          {TEMAS.map((t) => <option key={t} value={t}>{TEMA_TEXTO[t]}</option>)}
        </select>
      </label>
    </div>
  );
}
