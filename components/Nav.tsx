"use client";

import Link from "next/link";
import Campana from "./Campana";
import ThemeControls from "./ThemeControls";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";

type Props = { email: string; role: string };

// Cabecera común con logo y menú. En pantallas pequeñas el menú se abre con un botón.
export default function Nav({ email, role }: Props) {
  const [open, setOpen] = useState(false);
  const path = usePathname();
  // Nombre y foto del usuario (si los tiene); mientras tanto se muestra el correo.
  const [yo, setYo] = useState<{ nombre: string | null; avatar: string | null; modo: string | null; tema: string | null } | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch("/api/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => { if (vivo && j) setYo(j); })
      .catch(() => undefined);
    return () => { vivo = false; };
  }, [path]);
  const links = [
    { href: "/panel", label: "Panel" },
    { href: "/flota", label: "Flota" },
    { href: "/modulos/envios", label: "Envíos" },
    { href: "/modulos/almacen", label: "Almacén" },
    { href: "/modulos/facturacion", label: "Facturación" },
    { href: "/aplicaciones", label: "Aplicaciones" },
    { href: "/cuenta", label: "Mi cuenta" },
    ...(role === "admin" ? [{ href: "/trabajadores", label: "Trabajadores" }, { href: "/propagacion", label: "Propagación" }] : []),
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
        {role !== "lectura" && <Campana />}
        <ThemeControls compacto modoBase={yo?.modo} temaBase={yo?.tema} />
        <form method="post" action="/api/auth/logout" className="menu-user">
          <Link href="/cuenta" className="menu-yo" onClick={() => setOpen(false)}>
            {yo?.avatar && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={yo.avatar} width={28} height={28} alt="" style={{ borderRadius: "50%", objectFit: "cover" }} />
            )}
            <span className="muted">{yo?.nombre ?? email} · {role}</span>
          </Link>
          <button className="ghost" type="submit">Salir</button>
        </form>
      </nav>
    </header>
  );
}
