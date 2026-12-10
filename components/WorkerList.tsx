"use client";

import { useMemo, type ReactNode } from "react";
import ListaVistas, { type AccionMenu, type Agrupacion, type Columna, type Filtro, type ItemBase, type Orden } from "./ListaVistas";
import { Icono } from "./Iconos";
import DocsMini from "./DocsMini";
import DocsFaltan from "./DocsFaltan";
import FotoMarco from "./FotoMarco";
import { agruparPorTexto, appsConArea, enGmnl, GRUPOS_LISTA, grupoLista } from "@/lib/vistas";
import { PERSONA_DOC_TIPOS } from "@/lib/personaDocs";

export type WorkerCard = {
  id: number;
  nombre: string;
  puesto: string;
  contacto: string;
  telefono: string | null;
  email: string | null;
  cargo: string | null;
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
  activo: { texto: "GMNL", titulo: "Con acceso a GMNL", clase: "c-gmnl" },
  desactivado: { texto: "GMNL desactivado", titulo: "Acceso a GMNL desactivado", clase: "veh-mal" },
  sin_acceso: { texto: "Sin GMNL", titulo: "Sin acceso a GMNL", clase: "veh-gris" },
} as const;
const TONO: Record<string, string> = { gmnl: "t-gmnl", ambas: "t-ambas", trasporti: "t-tras", farmacia: "t-farm", ninguna: "t-gris" };

type Item = WorkerCard & ItemBase;

// Apps activadas (color lleno) y, con borde punteado, la que le toca por su área pero aún no está activada.
const AppsChips = ({ w, gmnl = true }: { w: WorkerCard; gmnl?: boolean }) => {
  const porArea = appsConArea([], w.area);
  const chip = (app: "trasporti" | "farmacia", texto: string, titulo: string, clase: string) =>
    w.apps.includes(app) ? <span className={`veh-badge ${clase}`} title={titulo}>{texto}</span>
      : porArea.includes(app) ? <span className={`veh-badge ${clase} sin-activar`} title={`${titulo}: según su área, todavía sin activar en la app`}>{texto}</span> : null;
  return (
    <>
      {gmnl && w.acceso !== "sin_acceso" && <span className={`veh-badge ${ACCESO[w.acceso].clase}`} title={ACCESO[w.acceso].titulo}>{ACCESO[w.acceso].texto}</span>}
      {chip("trasporti", "Express", "ONE DRIVER Express", "c-tras")}
      {chip("farmacia", "Salute", "One Driver Salute", "c-farm")}
    </>
  );
};

const proximoTexto = (d: number | null) => (d === null ? "Sin fechas" : d < 0 ? `Vencido hace ${-d} d` : d === 0 ? "Vence hoy" : `En ${d} d`);
const proximoClase = (d: number | null) => (d === null ? "veh-gris" : d < 0 ? "veh-mal" : d <= 30 ? "veh-aviso" : "veh-ok");
// «CARLOS GAMONAL» → «Carlos Gamonal» (solo para mostrar; el dato guardado no cambia).
const nombreVista = (n: string) => (n === n.toUpperCase() ? n.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase()) : n);
const foto = (w: WorkerCard) => (w.tieneFoto ? `/api/trabajadores/${w.id}/foto` : null);
const telLimpio = (t: string) => t.replace(/[^\d+]/g, "");
const waNumero = (t: string) => { const d = t.replace(/\D/g, ""); return d.length <= 10 ? `39${d}` : d; }; // sin prefijo: Italia

// Trabajadores: lista (por defecto), tarjetas, cuadrícula y «por vencimiento»; agrupados por acceso, área, puesto o empresa.
export default function WorkerList({ items, puedeActivar = false }: { items: WorkerCard[]; puedeActivar?: boolean; acciones?: ReactNode }) {
  const datos: Item[] = useMemo(() => items.map((w) => ({ ...w, nombre: nombreVista(w.nombre), href: `/trabajadores/${w.id}`, texto: `${w.nombre} ${w.puesto} ${w.contacto} ${w.telefono ?? ""} ${w.area ?? ""} ${w.empresa ?? ""} ${w.cargo ?? ""}` })), [items]);
  const unicos = (f: (w: WorkerCard) => string | null) => [...new Set(items.map(f).filter((x): x is string => !!x))].sort();

  const filtros: Filtro<Item>[] = useMemo(() => [
    { id: "acceso", etiqueta: "Acceso a GMNL", opciones: [{ valor: "activo", texto: "Con acceso" }, { valor: "sin", texto: "Sin acceso" }], coincide: (w, x) => (x === "activo" ? w.acceso === "activo" : w.acceso !== "activo") },
    { id: "app", etiqueta: "Todas las apps", opciones: [{ valor: "trasporti", texto: "En Express" }, { valor: "farmacia", texto: "En Salute" }, { valor: "ambas", texto: "En las dos" }, { valor: "ninguna", texto: "En ninguna" }],
      coincide: (w, x) => (x === "ambas" ? w.apps.length === 2 : x === "ninguna" ? w.apps.length === 0 : w.apps.includes(x)) },
    { id: "puesto", etiqueta: "Todos los puestos", opciones: unicos((w) => w.puesto).map((x) => ({ valor: x, texto: x })), coincide: (w, x) => w.puesto === x },
    ...(items.some((w) => w.area) ? [{ id: "area", etiqueta: "Todas las áreas", opciones: unicos((w) => w.area).map((x) => ({ valor: x, texto: x })), coincide: (w: Item, x: string) => w.area === x }] : []),
    { id: "estado", etiqueta: "Activos e inactivos", opciones: [{ valor: "activo", texto: "Activos" }, { valor: "inactivo", texto: "Inactivos" }], coincide: (w, x) => (x === "activo" ? w.activo : !w.activo) },
    { id: "doc", etiqueta: "Documento que vence", opciones: PERSONA_DOC_TIPOS.map((t) => ({ valor: t.tipo, texto: `${t.nombre.split(" (")[0]}: vence o vencido` })), coincide: (w, x) => w.docs.some((d) => d.tipo === x && d.clase === "veh-aviso") },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [items]);

  const ordenes: Orden<Item>[] = [
    { id: "nombre", texto: "nombre", clave: (w) => w.nombre }, { id: "venc", texto: "vencimiento más próximo", clave: (w) => w.proximo },
    { id: "puesto", texto: "puesto", clave: (w) => w.puesto }, { id: "area", texto: "área", clave: (w) => w.area }, { id: "estado", texto: "estado", clave: (w) => (w.activo ? "Activo" : "Inactivo") },
  ];

  const agrupaciones: Agrupacion<Item>[] = [
    { id: "acceso", texto: "GMNL, Express y Salute", grupos: (xs) => GRUPOS_LISTA.map((g) => ({ id: g.id, titulo: g.titulo, tono: TONO[g.id], items: xs.filter((w) => grupoLista(appsConArea(w.apps, w.area), enGmnl(w.acceso === "activo", w.puesto, w.area)) === g.id) })) },
    { id: "area", texto: "área", grupos: (xs) => agruparPorTexto(xs, (w) => w.area, "Sin área") },
    { id: "puesto", texto: "puesto", grupos: (xs) => agruparPorTexto(xs, (w) => w.puesto, "Sin puesto") },
    { id: "empresa", texto: "empresa", grupos: (xs) => agruparPorTexto(xs, (w) => w.empresa, "Sin empresa") },
  ];

  const columnas: Columna<Item>[] = [
    { id: "nombre", titulo: "Trabajador", ancho: "21%", celda: (w) => (
      <span className="lista-persona">
        <FotoMarco src={foto(w)} tipo="persona" clase="fm-avatar" titulo={w.nombre} />
        <span><strong>{w.nombre}</strong><small>{w.telefono || w.email || "Sin contacto"}</small></span>
      </span>
    ) },
    { id: "puesto", titulo: "Puesto · Área", ancho: "12%", celda: (w) => <span className="celda-doble"><span>{w.puesto}</span><small>{w.area ?? "Sin área"}</small></span> },
    { id: "empresa", titulo: "Empresa", ancho: "10%", celda: (w) => w.empresa ?? "—" },
    { id: "apps", titulo: "Apps", celda: (w) => (appsConArea(w.apps, w.area).length || w.acceso !== "sin_acceso" ? <span className="chips-celda"><AppsChips w={w} /></span> : <span className="muted">—</span>) },
    { id: "docs", titulo: "Documentos pendientes", ancho: "22%", celda: (w) => <DocsFaltan docs={w.docs} /> },
    { id: "venc", titulo: "Vencimiento", ancho: "118px", celda: (w) => <span className={`veh-badge ${proximoClase(w.proximo)}`}>{proximoTexto(w.proximo)}</span> },
    { id: "estado", titulo: "Estado", ancho: "88px", celda: (w) => <span className={`estado-punto ${w.activo ? "on" : "off"}`}>{w.activo ? "Activo" : "Inactivo"}</span> },
  ];

  const menu = (w: Item): AccionMenu[] => [
    { tipo: "titulo", etiqueta: "Ficha" },
    { tipo: "enlace", etiqueta: "Ver ficha completa", href: w.href, icono: "persona" },
    { tipo: "enlace", etiqueta: "Editar datos", href: `${w.href}#editar-perfil`, icono: "editar" },
    { tipo: "enlace", etiqueta: "Documentos", href: `${w.href}#panel-documentos`, icono: "documento" },
    { tipo: "enlace", etiqueta: "Historial", href: `${w.href}#panel-historial`, icono: "reloj" },
    { tipo: "enlace", etiqueta: "Apps y acceso a GMNL", href: `${w.href}#panel-apps`, icono: "escudo" },
    ...(w.telefono || w.email ? [{ tipo: "titulo" as const, etiqueta: "Contactar" }] : []),
    ...(w.telefono ? [
      { tipo: "enlace" as const, etiqueta: `Llamar · ${w.telefono}`, href: `tel:${telLimpio(w.telefono)}`, icono: "telefono" },
      { tipo: "enlace" as const, etiqueta: "WhatsApp", href: `https://wa.me/${waNumero(w.telefono)}`, icono: "mensaje", nueva: true },
    ] : []),
    ...(w.email ? [{ tipo: "enlace" as const, etiqueta: "Enviar correo", href: `mailto:${w.email}`, icono: "correo" }] : []),
    ...(puedeActivar ? [
      { tipo: "titulo" as const, etiqueta: "Apps" },
      { tipo: "app" as const, etiqueta: "Solo ONE DRIVER Express", destino: "solo_trasporti" as const },
      { tipo: "app" as const, etiqueta: "Solo One Driver Salute", destino: "solo_farmacia" as const },
      { tipo: "app" as const, etiqueta: "En las dos apps", destino: "ambas" as const },
      { tipo: "app" as const, etiqueta: "Quitar de las apps", destino: "quitar" as const, icono: "cerrar" },
      { tipo: "titulo" as const, etiqueta: "Baja" },
      { accion: "trabajador_archivar", etiqueta: "Archivar (dar de baja)", mensaje: `¿Archivar a ${w.nombre}? Quedará inactivo y se desactivará en Express y Salute.` },
      { accion: "trabajador_eliminar", etiqueta: "Eliminar definitivamente…", peligro: true, escribir: w.nombre, mensaje: `Esto no se puede deshacer.\nSe borrará a ${w.nombre} con sus documentos.` },
    ] : []),
  ];

  const vistaRapida = (w: Item) => (
    <div className="rapida">
      <FotoMarco src={foto(w)} tipo="persona" clase="fm-rapida" titulo={w.nombre} />
      <div className="rapida-cab">
        <h2>{w.nombre}</h2>
        <span className="muted">{[w.puesto, w.cargo, w.area].filter(Boolean).join(" · ") || "Sin puesto"}</span>
        <div className="veh-chips">
          <span className={`estado-punto ${w.activo ? "on" : "off"}`}>{w.activo ? "Activo" : "Inactivo"}</span>
          <span className={`veh-badge ${ACCESO[w.acceso].clase}`}>{ACCESO[w.acceso].titulo}</span>
          <AppsChips w={w} gmnl={false} />
        </div>
      </div>
      <div className="rapida-botones">
        {w.telefono && <a className="btn ghost" href={`tel:${telLimpio(w.telefono)}`}><Icono name="telefono" size={15} /> Llamar</a>}
        {w.telefono && <a className="btn ghost" href={`https://wa.me/${waNumero(w.telefono)}`} target="_blank" rel="noopener"><Icono name="mensaje" size={15} /> WhatsApp</a>}
        {w.email && <a className="btn ghost" href={`mailto:${w.email}`}><Icono name="correo" size={15} /> Correo</a>}
        <a className="btn ghost" href={`${w.href}#editar-perfil`}><Icono name="editar" size={15} /> Editar</a>
      </div>
      <dl className="rapida-datos">
        <div><dt>Teléfono</dt><dd>{w.telefono ?? "—"}</dd></div>
        <div><dt>Correo</dt><dd>{w.email ?? "—"}</dd></div>
        <div><dt>Empresa</dt><dd>{w.empresa ?? "—"}</dd></div>
        <div><dt>Próximo vencimiento</dt><dd><span className={`veh-badge ${proximoClase(w.proximo)}`}>{proximoTexto(w.proximo)}</span></dd></div>
      </dl>
      <h3 className="rapida-tit">Documentos</h3>
      <ul className="rapida-docs">
        {w.docs.map((d) => <li key={d.tipo}><span className={`doc-punto ${d.clase}`} /><span>{d.titulo}</span></li>)}
      </ul>
      <a className="rapida-enlace" href={`${w.href}#panel-documentos`}>Ver documentos y fotos <Icono name="flecha" size={14} /></a>
    </div>
  );

  return (
    <ListaVistas<Item>
      items={datos} entidad="trabajadores" clave="trabajadores" puedeActivar={puedeActivar} nombrePlural="trabajadores"
      placeholder="Buscar por nombre, puesto, área, correo o teléfono" vacioIcono="persona" vacioTexto="Todavía no hay trabajadores." vacioFiltrado="Nadie coincide con la búsqueda."
      etiquetaSel={(w) => w.nombre} filtros={filtros} ordenes={ordenes} columnas={columnas} agrupaciones={agrupaciones} menu={menu} vistaRapida={vistaRapida}
      tarjeta={(w) => (
        <div className="veh-card-fila">
          <div className="veh-card-izq">
            <FotoMarco src={foto(w)} tipo="persona" clase="fm-tarjeta" />
            <div className="veh-card-texto">
              <strong>{w.nombre}</strong>
              <span className="muted" style={{ fontSize: 12 }}>{[w.puesto, w.area].filter(Boolean).join(" · ")}</span>
              <span className="muted" style={{ fontSize: 12 }}>{w.telefono || w.email || "Sin contacto"}</span>
            </div>
          </div>
          <div className="veh-card-chips">
            {!w.activo && <span className="veh-badge veh-gris">Inactivo</span>}
            <AppsChips w={w} />
            <DocsMini docs={w.docs} />
          </div>
        </div>
      )}
      cuadro={(w) => (
        <>
          <FotoMarco src={foto(w)} tipo="persona" clase="fm-cuadro" />
          <div className="cuadro-pie">
            <strong>{w.nombre}</strong>
            <span className="muted" style={{ fontSize: 12 }}>{[w.puesto, w.area].filter(Boolean).join(" · ")}</span>
            <div className="veh-card-chips" style={{ padding: 0 }}>
              <AppsChips w={w} />
              <DocsMini docs={w.docs} />
            </div>
          </div>
        </>
      )}
    />
  );
}
