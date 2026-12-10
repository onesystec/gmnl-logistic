// Documentos en una sola línea corta: si no hay ninguno, un solo aviso «Sin documentos»; si no, una pastilla pequeña
// por documento (verde = vigente, ámbar = vence o vencido, rojo = falta). El detalle completo va en el «title».
type Chip = { tipo: string; clase: string; texto: string; titulo: string };

const abreviar = (texto: string) => {
  const base = texto.split(":")[0].replace("✓", "").trim();
  const palabras = base.split(/[\s.]+/).filter(Boolean);
  return palabras.length > 1 ? palabras.map((w) => w[0]).join("").toUpperCase().slice(0, 3) : base.slice(0, 3);
};

export default function DocsMini({ docs }: { docs: Chip[] }) {
  if (docs.length === 0) return null;
  const faltan = docs.filter((d) => /falta/i.test(d.texto));
  if (faltan.length === docs.length) {
    return <span className="veh-badge veh-mal docs-todos" title={docs.map((d) => d.titulo).join("\n")}>Sin documentos ({docs.length})</span>;
  }
  const resumen = `${docs.length - faltan.length}/${docs.length} documentos`;
  return (
    <span className="docs-mini" title={docs.map((d) => d.titulo).join("\n")} aria-label={`${resumen}. ${docs.map((d) => d.titulo).join(". ")}`}>
      {docs.map((d) => <span key={d.tipo} className={`doc-pill ${d.clase}`}>{abreviar(d.texto)}</span>)}
    </span>
  );
}
