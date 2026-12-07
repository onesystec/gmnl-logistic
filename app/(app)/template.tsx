// Cada vez que se cambia de pantalla, el contenido entra con un fundido corto (ver .entrada en globals.css).
export default function Plantilla({ children }: { children: React.ReactNode }) {
  return <div className="entrada">{children}</div>;
}
