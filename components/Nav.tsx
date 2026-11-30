"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type Props = { email: string; role: string };

// Cabecera común con logo y menú. En pantallas pequeñas el menú se abre con un botón.
export default function Nav({ email, role }: Props) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  const links = [
    { href: "/panel", label: "Panel" },
    { href: "/flota", label: "Flota" },
    { href: "/modulos/envios", label: "Envíos" },
    { href: "/modulos/almacen", label: "Almacén" },
    { href: "/modulos/facturacion", label: "Facturación" },
    { href: "/aplicaciones", label: "Aplicaciones" },
    { href: "/cuenta", label: "Mi cuenta" },
    ...(role === "admin" ? [{ href: "/trabajadores", label: "Trabajadores" }] : []),
  ];

  return (
    <header className="top">
      <Link href="/" className="brand" onClick={() => setOpen(false)}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" width={36} height={36} alt="" />
        <strong>GMNL Logística</strong>
      </Link>
      <button
        type="button"
        className="ghost menu-btn"
        aria-expanded={open}
        aria-controls="menu-principal"
        onClick={() => setOpen((o) => !o)}
      >
        {open ? "✕ Cerrar" : "☰ Menú"}
      </button>
      <nav id="menu-principal" className={open ? "menu open" : "menu"} aria-label="Principal">
        {links.map((l) => (
          <Link
            key={l.href}
            href={l.href}
            aria-current={path === l.href || (l.href !== "/" && path.startsWith(`${l.href}/`)) ? "page" : undefined}
            onClick={() => setOpen(false)}
          >
            {l.label}
          </Link>
        ))}
        <form method="post" action="/api/auth/logout" className="menu-user">
          <span className="muted">{email} · {role}</span>
          <button className="ghost" type="submit">Salir</button>
        </form>
      </nav>
    </header>
  );
}
