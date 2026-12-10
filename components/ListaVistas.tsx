"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import BarraActivacion from "./BarraActivacion";
import BotonBorrar from "./BotonBorrar";
import { Icono, Vacio } from "./Iconos";
import { agruparPorVencimiento, comparar, isVista, VISTAS, VISTA_TEXTO, type VistaId } from "@/lib/vistas";

export type ItemBase = { id: number; href: string; texto: string; proximo: number | null; apps: string[] };
export type Filtro<T> = { id: string; etiqueta: string; opciones: { valor: string; texto: string }[]; coincide: (item: T, valor: string) => boolean };
export type Orden<T> = { id: string; texto: string; clave: (item: T) => string | number | null };
export type Columna<T> = { id: string; titulo: string; celda: (item: T) => ReactNode; ancho?: string }; // ancho: «22%», «120px»… (si no, se reparte igual)
export type GrupoItems<T> = { id: string; titulo: string; items: T[]; tono?: string };
export type Agrupacion<T> = { id: string; texto: string; grupos: (items: T[]) => GrupoItems<T>[] };
type Destino = "solo_trasporti" | "solo_farmacia" | "ambas" | "quitar";
// Acciones del menú ⋯: enlace (ver, editar, llamar…), cambio de app (con resumen y confirmación) o borrar/archivar.
export type AccionMenu =
  | { tipo: "enlace"; etiqueta: string; href: string; icono?: string; nueva?: boolean }
  | { tipo: "app"; etiqueta: string; destino: Destino; icono?: string }
  | { tipo: "titulo"; etiqueta: string }
  | { tipo?: "borrar"; accion: string; etiqueta: string; mensaje: string; escribir?: string; peligro?: boolean };

type Props<T extends ItemBase> = {
  items: T[]; entidad: "vehiculos" | "trabajadores"; clave: string; puedeActivar: boolean;
  placeholder: string; vacioIcono: string; vacioTexto: string; vacioFiltrado: string; etiquetaSel: (item: T) => string;
  filtros: Filtro<T>[]; ordenes: Orden<T>[]; columnas: Columna<T>[]; menu: (item: T) => AccionMenu[];
  tarjeta: (item: T) => ReactNode; cuadro: (item: T) => ReactNode;
  agrupaciones: Agrupacion<T>[]; // la primera es la de por defecto
  vistaRapida?: (item: T) => ReactNode; // panel lateral con la foto y lo principal
  nombrePlural?: string;
};

const ICONO_VISTA: Record<VistaId, string> = { tarjetas: "vista_tarjetas", cuadricula: "vista_cuadricula", lista: "vista_lista", vencimiento: "vista_vencimiento" };

// Lista con cuatro vistas (lista, tarjetas, cuadrícula y por vencimiento), agrupación, orden, filtros, vista rápida
// y menú de acciones. La vista y la agrupación elegidas se guardan en el navegador.
export default function ListaVistas<T extends ItemBase>(p: Props<T>) {
  const router = useRouter();
  const [vista, setVista] = useState<VistaId>("lista");
  const [agr, setAgr] = useState(p.agrupaciones[0]?.id ?? "ninguna");
  const [q, setQ] = useState("");
  const [valores, setValores] = useState<Record<string, string>>({});
  const [orden, setOrden] = useState("");
  const [sel, setSel] = useState<number[]>([]);
  const [menu, setMenu] = useState<{ id: number; x: number; y: number; arriba: boolean } | null>(null);
  const [rapida, setRapida] = useState<number | null>(null);
  const [verFiltros, setVerFiltros] = useState(false);
  const [plegados, setPlegados] = useState<string[]>([]);
  const [aviso, setAviso] = useState<string | null>(null);

  useEffect(() => {
    try {
      const v = localStorage.getItem(`gmnl-vista-${p.clave}`); if (isVista(v)) setVista(v);
      const a = localStorage.getItem(`gmnl-agrupar-${p.clave}`); if (a && (a === "ninguna" || p.agrupaciones.some((x) => x.id === a))) setAgr(a);
    } catch { /* sin almacenamiento */ }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.clave]);
  const guardar = (k: string, v: string) => { try { localStorage.setItem(`gmnl-${k}-${p.clave}`, v); } catch { /* vale solo para esta visita */ } };
  const elegirVista = (v: VistaId) => { setVista(v); guardar("vista", v); };
  const elegirAgr = (a: string) => { setAgr(a); guardar("agrupar", a); setPlegados([]); };

  // El menú ⋯ se cierra al tocar fuera, al desplazar la página o con Escape.
  useEffect(() => {
    if (!menu) return;
    const cerrar = () => setMenu(null);
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") cerrar(); };
    document.addEventListener("click", cerrar);
    window.addEventListener("scroll", cerrar, true);
    window.addEventListener("resize", cerrar);
    document.addEventListener("keydown", tecla);
    return () => { document.removeEventListener("click", cerrar); window.removeEventListener("scroll", cerrar, true); window.removeEventListener("resize", cerrar); document.removeEventListener("keydown", tecla); };
  }, [menu]);
  useEffect(() => {
    if (rapida === null) return;
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") setRapida(null); };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [rapida]);

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase().replace(/\s+/g, "");
    let r = p.items.filter((i) => !needle || i.texto.toLowerCase().replace(/\s+/g, "").includes(needle));
    for (const f of p.filtros) { const v = valores[f.id]; if (v) r = r.filter((i) => f.coincide(i, v)); }
    const o = p.ordenes.find((x) => x.id === orden);
    if (o) r = [...r].sort((a, b) => comparar(o.clave(a), o.clave(b)));
    return r;
  }, [p.items, p.filtros, p.ordenes, q, valores, orden]);

  const activos = Object.values(valores).filter(Boolean).length;
  const agrupacion = p.agrupaciones.find((a) => a.id === agr);
  const grupos: GrupoItems<T>[] = (agrupacion ? agrupacion.grupos(shown) : [{ id: "todos", titulo: "", items: shown }]).filter((g) => g.items.length > 0);
  const conTitulos = !!agrupacion;
  const plegar = (id: string) => setPlegados((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));
  const marcar = (id: number, on: boolean) => setSel((s) => (on ? [...s, id] : s.filter((x) => x !== id)));

  async function cambiarApp(i: T, destino: Destino, etiqueta: string) {
    setMenu(null);
    const llamar = async (confirmar: boolean) => {
      const r = await fetch("/api/activacion", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entidad: p.entidad, ids: [i.id], accion: destino, confirmar }) });
      const j = (await r.json().catch(() => ({}))) as { resumen?: string; error?: string; plan?: { cambios: unknown[] } };
      if (!r.ok) throw new Error(j.error ?? "No se pudo completar.");
      return j;
    };
    try {
      const prev = await llamar(false);
      if (!prev.plan?.cambios.length) { setAviso(`${p.etiquetaSel(i)}: no hay nada que cambiar. ${prev.resumen ?? ""}`); return; }
      if (!window.confirm(`${etiqueta} · ${p.etiquetaSel(i)}\n\n${prev.resumen ?? ""}\n\n¿Confirmar?`)) return;
      const hecho = await llamar(true);
      setAviso(`Hecho. ${hecho.resumen ?? ""} Queda anotado en Actividad.`);
      router.refresh();
    } catch (e) {
      setAviso(e instanceof Error ? e.message : "No se pudo completar.");
    }
  }

  const casilla = (i: T, clase = "veh-casilla") => p.puedeActivar && (
    <input type="checkbox" className={clase} aria-label={`Seleccionar ${p.etiquetaSel(i)}`} checked={sel.includes(i.id)}
      onClick={(e) => e.stopPropagation()} onChange={(e) => marcar(i.id, e.target.checked)} />
  );
  const abrirMenu = (e: React.MouseEvent<HTMLButtonElement>, i: T) => {
    e.preventDefault(); e.stopPropagation();
    if (menu?.id === i.id) { setMenu(null); return; }
    const r = e.currentTarget.getBoundingClientRect();
    const arriba = r.bottom + 360 > window.innerHeight && r.top > 360;
    setMenu({ id: i.id, x: Math.max(8, window.innerWidth - r.right), y: arriba ? window.innerHeight - r.top + 4 : r.bottom + 4, arriba });
  };
  const botones = (i: T, clase = "lv-acc") => (
    <span className={clase} onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}>
      {p.vistaRapida && (
        <button type="button" className="lv-icono" title="Vista rápida" aria-label={`Vista rápida de ${p.etiquetaSel(i)}`} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setMenu(null); setRapida(i.id); }}>
          <Icono name="ojo" size={16} />
        </button>
      )}
      <button type="button" className="lv-icono" title="Más acciones" aria-label={`Más acciones de ${p.etiquetaSel(i)}`} aria-expanded={menu?.id === i.id} onClick={(e) => abrirMenu(e, i)}>
        <Icono name="puntos" size={18} />
      </button>
    </span>
  );
  const envolver = (i: T, clase: string, hijo: ReactNode) => (
    <Link key={i.id} href={i.href} className={clase} style={{ position: "relative" }}>
      {casilla(i)}{botones(i, "lv-acc lv-acc-flota")}{hijo}
    </Link>
  );
  const itemMenu = menu ? p.items.find((i) => i.id === menu.id) : undefined;
  const itemRapida = rapida !== null ? p.items.find((i) => i.id === rapida) : undefined;

  const cabGrupo = (g: GrupoItems<T>) => conTitulos && (
    <button type="button" className={`lv-grupo-tit ${g.tono ?? ""}`} aria-expanded={!plegados.includes(g.id)} onClick={() => plegar(g.id)}>
      <Icono name="flecha" size={14} className="lv-grupo-flecha" /> {g.titulo} <span className="lv-grupo-n">{g.items.length}</span>
    </button>
  );
  const enGrupos = (render: (g: GrupoItems<T>) => ReactNode) => (
    <div className="lv-grupos">{grupos.map((g) => <section key={g.id}>{cabGrupo(g)}{!plegados.includes(g.id) && render(g)}</section>)}</div>
  );

  return (
    <>
      <div className="lv-barra">
        <div className="lv-fila">
          <label className="lv-buscar-caja">
            <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-4-4" /></svg>
            <input type="search" className="lv-buscar" placeholder={p.placeholder} aria-label={p.placeholder} value={q} onChange={(e) => setQ(e.target.value)} />
          </label>
          <button type="button" className={`ghost lv-btn${activos > 0 ? " lv-activo" : ""}`} aria-expanded={verFiltros} onClick={() => setVerFiltros(!verFiltros)}>
            <Icono name="filtro" size={16} /> Filtros{activos > 0 && <span className="lv-n">{activos}</span>}
          </button>
          <select className="lv-orden" value={agr} onChange={(e) => elegirAgr(e.target.value)} aria-label="Agrupar por">
            {p.agrupaciones.map((a) => <option key={a.id} value={a.id}>Agrupar: {a.texto}</option>)}
            <option value="ninguna">Sin agrupar</option>
          </select>
          <select className="lv-orden" value={orden} onChange={(e) => setOrden(e.target.value)} aria-label="Ordenar por">
            <option value="">Ordenar</option>
            {p.ordenes.map((o) => <option key={o.id} value={o.id}>Por {o.texto}</option>)}
          </select>
          <div className="lv-vistas" role="group" aria-label="Vista">
            {VISTAS.map((v) => (
              <button key={v} type="button" className="ghost" aria-pressed={vista === v} title={VISTA_TEXTO[v]} aria-label={`Vista ${VISTA_TEXTO[v]}`} onClick={() => elegirVista(v)}>
                <Icono name={ICONO_VISTA[v]} size={17} />
              </button>
            ))}
          </div>
        </div>
        {verFiltros && (
          <div className="lv-filtros">
            {p.filtros.map((f) => (
              <select key={f.id} value={valores[f.id] ?? ""} onChange={(e) => setValores({ ...valores, [f.id]: e.target.value })} aria-label={f.etiqueta} className={valores[f.id] ? "lv-sel-activo" : ""}>
                <option value="">{f.etiqueta}</option>
                {f.opciones.map((o) => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
              </select>
            ))}
            {activos > 0 && <button type="button" className="ghost lv-btn" onClick={() => setValores({})}>Limpiar</button>}
          </div>
        )}
        <div className="lv-info">
          {p.puedeActivar && (
            <label className="lv-todos">
              <input type="checkbox" checked={shown.length > 0 && shown.every((i) => sel.includes(i.id))} onChange={(e) => setSel(e.target.checked ? [...new Set([...sel, ...shown.map((i) => i.id)])] : sel.filter((id) => !shown.some((i) => i.id === id)))} />
              Seleccionar todos
            </label>
          )}
          <span className="muted">{shown.length === p.items.length ? `${p.items.length} ${p.nombrePlural ?? ""}` : `${shown.length} de ${p.items.length} ${p.nombrePlural ?? ""}`} · {VISTA_TEXTO[vista]}</span>
        </div>
        {aviso && <p className="lv-aviso" role="status">{aviso} <button type="button" className="lv-icono" aria-label="Cerrar aviso" onClick={() => setAviso(null)}><Icono name="cerrar" size={14} /></button></p>}
        {p.puedeActivar && sel.length > 0 && <BarraActivacion entidad={p.entidad} ids={sel} onLimpiar={() => setSel([])} />}
      </div>

      {shown.length === 0 ? (
        <Vacio icono={p.vacioIcono}>{p.items.length === 0 ? p.vacioTexto : p.vacioFiltrado}</Vacio>
      ) : vista === "tarjetas" ? (
        enGrupos((g) => <div className="veh-grid">{g.items.map((i) => envolver(i, "veh-card", p.tarjeta(i)))}</div>)
      ) : vista === "cuadricula" ? (
        enGrupos((g) => <div className="veh-cuadros">{g.items.map((i) => envolver(i, "veh-cuadro", p.cuadro(i)))}</div>)
      ) : vista === "lista" ? (
        <div className="lista-densa-caja">
          <table className="lista-densa lista-pareja">
            <colgroup>
              {p.puedeActivar && <col style={{ width: 40 }} />}
              {p.columnas.map((c) => <col key={c.id} style={c.ancho ? { width: c.ancho } : undefined} />)}
              <col style={{ width: 84 }} />
            </colgroup>
            <thead>
              <tr>{p.puedeActivar && <th aria-label="Seleccionar" />}{p.columnas.map((c) => <th key={c.id}>{c.titulo}</th>)}<th aria-label="Acciones" /></tr>
            </thead>
            {grupos.map((g) => (
              <tbody key={g.id} className={g.tono ?? ""}>
                {conTitulos && <tr className="lv-grupo-fila"><td colSpan={p.columnas.length + (p.puedeActivar ? 2 : 1)}>{cabGrupo(g)}</td></tr>}
                {!plegados.includes(g.id) && g.items.map((i) => (
                  <tr key={i.id} onClick={() => router.push(i.href)} className={sel.includes(i.id) ? "sel" : ""}>
                    {p.puedeActivar && <td onClick={(e) => e.stopPropagation()}>{casilla(i, "")}</td>}
                    {p.columnas.map((c, k) => <td key={c.id}>{k === 0 ? <Link href={i.href} onClick={(e) => e.stopPropagation()}>{c.celda(i)}</Link> : c.celda(i)}</td>)}
                    <td className="lv-td-acc" onClick={(e) => e.stopPropagation()}>{botones(i)}</td>
                  </tr>
                ))}
              </tbody>
            ))}
          </table>
        </div>
      ) : (
        <div className="lv-grupos">
          {agruparPorVencimiento(shown).map((g) => (
            <section key={g.id} className={`grupo-venc grupo-${g.id}`}>
              <h2 className="lv-grupo-tit estatico">{g.titulo} <span className="lv-grupo-n">{g.items.length}</span></h2>
              <div className="veh-grid">{g.items.map((i) => envolver(i, "veh-card", p.tarjeta(i)))}</div>
            </section>
          ))}
        </div>
      )}

      {menu && itemMenu && createPortal(
        <div className="lv-menu" role="menu" style={{ right: menu.x, ...(menu.arriba ? { bottom: menu.y } : { top: menu.y }) }} onClick={(e) => e.stopPropagation()}>
          {p.menu(itemMenu).map((m, k) => {
            if (m.tipo === "titulo") return <span key={k} className="lv-menu-tit">{m.etiqueta}</span>;
            if (m.tipo === "enlace") return (
              <a key={k} role="menuitem" href={m.href} target={m.nueva ? "_blank" : undefined} rel={m.nueva ? "noopener" : undefined}
                onClick={(e) => { setMenu(null); if (!m.nueva && m.href.startsWith("/")) { e.preventDefault(); router.push(m.href); } }}>
                <Icono name={m.icono ?? "flecha"} size={16} /> {m.etiqueta}
              </a>
            );
            if (m.tipo === "app") return (
              <button key={k} type="button" role="menuitem" onClick={() => void cambiarApp(itemMenu, m.destino, m.etiqueta)}>
                <Icono name={m.icono ?? "apps"} size={16} /> {m.etiqueta}
              </button>
            );
            return <BotonBorrar key={k} accion={m.accion} id={itemMenu.id} etiqueta={m.etiqueta} mensaje={m.mensaje} escribir={m.escribir} peligro={m.peligro} discreto />;
          })}
        </div>,
        document.body,
      )}

      {itemRapida && p.vistaRapida && createPortal(
        <div className="lv-rapida-fondo" onClick={() => setRapida(null)}>
          <aside className="lv-rapida" role="dialog" aria-modal="true" aria-label={`Vista rápida de ${p.etiquetaSel(itemRapida)}`} onClick={(e) => e.stopPropagation()}>
            <button type="button" className="lv-icono lv-rapida-cerrar" aria-label="Cerrar" onClick={() => setRapida(null)}><Icono name="cerrar" size={18} /></button>
            {p.vistaRapida(itemRapida)}
            <div className="lv-rapida-pie">
              <Link className="btn" href={itemRapida.href}>Abrir ficha completa <Icono name="flecha" size={14} /></Link>
            </div>
          </aside>
        </div>,
        document.body,
      )}
    </>
  );
}
