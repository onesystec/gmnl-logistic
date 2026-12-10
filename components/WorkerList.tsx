"use client";

import { useMemo } from "react";
import ListaVistas, { type Columna, type Filtro, type ItemBase, type Orden } from "./ListaVistas";
import { Icono } from "./Iconos";
import { PERSONA_DOC_TIPOS } from "@/lib/personaDocs";

export type WorkerCard = {
  id: number;
  nombre: string;
  puesto: string;
  contacto: string;
  activo: boolean;
  acceso: "activo" | "desactivado" | "sin_acceso";
  apps: string[]; // apps operativas donde está activo (trasporti, farmacia)
  tieneFoto: boolean;
  docs: { tipo: string; clase: string; texto: string; titulo: string }[]; // chips de documentos
  area: string | null;
  empresa: string | null;
  proximo: number | null; // días hasta el vencimiento de documento más próximo (negativo = vencido)
};

const ACCESO = {
  activo: { texto: "Con acceso", clase: "veh-ok" },
  desactivado: { texto: "Acceso desactivado", clase: "veh-mal" },
  sin_acceso: { texto: "Sin acceso", clase: "veh-gris" },
} as const;

type Item = WorkerCard & ItemBase;

const AppsChips = ({ w }: { w: WorkerCard }) => (
  <>
    {w.apps.includes("trasporti") && w.apps.includes("farmacia") && <span className="veh-badge c-ambas">En las dos apps</span>}
    {w.apps.includes("trasporti") && <span className="veh-badge c-tras">Trasporti</span>}
    {w.apps.includes("farmacia") && <span className="veh-badge c-farm">Farmacia</span>}
  </>
);

const proximoTexto = (d: number | null) => (d === null ? "—" : d < 0 ? `vencido hace ${-d} d` : d === 0 ? "vence hoy" : `en ${d} d`);
const proximoClase = (d: number | null) => (d === null ? "veh-gris" : d < 0 ? "veh-mal" : d <= 30 ? "veh-aviso" : "veh-ok");

// Trabajadores: tarjetas, cuadrícula, lista densa y «por vencimiento», con búsqueda, filtros y orden.
export default function WorkerList({ items, puedeActivar = false }: { items: WorkerCard[]; puedeActivar?: boolean }) {
  const datos: Item[] = useMemo(() => items.map((w) => ({ ...w, href: `/trabajadores/${w.id}`, texto: `${w.nombre} ${w.puesto} ${w.contacto} ${w.area ?? ""} ${w.empresa ?? ""}` })), [items]);
  const unicos = (f: (w: WorkerCard) => string | null) => [...new Set(items.map(f).filter((x): x is string => !!x))].sort();

  const filtros: Filtro<Item>[] = useMemo(() => [
    { id: "puesto", etiqueta: "Todos los puestos", opciones: unicos((w) => w.puesto).map((x) => ({ valor: x, texto: x })), coincide: (w, x) => w.puesto === x },
    ...(items.some((w) => w.area) ? [{ id: "area", etiqueta: "Todas las áreas", opciones: unicos((w) => w.area).map((x) => ({ valor: x, texto: x })), coincide: (w: Item, x: string) => w.area === x }] : []),
    { id: "estado", etiqueta: "Activos e inactivos", opciones: [{ valor: "activo", texto: "Activos" }, { valor: "inactivo", texto: "Inactivos" }], coincide: (w, x) => (x === "activo" ? w.activo : !w.activo) },
    { id: "app", etiqueta: "Todas las apps", opciones: [{ valor: "trasporti", texto: "En Trasporti" }, { valor: "farmacia", texto: "En Farmacia" }, { valor: "ambas", texto: "En las dos" }, { valor: "ninguna", texto: "En ninguna" }],
      coincide: (w, x) => (x === "ambas" ? w.apps.length === 2 : x === "ninguna" ? w.apps.length === 0 : w.apps.includes(x)) },
    { id: "doc", etiqueta: "Documento que vence", opciones: PERSONA_DOC_TIPOS.map((t) => ({ valor: t.tipo, texto: `${t.nombre.split(" (")[0]}: vence o vencido` })), coincide: (w, x) => w.docs.some((d) => d.tipo === x && d.clase === "veh-aviso") },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [items]);

  const ordenes: Orden<Item>[] = [
    { id: "nombre", texto: "nombre", clave: (w) => w.nombre }, { id: "venc", texto: "vencimiento más próximo", clave: (w) => w.proximo },
    { id: "puesto", texto: "puesto", clave: (w) => w.puesto }, { id: "area", texto: "área", clave: (w) => w.area }, { id: "estado", texto: "estado", clave: (w) => (w.activo ? "Activo" : "Inactivo") },
  ];

  const columnas: Columna<Item>[] = [
    { id: "nombre", titulo: "Trabajador", celda: (w) => (
      <span className="lista-persona">
        <span className="lista-avatar">{w.tieneFoto ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/api/trabajadores/${w.id}/foto`} alt="" loading="lazy" /> : <Icono name="persona" size={18} strokeWidth={1.4} />}</span>
        <span><strong>{w.nombre}</strong><small>{w.contacto || "Sin contacto"}</small></span>
      </span>
    ) },
    { id: "puesto", titulo: "Puesto", celda: (w) => w.puesto },
    { id: "area", titulo: "Área", celda: (w) => w.area ?? "—" },
    { id: "empresa", titulo: "Empresa", celda: (w) => w.empresa ?? "—" },
    { id: "estado", titulo: "Estado", celda: (w) => <span className={`veh-badge ${w.activo ? "veh-ok" : "veh-gris"}`}>{w.activo ? "Activo" : "Inactivo"}</span> },
    { id: "apps", titulo: "Apps", celda: (w) => (w.apps.length ? <span className="chips-celda"><AppsChips w={w} /></span> : "—") },
    { id: "docs", titulo: "Documentos", celda: (w) => <span className="chips-celda">{w.docs.map((d) => <span key={d.tipo} className={`veh-badge ${d.clase}`} title={d.titulo} aria-label={d.titulo}>{d.texto}</span>)}</span> },
    { id: "venc", titulo: "Próximo vencimiento", celda: (w) => <span className={`veh-badge ${proximoClase(w.proximo)}`}>{proximoTexto(w.proximo)}</span> },
  ];

  return (
    <ListaVistas<Item>
      items={datos} entidad="trabajadores" clave="trabajadores" puedeActivar={puedeActivar}
      placeholder="Buscar por nombre, puesto, correo o teléfono" vacioIcono="persona" vacioTexto="Todavía no hay trabajadores." vacioFiltrado="Nadie coincide con la búsqueda."
      etiquetaSel={(w) => w.nombre} filtros={filtros} ordenes={ordenes} columnas={columnas}
      menu={(w) => [
        { accion: "trabajador_archivar", etiqueta: "Archivar (dar de baja)", mensaje: `¿Archivar a ${w.nombre}? Quedará inactivo y se desactivará en Trasporti y Farmacia.` },
        { accion: "trabajador_eliminar", etiqueta: "Eliminar definitivamente…", peligro: true, escribir: w.nombre, mensaje: `Esto no se puede deshacer.\nSe borrará a ${w.nombre} con sus documentos.` },
      ]}
      tarjeta={(w) => (
        <div className="veh-card-fila">
          <div className="veh-card-izq">
            <div className="veh-mini">{w.tieneFoto ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/api/trabajadores/${w.id}/foto`} alt="" loading="lazy" /> : <Icono name="persona" size={28} strokeWidth={1.4} />}</div>
            <div className="veh-card-texto">
              <strong>{w.nombre}</strong>
              <span className="muted" style={{ fontSize: 12 }}>{[w.puesto, w.area, w.contacto].filter(Boolean).join(" · ")}</span>
            </div>
          </div>
          <div className="veh-card-chips">
            <span className={`veh-badge ${ACCESO[w.acceso].clase}`}>{ACCESO[w.acceso].texto}</span>
            {!w.activo && <span className="veh-badge veh-gris">Inactivo</span>}
            <AppsChips w={w} />
            {w.docs.map((d) => <span key={d.tipo} className={`veh-badge ${d.clase}`} title={d.titulo} aria-label={d.titulo}>{d.texto}</span>)}
          </div>
        </div>
      )}
      cuadro={(w) => (
        <>
          <div className="cuadro-foto">
            {w.tieneFoto ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/api/trabajadores/${w.id}/foto`} alt="" loading="lazy" /> : <Icono name="persona" size={56} strokeWidth={1.1} />}
          </div>
          <div className="cuadro-pie">
            <strong>{w.nombre}</strong>
            <span className="muted" style={{ fontSize: 12 }}>{[w.puesto, w.area].filter(Boolean).join(" · ")}</span>
            <div className="veh-card-chips" style={{ padding: 0 }}>
              <span className={`veh-badge ${ACCESO[w.acceso].clase}`}>{ACCESO[w.acceso].texto}</span>
              <AppsChips w={w} />
              {w.docs.map((d) => <span key={d.tipo} className={`veh-badge ${d.clase}`} title={d.titulo} aria-label={d.titulo}>{d.texto}</span>)}
            </div>
          </div>
        </>
      )}
    />
  );
}
