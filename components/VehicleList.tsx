"use client";

import { useMemo } from "react";
import ListaVistas, { type Columna, type Filtro, type ItemBase, type Orden } from "./ListaVistas";
import { Icono } from "./Iconos";
import DocsMini from "./DocsMini";
import type { ReactNode } from "react";
import { claseVence, grupoDe, GRUPOS, textoVence } from "@/lib/vistas";

export type VehicleCard = {
  id: number;
  targa: string;
  titulo: string; // marca y modelo
  detalle: string; // tipo · año · chofer
  activo: boolean;
  movimiento: string; // texto: En marcha, Parado, Sin señal, Sin GPS
  movimientoClase: string; // veh-ok, veh-aviso, veh-gris
  docs: { tipo: string; clase: string; texto: string; titulo: string }[]; // un chip por documento
  vences: { seguro: string | null; revision: string | null; bollo: string | null }; // fechas de vencimiento (AAAA-MM-DD)
  proximo: number | null; // días hasta el vencimiento más próximo (negativo = vencido)
  avisoTexto: string | null;
  avisoClase: string | null;
  apps: string[]; // ids de las apps en las que se ve
  tieneGps: boolean;
  codigo: string | null;
  empresa: string | null;
  estado: string | null; // clave: activo, en_mecanica, prestamo, leasing, baja, otro
  pendiente: boolean; // placa pendiente
  tieneFoto: boolean;
  chofer: string | null;
};

const ESTADOS: Record<string, { t: string; c: string }> = {
  activo: { t: "Activo", c: "veh-ok" }, en_mecanica: { t: "En mecánica", c: "veh-mal" }, prestamo: { t: "En préstamo", c: "veh-aviso" },
  leasing: { t: "Leasing", c: "veh-gris" }, baja: { t: "De baja", c: "veh-gris" }, otro: { t: "Otro estado", c: "veh-gris" },
};

export type AppOpcion = { id: string; nombre: string };
type Item = VehicleCard & ItemBase;

const placa = (v: VehicleCard) => (v.pendiente ? "Placa pendiente" : v.targa);

// Chips de estado y apps (comunes a tarjetas, cuadrícula y lista).
const Chips = ({ v, docs = true }: { v: VehicleCard; docs?: boolean }) => (
  <>
    <span className={`veh-badge ${v.movimientoClase}`}>{v.movimiento}</span>
    {!v.activo && <span className="veh-badge veh-gris">Inactivo</span>}
    {v.estado && v.estado !== "activo" && ESTADOS[v.estado] && <span className={`veh-badge ${ESTADOS[v.estado].c}`}>{ESTADOS[v.estado].t}</span>}
    {v.apps.includes("trasporti") && v.apps.includes("farmacia") && <span className="veh-badge c-ambas">En las dos apps</span>}
    {v.apps.includes("trasporti") && <span className="veh-badge c-tras">Trasporti</span>}
    {v.apps.includes("farmacia") && <span className="veh-badge c-farm">Farmacia</span>}
    {docs && <DocsMini docs={v.docs} />}
  </>
);

const Vence = ({ iso }: { iso: string | null }) => <span className={`veh-badge ${claseVence(iso)}`}>{textoVence(iso)}</span>;

// Flota: tarjetas, cuadrícula, lista densa y «por vencimiento», con búsqueda, filtros y orden.
export default function VehicleList({ items, apps, puedeActivar = false, acciones }: { items: VehicleCard[]; apps: AppOpcion[]; puedeActivar?: boolean; acciones?: ReactNode }) {
  const datos: Item[] = useMemo(() => items.map((v) => ({ ...v, href: `/flota/${v.id}`, texto: `${v.targa}${v.titulo}${v.detalle}${v.codigo ?? ""}${v.chofer ?? ""}${v.empresa ?? ""}` })), [items]);
  const empresas = useMemo(() => [...new Set(items.map((v) => v.empresa).filter((x): x is string => !!x))].sort(), [items]);

  const filtros: Filtro<Item>[] = useMemo(() => [
    { id: "app", etiqueta: "Todas las apps", opciones: apps.map((a) => ({ valor: a.id, texto: `Visible en ${a.nombre}` })), coincide: (v, x) => v.apps.includes(x) },
    { id: "estado", etiqueta: "Todos los estados", opciones: Object.entries(ESTADOS).map(([k, e]) => ({ valor: k, texto: e.t })), coincide: (v, x) => v.estado === x },
    ...(empresas.length ? [{ id: "empresa", etiqueta: "Todas las empresas", opciones: empresas.map((e) => ({ valor: e, texto: e })), coincide: (v: Item, x: string) => v.empresa === x }] : []),
    { id: "gps", etiqueta: "Con y sin GPS", opciones: [{ valor: "con", texto: "Con GPS" }, { valor: "sin", texto: "Sin GPS" }], coincide: (v, x) => (x === "con" ? v.tieneGps : !v.tieneGps) },
    { id: "venc", etiqueta: "Cualquier vencimiento", opciones: GRUPOS.map((g) => ({ valor: g.id, texto: g.titulo })), coincide: (v, x) => grupoDe(v.proximo) === x },
  ], [apps, empresas]);

  const ordenes: Orden<Item>[] = [
    { id: "placa", texto: "placa", clave: (v) => v.targa }, { id: "venc", texto: "vencimiento más próximo", clave: (v) => v.proximo },
    { id: "empresa", texto: "empresa", clave: (v) => v.empresa }, { id: "estado", texto: "estado", clave: (v) => (v.estado ? ESTADOS[v.estado]?.t ?? v.estado : null) },
    { id: "chofer", texto: "chofer", clave: (v) => v.chofer },
  ];

  const columnas: Columna<Item>[] = [
    { id: "placa", titulo: "Vehículo", celda: (v) => (
      <span className="lista-persona">
        <span className="lista-avatar veh">{v.tieneFoto ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/api/vehiculos/${v.id}/foto`} alt="" loading="lazy" /> : <Icono name="vehiculo" size={18} strokeWidth={1.4} />}</span>
        <span className="veh-placa">{placa(v)}</span>
      </span>
    ) },
    { id: "codigo", titulo: "Código", celda: (v) => v.codigo ?? "—" },
    { id: "modelo", titulo: "Modelo", celda: (v) => v.titulo },
    { id: "empresa", titulo: "Empresa", celda: (v) => v.empresa ?? "—" },
    { id: "estado", titulo: "Estado", celda: (v) => (v.estado && ESTADOS[v.estado] ? <span className={`veh-badge ${ESTADOS[v.estado].c}`}>{ESTADOS[v.estado].t}</span> : "—") },
    { id: "chofer", titulo: "Chofer", celda: (v) => v.chofer ?? "Libre hoy" },
    { id: "gps", titulo: "GPS", celda: (v) => <span className={`veh-badge ${v.movimientoClase}`}>{v.movimiento}</span> },
    { id: "apps", titulo: "Apps", celda: (v) => (v.apps.includes("trasporti") && v.apps.includes("farmacia") ? "Las dos" : v.apps.includes("trasporti") ? "Trasporti" : v.apps.includes("farmacia") ? "Farmacia" : "—") },
    { id: "seguro", titulo: "Seguro", celda: (v) => <Vence iso={v.vences.seguro} /> },
    { id: "revision", titulo: "Revisión", celda: (v) => <Vence iso={v.vences.revision} /> },
    { id: "bollo", titulo: "Bollo", celda: (v) => <Vence iso={v.vences.bollo} /> },
  ];

  return (
    <ListaVistas<Item>
      items={datos} entidad="vehiculos" clave="flota" puedeActivar={puedeActivar} acciones={acciones} nombrePlural="vehículos"
      placeholder="Buscar por matrícula, modelo o chofer" vacioIcono="vehiculo" vacioTexto="Todavía no hay vehículos. Añade el primero." vacioFiltrado="Ningún vehículo coincide con la búsqueda."
      etiquetaSel={(v) => v.targa} filtros={filtros} ordenes={ordenes} columnas={columnas}
      menu={(v) => [
        { accion: "vehiculo_archivar", etiqueta: "Archivar (dar de baja)", mensaje: `¿Archivar ${v.targa}? Quedará de baja y se desactivará en Trasporti y Farmacia.` },
        { accion: "vehiculo_eliminar", etiqueta: "Eliminar definitivamente…", peligro: true, escribir: v.targa, mensaje: `Esto no se puede deshacer.\nSe borrará ${v.targa} con su foto, sus documentos y su historial.` },
      ]}
      tarjeta={(v) => (
        <div className="veh-card-fila">
          <div className="veh-card-izq">
            <div className="veh-mini">{v.tieneFoto ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/api/vehiculos/${v.id}/foto`} alt="" loading="lazy" /> : <Icono name="vehiculo" size={28} strokeWidth={1.4} />}</div>
            <div className="veh-card-texto">
              <span className="veh-placa">{placa(v)}</span>
              <strong>{v.titulo}</strong>
              <span className="muted" style={{ fontSize: 12 }}>{[v.codigo, v.empresa, v.detalle !== "Sin datos" ? v.detalle : null].filter(Boolean).join(" · ")}</span>
              <span className="muted" style={{ fontSize: 12 }}>{v.chofer ? <><Icono name="persona" size={12} /> {v.chofer}</> : "Libre hoy"}</span>
            </div>
          </div>
          <div className="veh-card-chips"><Chips v={v} /></div>
        </div>
      )}
      cuadro={(v) => (
        <>
          <div className="cuadro-foto">
            {v.tieneFoto ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={`/api/vehiculos/${v.id}/foto`} alt="" loading="lazy" /> : <Icono name="vehiculo" size={56} strokeWidth={1.1} />}
            <span className="veh-placa cuadro-placa">{placa(v)}</span>
          </div>
          <div className="cuadro-pie">
            <strong>{v.titulo}</strong>
            <span className="muted" style={{ fontSize: 12 }}>{[v.codigo, v.empresa].filter(Boolean).join(" · ") || v.detalle}</span>
            <div className="veh-card-chips" style={{ padding: 0 }}><Chips v={v} /></div>
          </div>
        </>
      )}
    />
  );
}
