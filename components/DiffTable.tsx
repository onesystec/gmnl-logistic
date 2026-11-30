import { diff } from "@/lib/events";

const mostrar = (v: unknown) => (v === undefined ? "—" : typeof v === "string" ? v : JSON.stringify(v));

// Qué campos cambiaron, con su valor antes y después.
export default function DiffTable({ antes, despues }: { antes: Record<string, unknown> | null; despues: Record<string, unknown> | null }) {
  const cambios = diff(antes, despues);
  if (cambios.length === 0) return <p className="muted" style={{ margin: 0 }}>No hay datos de antes y después en este aviso.</p>;
  const th: React.CSSProperties = { textAlign: "left", padding: "6px 8px", borderBottom: "1px solid var(--line)" };
  const td: React.CSSProperties = { padding: "6px 8px", borderBottom: "1px solid var(--line)", verticalAlign: "top", wordBreak: "break-word" };
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ borderCollapse: "collapse", width: "100%" }}>
        <thead><tr><th style={th}>Campo</th><th style={th}>Antes</th><th style={th}>Después</th></tr></thead>
        <tbody>
          {cambios.map((c) => (
            <tr key={c.campo}>
              <td style={td}><strong>{c.campo}</strong></td>
              <td style={{ ...td, color: "var(--bad)" }}>{mostrar(c.antes)}</td>
              <td style={{ ...td, color: "var(--ok)" }}>{mostrar(c.despues)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
