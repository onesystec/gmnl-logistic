"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Pestana } from "@/lib/menu";

// Pestañas de Integraciones (Verificación, Propagación, Actividad), arriba y compactas, como en las apps integradas.
export default function PestanasIntegraciones({ pestanas }: { pestanas: Pestana[] }) {
  const path = usePathname();
  if (pestanas.length < 2) return null;
  return (
    <nav className="pestanas-sup" aria-label="Integraciones">
      {pestanas.map((p) => {
        const on = path === p.href || path.startsWith(`${p.href}/`);
        return (
          <Link key={p.href} href={p.href} className={on ? "on" : undefined} aria-current={on ? "page" : undefined}>
            {p.label}
          </Link>
        );
      })}
    </nav>
  );
}
