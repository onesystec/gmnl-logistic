// Esqueleto que se ve al instante al navegar mientras llega la pantalla nueva. El menú no cambia: solo se sustituye el contenido.
export default function Cargando() {
  return (
    <main style={{ padding: 16, display: "grid", gap: 16, maxWidth: 960 }} role="status" aria-label="Cargando">
      <div className="esq" style={{ width: 220, height: 28 }} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
        {Array.from({ length: 4 }).map((_, i) => <div key={i} className="esq" style={{ height: 80 }} />)}
      </div>
      <div className="esq" style={{ height: 160 }} />
    </main>
  );
}
