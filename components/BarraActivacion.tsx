"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Plan = {
  total: number;
  cambios: { id: number; nombre: string; mueve?: boolean }[];
  sinCambio: { id: number; nombre: string; motivo: string }[];
  mueven?: number;
};
type Respuesta = { aplicado: boolean; resumen: string; plan: Plan; error?: string };
type Destino = "solo_trasporti" | "solo_farmacia" | "ambas" | "quitar";

const BOTONES: { id: Destino; texto: string; clase: string }[] = [
  { id: "solo_trasporti", texto: "Solo Trasporti", clase: "btn-tras" },
  { id: "solo_farmacia", texto: "Solo Farmacia", clase: "btn-farm" },
  { id: "ambas", texto: "En las dos apps", clase: "btn-ambas" },
  { id: "quitar", texto: "Quitar de las apps", clase: "ghost" },
];

// Barra de activación en bloque. Se elige adónde van (una app, las dos o ninguna), se revisa el resumen y se confirma:
// nada cambia hasta pulsar «Confirmar». Estar en las dos apps es una opción normal. En Flota, si algún vehículo pasa de una app
// a otra, hay que marcar además que se entiende que se quita de la que tenía (protege de activaciones accidentales).
// `unico`: se usa dentro de la ficha de una sola persona o vehículo (sin «N seleccionados» ni «Quitar selección»).
export default function BarraActivacion({ entidad, ids, onLimpiar, unico = false }: { entidad: "vehiculos" | "trabajadores"; ids: number[]; onLimpiar: () => void; unico?: boolean }) {
  const router = useRouter();
  const [destino, setDestino] = useState<Destino | null>(null);
  const [entiendo, setEntiendo] = useState(false);
  const [r, setR] = useState<Respuesta | null>(null);
  const [hecho, setHecho] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function llamar(d: Destino, confirmar: boolean) {
    setOcupado(true);
    setError(null);
    try {
      const res = await fetch("/api/activacion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entidad, ids, accion: d, confirmar }) });
      const j = (await res.json().catch(() => ({}))) as Respuesta;
      if (!res.ok) { setError(j.error ?? "No se pudo completar."); return; }
      if (confirmar) { setHecho(j.resumen); setR(null); setDestino(null); setEntiendo(false); onLimpiar(); router.refresh(); } else setR(j);
    } catch {
      setError("No se pudo conectar. Inténtalo de nuevo.");
    } finally {
      setOcupado(false);
    }
  }

  const elegir = (d: Destino) => { setDestino(d); setEntiendo(false); setHecho(null); void llamar(d, false); };
  const requiereEntender = entidad === "vehiculos" && (r?.plan.mueven ?? 0) > 0;

  if (ids.length === 0 && !hecho) return <p className="muted" style={{ margin: 0 }}>Marca la casilla de varios para activarlos o desactivarlos en bloque.</p>;

  return (
    <section className={unico ? "" : "card"} style={{ display: "grid", gap: 10 }} aria-live="polite">
      {hecho && <p className="ok" role="status" style={{ margin: 0 }}>Hecho. {hecho} Queda anotado en Actividad.</p>}
      {ids.length > 0 && (
        <>
          {!unico && <strong>{ids.length} seleccionados</strong>}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {BOTONES.map((b) => (
              <button key={b.id} type="button" className={`${b.clase}${destino === b.id ? " sel" : ""}`} disabled={ocupado} onClick={() => elegir(b.id)}>{b.texto}</button>
            ))}
            {!unico && <button type="button" className="ghost" onClick={() => { setDestino(null); setR(null); onLimpiar(); }}>Quitar selección</button>}
          </div>
        </>
      )}
      {error && <p className="err" role="alert" style={{ margin: 0 }}>{error}</p>}
      {r && destino && (
        <div style={{ display: "grid", gap: 8 }}>
          <p style={{ margin: 0 }}><strong>{r.resumen}</strong></p>
          {requiereEntender && (
            <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <input type="checkbox" checked={entiendo} onChange={(e) => setEntiendo(e.target.checked)} />
              Entiendo que {r.plan.mueven} vehículo(s) se quitan de la app en la que estaban
            </label>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" disabled={ocupado || r.plan.cambios.length === 0 || (requiereEntender && !entiendo)} onClick={() => void llamar(destino, true)}>
              {ocupado ? "Aplicando…" : `Confirmar (${r.plan.cambios.length})`}
            </button>
            <button type="button" className="ghost" disabled={ocupado} onClick={() => { setDestino(null); setR(null); }}>Cancelar</button>
          </div>
        </div>
      )}
    </section>
  );
}
