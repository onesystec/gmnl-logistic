import type { TrasportiData } from "@/lib/trasporti";

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" }) : "—";

const th: React.CSSProperties = { textAlign: "left", padding: "6px 8px", borderBottom: "1px solid var(--line)", whiteSpace: "nowrap" };
const td: React.CSSProperties = { padding: "6px 8px", borderBottom: "1px solid var(--line)" };

// Servicios y choferes leídos de Trasporti (solo lectura).
export default function EnviosData({ data }: { data: TrasportiData }) {
  const activos = data.choferes.filter((c) => c.activo);
  return (
    <>
      <section className="card" style={{ overflowX: "auto" }}>
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Servicios ({data.servicios.length})</h2>
        <p className="muted" style={{ marginTop: 0 }}>Del {fmt(data.desde)} al {fmt(data.hasta)}. Fuente: ONE DRIVER Express.</p>
        {data.servicios.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>No hay servicios en este periodo.</p>
        ) : (
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <thead>
              <tr>
                <th style={th}>Servicio</th><th style={th}>Chofer</th><th style={th}>Vehículo</th>
                <th style={th}>Desde</th><th style={th}>Hasta</th><th style={th}>Estado</th>
              </tr>
            </thead>
            <tbody>
              {data.servicios.map((s) => (
                <tr key={String(s.servicioId)}>
                  <td style={td}>{String(s.servicioId)}</td>
                  <td style={td}>{s.chofer ?? "—"}</td>
                  <td style={td}>{s.placaFinal && s.placaFinal !== s.placa ? `${s.placa ?? "—"} → ${s.placaFinal}` : s.placa ?? "—"}</td>
                  <td style={td}>{fmt(s.desde)}</td>
                  <td style={td}>{fmt(s.hasta)}</td>
                  <td style={td}>{s.estado}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="card" style={{ overflowX: "auto" }}>
        <h2 style={{ marginTop: 0, fontSize: 16 }}>Choferes activos ({activos.length})</h2>
        {activos.length === 0 ? (
          <p className="muted" style={{ margin: 0 }}>No hay choferes activos.</p>
        ) : (
          <table style={{ borderCollapse: "collapse", width: "100%" }}>
            <thead>
              <tr><th style={th}>Nombre</th><th style={th}>Teléfono</th><th style={th}>Vehículo habitual</th></tr>
            </thead>
            <tbody>
              {activos.map((c) => (
                <tr key={String(c.id)}>
                  <td style={td}>{c.nombre}</td>
                  <td style={td}>{c.telefono ?? "—"}</td>
                  <td style={td}>{c.vehiculoHabitual ?? "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>
    </>
  );
}
