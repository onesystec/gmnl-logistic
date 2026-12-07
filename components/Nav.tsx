"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import Campana from "./Campana";
import { ICONOS } from "./NavIcons";
import Configuracion from "./Configuracion";
import { Icono } from "./Iconos";
import { itemsMenu } from "@/lib/menu";

type Props = { email: string; role: string };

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

  const items = itemsMenu(role);
  const activo = (href: string) => path === href || path.startsWith(`${href}/`);
  const expandido = movil ? abierto : !plegado;
  // El aviso de GPS de prueba solo donde se ve el GPS, para no quitar espacio a las demás pantallas.
  const conGps = path === "/" || activo("/panel") || activo("/flota");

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
          <Icono name={movil && abierto ? "cerrar" : "menu"} size={22} />
        </button>
        <div className="marca-campana">
          <Link href="/panel" className="brand brand-top">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" width={32} height={32} alt="" />
            <strong>GMNL Logística</strong>
          </Link>
          {role !== "lectura" && <Campana />}
        </div>
      </header>

      {yo?.datosPrueba && conGps && (
        <div className="aviso-prueba" role="status">
          <strong>Datos de prueba.</strong> El GPS está en modo de prueba (<code>GPS_PROVIDERS</code> incluye <code>mock</code>): los camiones que ves no son reales.
        </div>
      )}

      {movil && abierto && <div className="sb-fondo" onClick={() => cerrar(false)} aria-hidden="true" />}

      <aside ref={lateral} id="menu-lateral" className={abierto ? "sidebar abierto" : "sidebar"} aria-label="Menú principal">
        <div className="sb-cabeza">
          <Link href="/panel" className="brand sb-marca" title="GMNL Logística">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" width={36} height={36} alt="" />
            <strong className="sb-texto">GMNL Logística</strong>
          </Link>
          {!movil && (
            <button
              type="button"
              className="ghost icono-btn sb-plegar"
              aria-expanded={!plegado}
              aria-controls="menu-lateral"
              aria-label={plegado ? "Desplegar el menú" : "Plegar el menú"}
              title={plegado ? "Desplegar el menú" : "Plegar el menú"}
              onClick={alternar}
            >
              <Icono name="plegar" size={18} />
            </button>
          )}
        </div>
        <nav>
          <ul className="sb-lista">
            {items.map((i) => (
              <li key={i.href}>
                <Link
                  href={i.href}
                  className="sb-enlace"
                  title={i.label}
                  aria-label={i.label}
                  aria-current={(i.match ? i.match.some(activo) : activo(i.href)) ? "page" : undefined}
                >
                  <span className="sb-icono">{ICONOS[i.icono as keyof typeof ICONOS]}</span>
                  <span className="sb-texto">{i.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <Link href="/cuenta" className="sb-yo" title={`${yo?.nombre ?? email} · ${role}`}>
          {yo?.avatar ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={yo.avatar} width={30} height={30} alt="" />
          ) : (
            <span className="sb-yo-ini" aria-hidden="true"><Icono name="persona" size={18} /></span>
          )}
          <span className="sb-texto sb-yo-texto"><span>{yo?.nombre ?? email}</span><small className="muted">{role}</small></span>
        </Link>
        <div className="sb-pie">
          {role !== "lectura" && <Campana />}
          <Configuracion modoBase={yo?.modo} temaBase={yo?.tema} lateral />
          <form method="post" action="/api/auth/logout" className="sb-salir">
            <button type="submit" className="ghost icono-btn" aria-label="Salir" title="Salir"><Icono name="salir" size={20} /></button>
          </form>
        </div>
      </aside>
    </>
  );
}
