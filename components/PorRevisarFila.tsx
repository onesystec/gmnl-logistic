"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Cand = { id: number; nombre: string; motivo: string };
type Props = { id: number; app: string; entidad: "trabajador" | "vehiculo"; titulo: string; detalle: string; motivo: string | null; candidatos: Cand[] };

// Un caso por revisar: lo de la app a la izquierda, las fichas posibles del hub a la derecha y las tres decisiones.
export default function PorRevisarFila({ id, app, entidad, titulo, detalle, motivo, candidatos }: Props) {
  const router = useRouter();
  const [sel, setSel] = useState<number | null>(candidatos.length === 1 ? candidatos[0].id : null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function decidir(accion: "enlazar" | "crear" | "omitir") {
    if (accion === "crear" && !window.confirm(`¿Crear ${entidad === "trabajador" ? "una persona" : "un vehículo"} nuevo a partir de «${titulo}»? Se enlazará con la app.`)) return;
    setOcupado(true); setError(null);
    try {
      const res = await fetch("/api/vinculos/resolver", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ id, accion, localId: sel }) });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) { setError(j.error ?? "No se pudo completar."); return; }
      router.refresh();
    } catch { setError("No se pudo conectar."); } finally { setOcupado(false); }
  }

  return (
    <div className="card" style={{ display: "grid", gap: 10 }}>
      <div className="vinculo-fila">
        <div className="vinculo-lado"><b>En {app === "trasporti" ? "Trasporti" : "Farmacia"}</b>{titulo}<br /><span className="muted" style={{ fontSize: 12 }}>{detalle || "sin más datos"}</span></div>
        <div className="vinculo-flecha muted" aria-hidden="true">↔</div>
        <div className="vinculo-lado">
          <b>{candidatos.length > 1 ? `En el hub (${candidatos.length} posibles)` : "En el hub"}</b>
          {candidatos.length === 0 ? <span className="muted">Ninguna ficha parecida</span> : candidatos.map((c) => (
            <label key={c.id} style={{ flexDirection: "row", alignItems: "center", gap: 6, color: "inherit", fontSize: 14 }}>
              <input type="radio" name={`c${id}`} checked={sel === c.id} onChange={() => setSel(c.id)} /> {c.nombre} <span className="muted" style={{ fontSize: 12 }}>· {c.motivo}</span>
            </label>
          ))}
        </div>
      </div>
      {motivo && <span className="muted" style={{ fontSize: 13 }}>{motivo}</span>}
      {error && <span className="err" role="alert">{error}</span>}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button type="button" disabled={ocupado || sel === null} onClick={() => void decidir("enlazar")}>{candidatos.length > 1 ? "Elegir ficha" : "Enlazar con esta ficha"}</button>
        <button type="button" className="ghost" disabled={ocupado} onClick={() => void decidir("crear")}>Crear {entidad === "trabajador" ? "persona" : "vehículo"} nuevo</button>
        <button type="button" className="ghost" disabled={ocupado} onClick={() => void decidir("omitir")}>Omitir</button>
      </div>
    </div>
  );
}
