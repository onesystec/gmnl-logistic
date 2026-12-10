"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import BarraActivacion from "./BarraActivacion";
import BotonBorrar from "./BotonBorrar";
import { Icono, Vacio } from "./Iconos";
import { agruparPorVencimiento, comparar, grupoApp, GRUPOS_APP, GRUPOS_LISTA, grupoLista, isVista, VISTAS, VISTA_TEXTO, type VistaId } from "@/lib/vistas";

export type ItemBase = { id: number; href: string; texto: string; proximo: number | null; apps: string[]; esAdmin?: boolean };
export type Filtro<T> = { id: string; etiqueta: string; opciones: { valor: string; texto: string }[]; coincide: (item: T, valor: string) => boolean };
export type Orden<T> = { id: string; texto: string; clave: (item: T) => string | number | null };
export type Columna<T> = { id: string; titulo: string; celda: (item: T) => ReactNode };
export type AccionMenu = { accion: string; etiqueta: string; mensaje: string; escribir?: string; peligro?: boolean };

type Props<T extends ItemBase> = {
  items: T[]; entidad: "vehiculos" | "trabajadores"; clave: string; puedeActivar: boolean;
  placeholder: string; vacioIcono: string; vacioTexto: string; vacioFiltrado: string; etiquetaSel: (item: T) => string;
  filtros: Filtro<T>[]; ordenes: Orden<T>[]; columnas: Columna<T>[]; menu: (item: T) => AccionMenu[];
  tarjeta: (item: T) => ReactNode; cuadro: (item: T) => ReactNode;
  acciones?: ReactNode; // botones de la barra (Importar Excel, PDF…)
  nombrePlural?: string; // «vehículos», «trabajadores»
};

const ICONO_VISTA: Record<VistaId, string> = { tarjetas: "vista_tarjetas", cuadricula: "vista_cuadricula", lista: "vista_lista", vencimiento: "vista_vencimiento", apps: "vista_apps" };

// Lista con cuatro vistas (tarjetas, cuadrícula, lista densa y por vencimiento), orden y filtros. La vista elegida se guarda en el navegador.
// La selección y la barra de activación masiva funcionan igual en todas las vistas.
export default function ListaVistas<T extends ItemBase>(p: Props<T>) {
  const router = useRouter();
  const [vista, setVista] = useState<VistaId>("lista"); // por defecto, la tabla con la foto al lado (como Krezka Gestión)
  const [q, setQ] = useState("");
  const [valores, setValores] = useState<Record<string, string>>({});
  const [orden, setOrden] = useState("");
  const [sel, setSel] = useState<number[]>([]);
  const [menu, setMenu] = useState<number | null>(null);
  const [verFiltros, setVerFiltros] = useState(false);

  useEffect(() => {
    try { const v = localStorage.getItem(`gmnl-vista-${p.clave}`); if (isVista(v)) setVista(v); } catch { /* sin almacenamiento */ }
  }, [p.clave]);
  const elegirVista = (v: VistaId) => { setVista(v); try { localStorage.setItem(`gmnl-vista-${p.clave}`, v); } catch { /* vale solo para esta visita */ } };

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase().replace(/\s+/g, "");
    let r = p.items.filter((i) => !needle || i.texto.toLowerCase().replace(/\s+/g, "").includes(needle));
    for (const f of p.filtros) { const v = valores[f.id]; if (v) r = r.filter((i) => f.coincide(i, v)); }
    const o = p.ordenes.find((x) => x.id === orden);
    if (o) r = [...r].sort((a, b) => comparar(o.clave(a), o.clave(b)));
    return r;
  }, [p.items, p.filtros, p.ordenes, q, valores, orden]);

  const activos = Object.values(valores).filter(Boolean).length;
  // Grupos fijos: administración arriba, luego las dos apps, Express, Salute y sin app (solo los que tienen alguien).
  const grupos = GRUPOS_LISTA.map((g) => ({ ...g, items: shown.filter((i) => grupoLista(i.apps, i.esAdmin) === g.id) })).filter((g) => g.items.length > 0);
  const cabGrupo = (g: { titulo: string; items: T[] }) => <h2 className="lv-grupo-tit">{g.titulo} <span className="lv-grupo-n">{g.items.length}</span></h2>;
  const marcar = (id: number, on: boolean) => setSel((s) => (on ? [...s, id] : s.filter((x) => x !== id)));
  const casilla = (i: T, clase = "veh-casilla") => p.puedeActivar && (
    <input type="checkbox" className={clase} aria-label={`Seleccionar ${p.etiquetaSel(i)}`} checked={sel.includes(i.id)}
      onClick={(e) => e.stopPropagation()} onChange={(e) => marcar(i.id, e.target.checked)} />
  );
  const menuDe = (i: T) => p.puedeActivar && (
    <span className="veh-menu" onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}>
      <button type="button" className="ghost veh-menu-btn" aria-label={`Más acciones de ${p.etiquetaSel(i)}`} aria-expanded={menu === i.id} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setMenu(menu === i.id ? null : i.id); }}>⋯</button>
      {menu === i.id && (
        <span className="veh-menu-lista" role="menu">
          {p.menu(i).map((m) => <BotonBorrar key={m.accion} accion={m.accion} id={i.id} etiqueta={m.etiqueta} mensaje={m.mensaje} escribir={m.escribir} peligro={m.peligro} discreto />)}
        </span>
      )}
    </span>
  );
  // Contenedor de una tarjeta o un cuadro: enlace con la casilla y el menú ⋯ encima.
  const envolver = (i: T, clase: string, hijo: ReactNode) => (
    <Link key={i.id} href={i.href} className={clase} style={{ position: "relative" }}>
      {casilla(i)}{menuDe(i)}{hijo}
    </Link>
  );

  return (
    <>
      <div className="lv-barra">
        <div className="lv-fila">
          <input type="search" className="lv-buscar" placeholder={p.placeholder} aria-label={p.placeholder} value={q} onChange={(e) => setQ(e.target.value)} />
          <button type="button" className={`ghost lv-btn${activos > 0 ? " lv-activo" : ""}`} aria-expanded={verFiltros} onClick={() => setVerFiltros(!verFiltros)}>
            <Icono name="filtro" size={16} /> Filtros{activos > 0 && <span className="lv-n">{activos}</span>}
          </button>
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
          {p.acciones && <div className="lv-acciones">{p.acciones}</div>}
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
        {p.puedeActivar && sel.length > 0 && <BarraActivacion entidad={p.entidad} ids={sel} onLimpiar={() => setSel([])} />}
      </div>
      {shown.length === 0 ? (
        <Vacio icono={p.vacioIcono}>{p.items.length === 0 ? p.vacioTexto : p.vacioFiltrado}</Vacio>
      ) : vista === "tarjetas" ? (
        <div className="lv-grupos">{grupos.map((g) => <section key={g.id}>{cabGrupo(g)}<div className="veh-grid">{g.items.map((i) => envolver(i, "veh-card", p.tarjeta(i)))}</div></section>)}</div>
      ) : vista === "cuadricula" ? (
        <div className="lv-grupos">{grupos.map((g) => <section key={g.id}>{cabGrupo(g)}<div className="veh-cuadros">{g.items.map((i) => envolver(i, "veh-cuadro", p.cuadro(i)))}</div></section>)}</div>
      ) : vista === "lista" ? (
        <div className="lista-densa-caja">
          <table className="lista-densa">
            <thead>
              <tr>{p.puedeActivar && <th aria-label="Seleccionar" />}{p.columnas.map((c) => <th key={c.id}>{c.titulo}</th>)}{p.puedeActivar && <th aria-label="Más acciones" />}</tr>
            </thead>
            {grupos.map((g) => (
            <tbody key={g.id}>
              <tr className="lv-grupo-fila"><td colSpan={p.columnas.length + (p.puedeActivar ? 2 : 0)}>{g.titulo} <span className="lv-grupo-n">{g.items.length}</span></td></tr>
              {g.items.map((i) => (
                <tr key={i.id} onClick={() => router.push(i.href)}>
                  {p.puedeActivar && <td onClick={(e) => e.stopPropagation()}>{casilla(i, "")}</td>}
                  {p.columnas.map((c, k) => <td key={c.id}>{k === 0 ? <Link href={i.href} onClick={(e) => e.stopPropagation()}>{c.celda(i)}</Link> : c.celda(i)}</td>)}
                  {p.puedeActivar && <td onClick={(e) => e.stopPropagation()} style={{ position: "relative" }}>{menuDe(i)}</td>}
                </tr>
              ))}
            </tbody>
            ))}
          </table>
        </div>
      ) : vista === "apps" ? (
        <div style={{ display: "grid", gap: 10 }}>
          {GRUPOS_APP.map((g) => ({ ...g, items: shown.filter((i) => grupoApp(i.apps) === g.id) })).filter((g) => g.items.length > 0).map((g) => (
            <section key={g.id} className={`grupo-app grupo-app-${g.id}`}>
              <h2 className="veh-sec" style={{ margin: "0 0 6px" }}>{g.titulo} <span className="muted">({g.items.length})</span></h2>
              <div className="veh-cuadros">{g.items.map((i) => envolver(i, "veh-cuadro", p.cuadro(i)))}</div>
            </section>
          ))}
        </div>
      ) : (
        <div style={{ display: "grid", gap: 10 }}>
          {agruparPorVencimiento(shown).map((g) => (
            <section key={g.id} className={`grupo-venc grupo-${g.id}`}>
              <h2 className="veh-sec" style={{ margin: "0 0 6px" }}>{g.titulo} <span className="muted">({g.items.length})</span></h2>
              <div className="veh-grid">{g.items.map((i) => envolver(i, "veh-card", p.tarjeta(i)))}</div>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
