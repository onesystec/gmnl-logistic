// Barras simples de km por día (SVG, sin librerías). `datos` trae todos los días del rango, con 0 donde no hay dato.
export default function KmGrafico({ datos }: { datos: { dia: string; km: number }[] }) {
  const max = Math.max(1, ...datos.map((d) => d.km));
  const W = 600, H = 120, ancho = W / Math.max(1, datos.length);
  return (
    <svg viewBox={`0 0 ${W} ${H + 18}`} role="img" aria-label="Km por día" style={{ width: "100%", maxHeight: 180 }}>
      {datos.map((d, i) => {
        const h = (d.km / max) * H;
        return <rect key={d.dia} x={i * ancho + 1} y={H - h} width={Math.max(1, ancho - 2)} height={h} fill="var(--primary, #0b2a4a)" rx={2}><title>{`${d.dia}: ${d.km} km`}</title></rect>;
      })}
      <text x={0} y={H + 14} fontSize={10} fill="currentColor">{datos[0]?.dia}</text>
      <text x={W} y={H + 14} fontSize={10} fill="currentColor" textAnchor="end">{datos.at(-1)?.dia} · máx {Math.round(max)} km</text>
    </svg>
  );
}
