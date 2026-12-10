// Documentos de una persona en la lista: solo lo que falta o hay que revisar, numerado y uno debajo de otro.
// Si está todo en regla, una sola marca «Completos».
type Chip = { tipo: string; clase: string; texto: string; titulo: string };

const MAX = 3;

export default function DocsFaltan({ docs }: { docs: Chip[] }) {
  const problemas = docs.filter((d) => d.clase === "veh-mal" || d.clase === "veh-aviso");
  if (docs.length > 0 && problemas.length === 0) return <span className="docs-ok">✓ Completos</span>;
  const ver = problemas.slice(0, MAX);
  return (
    <ol className="docs-faltan" title={problemas.map((d) => d.titulo).join("\n")}>
      {ver.map((d, i) => {
        const nombre = d.titulo.split(":")[0];
        const estado = d.clase === "veh-mal" ? "falta" : (d.texto.split(":")[1] ?? "revisar").trim();
        return (
          <li key={d.tipo} className={d.clase === "veh-mal" ? "df-mal" : "df-aviso"}>
            <span className="docs-faltan-n">{i + 1}</span>
            <span className="docs-faltan-nombre">{nombre}</span>
            <span className="docs-faltan-estado">{estado}</span>
          </li>
        );
      })}
      {problemas.length > MAX && <li className="docs-faltan-mas">y {problemas.length - MAX} más</li>}
    </ol>
  );
}
