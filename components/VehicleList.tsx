"use client";

import Link from "next/link";
import { useState } from "react";
import BarraActivacion from "./BarraActivacion";
import BotonBorrar from "./BotonBorrar";
import { Icono, Vacio } from "./Iconos";

export type VehicleCard = {
  id: number;
  targa: string;
  titulo: string; // marca y modelo
  detalle: string; // tipo · año · chofer
  activo: boolean;
  movimiento: string; // texto: En marcha, Parado, Sin señal, Sin GPS
  movimientoClase: string; // veh-ok, veh-aviso, veh-gris
  docs: { tipo: string; clase: string; texto: string; titulo: string }[]; // un chip por documento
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

// Lista con buscador por matrícula, marca, modelo o chofer.
export default function VehicleList({ items, apps, puedeActivar = false }: { items: VehicleCard[]; apps: AppOpcion[]; puedeActivar?: boolean }) {
  const [sel, setSel] = useState<number[]>([]);
  const [menu, setMenu] = useState<number | null>(null);
  const [q, setQ] = useState("");
  const [app, setApp] = useState("");
  const [gps, setGps] = useState("");
  const [estado, setEstado] = useState("");
  const [empresa, setEmpresa] = useState("");
  const empresas = [...new Set(items.map((v) => v.empresa).filter((x): x is string => !!x))].sort();
  const needle = q.trim().toLowerCase().replace(/\s+/g, "");
  const shown = items
    .filter((v) => !needle || `${v.targa}${v.titulo}${v.detalle}${v.codigo ?? ""}`.toLowerCase().replace(/\s+/g, "").includes(needle))
    .filter((v) => !app || v.apps.includes(app))
    .filter((v) => !estado || v.estado === estado)
    .filter((v) => !empresa || v.empresa === empresa)
    .filter((v) => !gps || (gps === "con" ? v.tieneGps : !v.tieneGps));

  return (
    <>
      <div className="veh-herramientas">
        <input
          type="search"
          placeholder="Buscar por matrícula, modelo o chofer"
          aria-label="Buscar vehículo"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <select value={app} onChange={(e) => setApp(e.target.value)} aria-label="Filtrar por aplicación">
          <option value="">Todas las apps</option>
          {apps.map((a) => <option key={a.id} value={a.id}>Visible en {a.nombre}</option>)}
        </select>
        <select value={estado} onChange={(e) => setEstado(e.target.value)} aria-label="Filtrar por estado">
          <option value="">Todos los estados</option>
          {Object.entries(ESTADOS).map(([k, e]) => <option key={k} value={k}>{e.t}</option>)}
        </select>
        {empresas.length > 0 && (
          <select value={empresa} onChange={(e) => setEmpresa(e.target.value)} aria-label="Filtrar por empresa">
            <option value="">Todas las empresas</option>
            {empresas.map((e) => <option key={e} value={e}>{e}</option>)}
          </select>
        )}
        <select value={gps} onChange={(e) => setGps(e.target.value)} aria-label="Filtrar por GPS">
          <option value="">Con y sin GPS</option>
          <option value="con">Con GPS</option>
          <option value="sin">Sin GPS</option>
        </select>
      </div>
      {puedeActivar && (
        <div style={{ display: "grid", gap: 8, marginBottom: 12 }}>
          <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <input type="checkbox" checked={shown.length > 0 && shown.every((v) => sel.includes(v.id))} onChange={(e) => setSel(e.target.checked ? [...new Set([...sel, ...shown.map((v) => v.id)])] : sel.filter((id) => !shown.some((v) => v.id === id)))} />
            Seleccionar todos los que se ven ({shown.length})
          </label>
          <BarraActivacion entidad="vehiculos" ids={sel} onLimpiar={() => setSel([])} />
        </div>
      )}
      {shown.length === 0 ? (
        <Vacio icono="vehiculo">{items.length === 0 ? "Todavía no hay vehículos. Añade el primero." : "Ningún vehículo coincide con la búsqueda."}</Vacio>
      ) : (
        <div className="veh-grid">
          {shown.map((v) => (
            <Link key={v.id} href={`/flota/${v.id}`} className={v.activo ? "veh-card" : "veh-card inactivo"} style={{ position: "relative" }}>
              {puedeActivar && (
                <input type="checkbox" aria-label={`Seleccionar ${v.targa}`} checked={sel.includes(v.id)} style={{ position: "absolute", top: 6, right: 6, zIndex: 2, width: 18, height: 18 }}
                  onClick={(e) => e.stopPropagation()} onChange={(e) => setSel(e.target.checked ? [...sel, v.id] : sel.filter((x) => x !== v.id))} />
              )}
              {puedeActivar && (
                <span className="veh-menu" onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}>
                  <button type="button" className="ghost veh-menu-btn" aria-label={`Más acciones de ${v.targa}`} aria-expanded={menu === v.id} onClick={(e) => { e.preventDefault(); e.stopPropagation(); setMenu(menu === v.id ? null : v.id); }}>⋯</button>
                  {menu === v.id && (
                    <span className="veh-menu-lista" role="menu">
                      <BotonBorrar accion="vehiculo_archivar" id={v.id} etiqueta="Archivar (dar de baja)" discreto mensaje={`¿Archivar ${v.targa}? Quedará de baja y se desactivará en Trasporti y Farmacia.`} />
                      <BotonBorrar accion="vehiculo_eliminar" id={v.id} peligro discreto etiqueta="Eliminar definitivamente…" escribir={v.targa} mensaje={`Esto no se puede deshacer.\nSe borrará ${v.targa} con su foto, sus documentos y su historial.`} />
                    </span>
                  )}
                </span>
              )}
              <div className="veh-card-fila">
                <div className="veh-card-izq">
                  <div className="veh-mini">{v.tieneFoto ? <img src={`/api/vehiculos/${v.id}/foto`} alt="" loading="lazy" /> : <Icono name="vehiculo" size={28} strokeWidth={1.4} />}</div>
                  <div className="veh-card-texto">
                    <span className="veh-placa">{v.pendiente ? "Placa pendiente" : v.targa}</span>
                    <strong>{v.titulo}</strong>
                    <span className="muted" style={{ fontSize: 12 }}>{[v.codigo, v.empresa, v.detalle !== "Sin datos" ? v.detalle : null].filter(Boolean).join(" · ")}</span>
                    <span className="muted" style={{ fontSize: 12 }}>{v.chofer ? <><Icono name="persona" size={12} /> {v.chofer}</> : "Libre hoy"}</span>
                  </div>
                </div>
                <div className="veh-card-chips">
                  <span className={`veh-badge ${v.movimientoClase}`}>{v.movimiento}</span>
                  {!v.activo && <span className="veh-badge veh-gris">Inactivo</span>}
                  {v.estado && v.estado !== "activo" && ESTADOS[v.estado] && <span className={`veh-badge ${ESTADOS[v.estado].c}`}>{ESTADOS[v.estado].t}</span>}
                  {v.apps.includes("trasporti") && v.apps.includes("farmacia") && <span className="veh-badge c-ambas">En las dos apps</span>}
                  {v.apps.includes("trasporti") && <span className="veh-badge c-tras">Trasporti</span>}
                  {v.apps.includes("farmacia") && <span className="veh-badge c-farm">Farmacia</span>}
                  {v.docs.map((d) => <span key={d.tipo} className={`veh-badge ${d.clase}`} title={d.titulo} aria-label={d.titulo}>{d.texto}</span>)}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
