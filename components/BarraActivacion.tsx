"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Plan = {
  total: number;
  cambios: { id: number; nombre: string }[];
  sinCambio: { id: number; nombre: string; motivo: string }[];
  conflictos: { id: number; nombre: string; motivo: string }[];
};
type Respuesta = { aplicado: boolean; resumen: string; plan: Plan; error?: string };
type Accion = "activar_trasporti" | "activar_farmacia" | "desactivar";

const TEXTO: Record<Accion, string> = { activar_trasporti: "Activar para Trasporti", activar_farmacia: "Activar para Farmacia", desactivar: "Desactivar (de las dos)" };

// Barra de activación en bloque: elige una acción, revisa el resumen y confirma. Nada se cambia hasta pulsar «Confirmar».
export default function BarraActivacion({ entidad, ids, onLimpiar }: { entidad: "vehiculos" | "trabajadores"; ids: number[]; onLimpiar: () => void }) {
  const router = useRouter();
  const [accion, setAccion] = useState<Accion | null>(null);
  const [permitir, setPermitir] = useState(false);
  const [r, setR] = useState<Respuesta | null>(null);
  const [hecho, setHecho] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  async function llamar(a: Accion, confirmar: boolean, permitirAmbas: boolean) {
    setOcupado(true);
    setError(null);
    try {
      const res = await fetch("/api/activacion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entidad, ids, accion: a, permitirAmbas, confirmar }) });
      const j = (await res.json().catch(() => ({}))) as Respuesta;
      if (!res.ok) { setError(j.error ?? "No se pudo completar."); return; }
      if (confirmar) { setHecho(j.resumen); setR(null); setAccion(null); setPermitir(false); onLimpiar(); router.refresh(); } else setR(j);
    } catch {
      setError("No se pudo conectar. Inténtalo de nuevo.");
    } finally {
      setOcupado(false);
    }
  }

  const elegir = (a: Accion) => { setAccion(a); setPermitir(false); setHecho(null); void llamar(a, false, false); };
  const cambiarPermitir = (v: boolean) => { setPermitir(v); if (accion) void llamar(accion, false, v); };

  if (ids.length === 0 && !hecho) return <p className="muted" style={{ margin: 0 }}>Marca la casilla de varios para activarlos o desactivarlos en bloque.</p>;

  return (
    <section className="card" style={{ display: "grid", gap: 10 }} aria-live="polite">
      {hecho && <p className="ok" role="status" style={{ margin: 0 }}>Hecho. {hecho} Queda anotado en Actividad.</p>}
      {ids.length > 0 && (
        <>
          <strong>{ids.length} seleccionados</strong>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            {(Object.keys(TEXTO) as Accion[]).map((a) => (
              <button key={a} type="button" className={accion === a ? "" : "ghost"} disabled={ocupado} onClick={() => elegir(a)}>{TEXTO[a]}</button>
            ))}
            <button type="button" className="ghost" onClick={() => { setAccion(null); setR(null); onLimpiar(); }}>Quitar selección</button>
          </div>
        </>
      )}
      {error && <p className="err" role="alert" style={{ margin: 0 }}>{error}</p>}
      {r && accion && (
        <div style={{ display: "grid", gap: 8 }}>
          <p style={{ margin: 0 }}><strong>{r.resumen}</strong></p>
          {r.plan.conflictos.length > 0 && (
            <div>
              <p className="err" style={{ margin: 0 }}>Cuidado: estos ya están activos en la otra app y no se tocarán, para que no se crucen datos:</p>
              <ul style={{ margin: "4px 0 0" }}>{r.plan.conflictos.slice(0, 8).map((c) => <li key={c.id}>{c.nombre} — {c.motivo}</li>)}{r.plan.conflictos.length > 8 && <li>… y {r.plan.conflictos.length - 8} más</li>}</ul>
              <label style={{ flexDirection: "row", alignItems: "center", gap: 8, marginTop: 6 }}>
                <input type="checkbox" checked={permitir} onChange={(e) => cambiarPermitir(e.target.checked)} />
                Es una decisión mía: dejarlos activos en las DOS apps (queda anotado como excepción)
              </label>
            </div>
          )}
          <div style={{ display: "flex", gap: 8 }}>
            <button type="button" disabled={ocupado || r.plan.cambios.length === 0} onClick={() => void llamar(accion, true, permitir)}>
              {ocupado ? "Aplicando…" : `Confirmar (${r.plan.cambios.length})`}
            </button>
            <button type="button" className="ghost" disabled={ocupado} onClick={() => { setAccion(null); setR(null); }}>Cancelar</button>
          </div>
        </div>
      )}
    </section>
  );
}
