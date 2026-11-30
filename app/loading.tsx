// Esqueleto que se ve al instante al navegar, mientras la página nueva termina de cargar: así cada clic da respuesta enseguida.
export default function Cargando() {
  return (
    <>
      <aside className="sidebar sb-esqueleto" aria-hidden="true">
        <div className="sb-marca" />
        <div className="sb-lista">
          {Array.from({ length: 8 }).map((_, i) => <div key={i} className="esq esq-enlace" />)}
        </div>
      </aside>
      <header className="top" aria-hidden="true">
        <div className="esq" style={{ width: 44, height: 40 }} />
        <div className="esq" style={{ width: 160, height: 18, marginLeft: "auto" }} />
      </header>
      <main style={{ padding: 16, display: "grid", gap: 16, maxWidth: 960 }} role="status" aria-label="Cargando">
        <div className="esq" style={{ width: 220, height: 28 }} />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="esq" style={{ height: 80 }} />)}
        </div>
        <div className="esq" style={{ height: 160 }} />
      </main>
    </>
  );
}
