import Link from "next/link";

// Pestañas de Trabajadores: Personal y Cumpleaños y reconocimientos.
export default function TrabajadoresTabs({ active }: { active: "personal" | "cumpleanos" }) {
  return (
    <div className="tabs" role="navigation" aria-label="Trabajadores">
      <Link href="/trabajadores" aria-current={active === "personal" ? "page" : undefined}>Personal</Link>
      <Link href="/trabajadores/cumpleanos" aria-current={active === "cumpleanos" ? "page" : undefined}>🎂 Cumpleaños y reconocimientos</Link>
    </div>
  );
}
