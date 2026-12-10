"use client";

import { useMemo } from "react";
import ListaVistas, { type AccionMenu, type Agrupacion, type Columna, type Filtro, type ItemBase, type Orden } from "./ListaVistas";
import FotoMarco from "./FotoMarco";
import { Icono } from "./Iconos";
import DocsMini from "./DocsMini";
import type { ReactNode } from "react";
import { agruparPorTexto, claseVence, grupoDe, GRUPOS, GRUPOS_LISTA, grupoLista, textoVence } from "@/lib/vistas";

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
  activo: { t: "Activo", c: "veh-ok" }, en_mecanica: { t: "En mecánica", c: "veh-mal" }, fuera_servicio: { t: "Fuera de servicio", c: "veh-mal" }, prestamo: { t: "En préstamo", c: "veh-aviso" },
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
    {v.apps.includes("trasporti") && <span className="veh-badge c-tras" title="ONE DRIVER Express">Express</span>}
    {v.apps.includes("farmacia") && <span className="veh-badge c-farm" title="One Driver Salute">Salute</span>}
    {docs && <DocsMini docs={v.docs} />}
  </>
);

const foto = (v: VehicleCard) => (v.tieneFoto ? `/api/vehiculos/${v.id}/foto` : null);
const TONO: Record<string, string> = { ambas: "t-ambas", trasporti: "t-tras", farmacia: "t-farm", ninguna: "t-gris" };

const Vence = ({ iso }: { iso: string | null }) => <span className={`veh-badge ${claseVence(iso)}`}>{textoVence(iso)}</span>;

// Flota: tarjetas, cuadrícula, lista densa y «por vencimiento», con búsqueda, filtros y orden.
export default function VehicleList({ items, apps, puedeActivar = false }: { items: VehicleCard[]; apps: AppOpcion[]; puedeActivar?: boolean; acciones?: ReactNode }) {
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
    { id: "placa", titulo: "Vehículo", ancho: "20%", celda: (v) => (
      <span className="lista-persona">
        <FotoMarco src={foto(v)} tipo="vehiculo" clase="fm-veh" titulo={`${placa(v)} · ${v.titulo}`} />
        <span><strong className="placa-texto">{placa(v)}</strong><small>{v.titulo}</small></span>
      </span>
    ) },
    { id: "empresa", titulo: "Empresa", celda: (v) => v.empresa ?? "—" },
    { id: "estado", titulo: "Estado", ancho: "96px", celda: (v) => (v.estado && ESTADOS[v.estado] ? <span className={`estado-punto ${v.estado === "activo" ? "on" : v.estado === "en_mecanica" ? "mal" : "off"}`}>{ESTADOS[v.estado].t}</span> : "—") },
    { id: "chofer", titulo: "Chofer", celda: (v) => v.chofer ?? "Libre hoy" },
    { id: "gps", titulo: "GPS", ancho: "84px", celda: (v) => <span className={`veh-badge ${v.movimientoClase}`}>{v.movimiento}</span> },
    { id: "apps", titulo: "Apps", ancho: "84px", celda: (v) => (v.apps.length ? <span className="chips-celda">{v.apps.includes("trasporti") && <span className="veh-badge c-tras">Express</span>}{v.apps.includes("farmacia") && <span className="veh-badge c-farm">Salute</span>}</span> : <span className="muted">—</span>) },
    { id: "seguro", titulo: "Seguro", ancho: "92px", celda: (v) => <Vence iso={v.vences.seguro} /> },
    { id: "revision", titulo: "Revisión", ancho: "92px", celda: (v) => <Vence iso={v.vences.revision} /> },
    { id: "bollo", titulo: "Bollo", ancho: "92px", celda: (v) => <Vence iso={v.vences.bollo} /> },
  ];

  const agrupaciones: Agrupacion<Item>[] = [
    { id: "estado", texto: "estado", grupos: (xs) => agruparPorTexto(xs, (v) => (v.estado ? ESTADOS[v.estado]?.t ?? v.estado : null), "Sin estado") },
    { id: "empresa", texto: "empresa", grupos: (xs) => agruparPorTexto(xs, (v) => v.empresa, "Sin empresa") },
    { id: "app", texto: "app (Express, Salute)", grupos: (xs) => GRUPOS_LISTA.filter((g) => g.id !== "gmnl").map((g) => ({ id: g.id, titulo: g.titulo, tono: TONO[g.id], items: xs.filter((v) => grupoLista(v.apps) === g.id) })) },
    { id: "chofer", texto: "chofer", grupos: (xs) => agruparPorTexto(xs, (v) => v.chofer, "Sin chofer habitual") },
  ];

  const menu = (v: Item): AccionMenu[] => [
    { tipo: "titulo", etiqueta: "Ficha" },
    { tipo: "enlace", etiqueta: "Ver ficha completa", href: v.href, icono: "vehiculo" },
    { tipo: "enlace", etiqueta: "Editar datos", href: `${v.href}#editar-datos`, icono: "editar" },
    { tipo: "enlace", etiqueta: "Documentos", href: `${v.href}#panel-documentos`, icono: "documento" },
    { tipo: "enlace", etiqueta: "Historial", href: `${v.href}#panel-historial`, icono: "reloj" },
    { tipo: "enlace", etiqueta: "Apps y GPS", href: `${v.href}#panel-apps`, icono: "apps" },
    { tipo: "enlace", etiqueta: "Ver en el mapa", href: "/flota/mapa", icono: "mapa" },
    ...(puedeActivar ? [
      { tipo: "titulo" as const, etiqueta: "Apps" },
      { tipo: "app" as const, etiqueta: "Solo ONE DRIVER Express", destino: "solo_trasporti" as const },
      { tipo: "app" as const, etiqueta: "Solo One Driver Salute", destino: "solo_farmacia" as const },
      { tipo: "app" as const, etiqueta: "En las dos apps", destino: "ambas" as const },
      { tipo: "app" as const, etiqueta: "Quitar de las apps", destino: "quitar" as const, icono: "cerrar" },
      { tipo: "titulo" as const, etiqueta: "Baja" },
      { accion: "vehiculo_archivar", etiqueta: "Archivar (dar de baja)", mensaje: `¿Archivar ${v.targa}? Quedará de baja y se desactivará en Express y Salute.` },
      { accion: "vehiculo_eliminar", etiqueta: "Eliminar definitivamente…", peligro: true, escribir: v.targa, mensaje: `Esto no se puede deshacer.\nSe borrará ${v.targa} con su foto, sus documentos y su historial.` },
    ] : []),
  ];

  const vistaRapida = (v: Item) => (
    <div className="rapida">
      <FotoMarco src={foto(v)} tipo="vehiculo" clase="fm-rapida veh" titulo={`${placa(v)} · ${v.titulo}`} />
      <div className="rapida-cab">
        <h2>{placa(v)} <span className="rapida-modelo">{v.titulo}</span></h2>
        <span className="muted">{v.empresa ?? v.detalle}</span>
        <div className="veh-chips"><Chips v={v} docs={false} /></div>
      </div>
      <div className="rapida-botones">
        <a className="btn ghost" href={`${v.href}#editar-datos`}><Icono name="editar" size={15} /> Editar</a>
        <a className="btn ghost" href={`${v.href}#panel-documentos`}><Icono name="documento" size={15} /> Documentos</a>
        <a className="btn ghost" href="/flota/mapa"><Icono name="mapa" size={15} /> Mapa</a>
      </div>
      <dl className="rapida-datos">
        <div><dt>Chofer habitual</dt><dd>{v.chofer ?? "Libre"}</dd></div>
        <div><dt>GPS</dt><dd><span className={`veh-badge ${v.movimientoClase}`}>{v.movimiento}</span></dd></div>
        <div><dt>Seguro</dt><dd><Vence iso={v.vences.seguro} /></dd></div>
        <div><dt>Revisión</dt><dd><Vence iso={v.vences.revision} /></dd></div>
        <div><dt>Bollo</dt><dd><Vence iso={v.vences.bollo} /></dd></div>
        <div><dt>Detalle</dt><dd>{v.detalle}</dd></div>
      </dl>
      <h3 className="rapida-tit">Documentos</h3>
      <ul className="rapida-docs">
        {v.docs.map((d) => <li key={d.tipo}><span className={`doc-punto ${d.clase}`} /><span>{d.titulo}</span></li>)}
      </ul>
    </div>
  );

  return (
    <ListaVistas<Item>
      items={datos} entidad="vehiculos" clave="flota" puedeActivar={puedeActivar} nombrePlural="vehículos"
      placeholder="Buscar por matrícula, modelo o chofer" vacioIcono="vehiculo" vacioTexto="Todavía no hay vehículos. Añade el primero." vacioFiltrado="Ningún vehículo coincide con la búsqueda."
      etiquetaSel={(v) => v.targa} filtros={filtros} ordenes={ordenes} columnas={columnas}
      agrupaciones={agrupaciones} menu={menu} vistaRapida={vistaRapida}
      tarjeta={(v) => (
        <div className="veh-card-fila">
          <div className="veh-card-izq">
            <FotoMarco src={foto(v)} tipo="vehiculo" clase="fm-tarjeta veh" />
            <div className="veh-card-texto">
              <strong className="placa-texto">{placa(v)}</strong>
              <span>{v.titulo}</span>
              <span className="muted" style={{ fontSize: 12 }}>{[v.empresa, v.detalle !== "Sin datos" ? v.detalle : null].filter(Boolean).join(" · ")}</span>
              <span className="muted" style={{ fontSize: 12 }}>{v.chofer ? <><Icono name="persona" size={12} /> {v.chofer}</> : "Libre hoy"}</span>
            </div>
          </div>
          <div className="veh-card-chips"><Chips v={v} /></div>
        </div>
      )}
      cuadro={(v) => (
        <>
          <div className="cuadro-marco">
            <FotoMarco src={foto(v)} tipo="vehiculo" clase="fm-cuadro" />
            
          </div>
          <div className="cuadro-pie">
            <strong className="placa-texto">{placa(v)}</strong>
            <span>{v.titulo}</span>
            <span className="muted" style={{ fontSize: 12 }}>{v.empresa ?? v.detalle}</span>
            <div className="veh-card-chips" style={{ padding: 0 }}><Chips v={v} /></div>
          </div>
        </>
      )}
    />
  );
}
