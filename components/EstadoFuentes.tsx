import type { FuenteEstado } from "@/lib/sources";
import { hace } from "@/lib/connection";

const CLASE = { ok: "veh-ok", error: "veh-mal", sin_configurar: "veh-aviso", inactivo: "veh-gris" } as const;
const TEXTO = { ok: "Responde", error: "No responde", sin_configurar: "Falta configurar", inactivo: "No activado" } as const;

// Cómo está cada fuente de datos: si responde, cuánto tarda, cuándo fue su último dato y, si falta algo, qué variable (nunca su valor).
export default function EstadoFuentes({ estados }: { estados: FuenteEstado[] }) {
  return (
    <section className="card" style={{ display: "grid", gap: 8 }}>
      <h2 style={{ margin: 0, fontSize: 16 }}>Conexiones en vivo</h2>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 10 }}>
        {estados.map((f) => (
          <div key={f.id} style={{ border: "1px solid var(--line)", borderRadius: 8, padding: 10, display: "grid", gap: 4 }}>
            <strong>{f.nombre}</strong>
            <span><span className={`veh-badge ${CLASE[f.estado]}`}>{TEXTO[f.estado]}</span></span>
            <span className="muted">{f.detalle}</span>
            {f.latenciaMs !== null && <span className="muted">Tardó {f.latenciaMs} ms</span>}
            <span className="muted">Último dato: {f.ultimoDato ? hace(f.ultimoDato) : "ninguno"}</span>
            {f.faltan.length > 0 && (
              <span>Falta en Vercel: {f.faltan.map((v) => <code key={v} style={{ marginRight: 6 }}>{v}</code>)}</span>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
