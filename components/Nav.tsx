"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import Campana from "./Campana";
import { ICONOS } from "./NavIcons";
import ThemeControls from "./ThemeControls";

type Props = { email: string; role: string };
type Item = { href: string; label: string; icono: keyof typeof ICONOS };

const CLAVE_SB = "gmnl-sidebar";
const MOVIL = "(max-width: 900px)";

const leer = (k: string) => {
  try { return localStorage.getItem(k); } catch { return null; }
};
const guardar = (k: string, v: string) => {
  try { localStorage.setItem(k, v); } catch { /* sin almacenamiento: vale solo para esta visita */ }
};

// Menú lateral (escritorio: barra fija que se pliega a iconos; móvil: cajón que se desliza) y barra superior con avisos, tema y usuario.
export default function Nav({ email, role }: Props) {
  const path = usePathname();
  const [plegado, setPlegado] = useState(false); // escritorio: solo iconos
  const [abierto, setAbierto] = useState(false); // móvil: cajón abierto
  const [movil, setMovil] = useState(false);
  const boton = useRef<HTMLButtonElement>(null);
  const lateral = useRef<HTMLElement>(null);

  // Nombre y foto del usuario (si los tiene); mientras tanto se muestra el correo.
  const [yo, setYo] = useState<{ nombre: string | null; avatar: string | null; modo: string | null; tema: string | null; datosPrueba?: boolean } | null>(null);
  useEffect(() => {
    let vivo = true;
    // Una sola consulta cada 2 minutos (se guarda en sessionStorage): navegar entre páginas no repite la petición.
    try {
      const guardado = JSON.parse(sessionStorage.getItem("gmnl-me") ?? "null") as { en: number; v: typeof yo } | null;
      if (guardado && Date.now() - guardado.en < 120_000) { setYo(guardado.v); return; }
    } catch { /* sin almacenamiento: se consulta */ }
    fetch("/api/me", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((j) => {
        if (!vivo || !j) return;
        setYo(j);
        try { sessionStorage.setItem("gmnl-me", JSON.stringify({ en: Date.now(), v: j })); } catch { /* ignorar */ }
      })
      .catch(() => undefined);
    return () => { vivo = false; };
  }, []);

  // Estado guardado del menú y tamaño de pantalla.
  useEffect(() => {
    setPlegado(leer(CLAVE_SB) === "plegado");
    const mq = window.matchMedia(MOVIL);
    const act = () => setMovil(mq.matches);
    act();
    mq.addEventListener("change", act);
    return () => mq.removeEventListener("change", act);
  }, []);

  useEffect(() => {
    const el = document.documentElement;
    if (plegado) el.setAttribute("data-sb", "plegado");
    else el.removeAttribute("data-sb");
  }, [plegado]);

  const cerrar = useCallback((devolverFoco: boolean) => {
    setAbierto(false);
    if (devolverFoco) boton.current?.focus();
  }, []);

  // Al navegar, el cajón se cierra.
  useEffect(() => { setAbierto(false); }, [path]);

  // Esc cierra el cajón; al abrirlo el foco pasa al primer enlace.
  useEffect(() => {
    if (!abierto) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") cerrar(true); };
    document.addEventListener("keydown", onKey);
    lateral.current?.querySelector<HTMLElement>("a")?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [abierto, cerrar]);

  const alternar = () => {
    if (movil) {
      setAbierto((a) => !a);
    } else {
      const nuevo = !plegado;
      setPlegado(nuevo);
      guardar(CLAVE_SB, nuevo ? "plegado" : "abierto");
    }
  };

  const items: Item[] = [
    { href: "/panel", label: "Panel", icono: "panel" },
    { href: "/flota", label: "Flota", icono: "flota" },
    { href: "/modulos/envios", label: "Envíos", icono: "envios" },
    { href: "/modulos/almacen", label: "Almacén", icono: "almacen" },
    { href: "/modulos/facturacion", label: "Facturación", icono: "facturacion" },
    { href: "/aplicaciones", label: "Aplicaciones", icono: "aplicaciones" },
    ...(role !== "lectura" ? [{ href: "/actividad", label: "Actividad", icono: "actividad" } as Item] : []),
    ...(role === "admin"
      ? ([{ href: "/verificacion", label: "Verificación", icono: "verificacion" }, { href: "/trabajadores", label: "Trabajadores", icono: "trabajadores" }, { href: "/propagacion", label: "Propagación", icono: "propagacion" }] as Item[])
      : []),
    { href: "/cuenta", label: "Mi cuenta", icono: "cuenta" },
  ];
  const activo = (href: string) => path === href || path.startsWith(`${href}/`);
  const expandido = movil ? abierto : !plegado;

  return (
    <>
      <header className="top">
        <button
          ref={boton}
          type="button"
          className="ghost sb-boton"
          aria-expanded={expandido}
          aria-controls="menu-lateral"
          aria-label={movil ? (abierto ? "Cerrar el menú" : "Abrir el menú") : plegado ? "Mostrar el menú completo" : "Plegar el menú a iconos"}
          onClick={alternar}
        >
          <span aria-hidden="true">{movil && abierto ? "✕" : "☰"}</span>
        </button>
        <Link href="/panel" className="brand brand-top">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" width={32} height={32} alt="" />
          <strong>GMNL Logística</strong>
        </Link>
        <div className="top-acciones">
          {role !== "lectura" && <Campana />}
          <ThemeControls compacto modoBase={yo?.modo} temaBase={yo?.tema} />
          <Link href="/cuenta" className="menu-yo">
            {yo?.avatar && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={yo.avatar} width={28} height={28} alt="" style={{ borderRadius: "50%", objectFit: "cover" }} />
            )}
            <span className="muted yo-texto">{yo?.nombre ?? email} · {role}</span>
          </Link>
          <form method="post" action="/api/auth/logout">
            <button className="ghost" type="submit">Salir</button>
          </form>
        </div>
      </header>

      {yo?.datosPrueba && (
        <div className="aviso-prueba" role="status">
          <strong>Datos de prueba.</strong> El GPS está en modo de prueba (<code>GPS_PROVIDERS</code> incluye <code>mock</code>): los camiones que ves no son reales.
        </div>
      )}

      {movil && abierto && <div className="sb-fondo" onClick={() => cerrar(false)} aria-hidden="true" />}

      <aside ref={lateral} id="menu-lateral" className={abierto ? "sidebar abierto" : "sidebar"} aria-label="Menú principal">
        <Link href="/panel" className="brand sb-marca" title="GMNL Logística">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" width={40} height={40} alt="" />
          <strong className="sb-texto">GMNL Logística</strong>
        </Link>
        <nav>
          <ul className="sb-lista">
            {items.map((i) => (
              <li key={i.href}>
                <Link
                  href={i.href}
                  className="sb-enlace"
                  title={i.label}
                  aria-label={i.label}
                  aria-current={activo(i.href) ? "page" : undefined}
                >
                  <span className="sb-icono">{ICONOS[i.icono]}</span>
                  <span className="sb-texto">{i.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
    </>
  );
}
