import Link from "next/link";

// Pestañas de Flota: Lista de vehículos y Mapa en vivo.
export default function FlotaTabs({ active }: { active: "lista" | "mapa" | "km" }) {
  return (
    <div className="tabs" role="navigation" aria-label="Flota">
      <Link href="/flota" aria-current={active === "lista" ? "page" : undefined}>Lista</Link>
      <Link href="/flota/mapa" aria-current={active === "mapa" ? "page" : undefined}>Mapa</Link>
      <Link href="/flota/km" aria-current={active === "km" ? "page" : undefined}>Kilómetros</Link>
    </div>
  );
}
