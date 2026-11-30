"use client";

import Link from "next/link";
import { useState } from "react";
import BarraActivacion from "./BarraActivacion";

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
        <p className="muted">{items.length === 0 ? "Todavía no hay vehículos. Añade el primero." : "Ningún vehículo coincide con la búsqueda."}</p>
      ) : (
        <div className="veh-grid">
          {shown.map((v) => (
            <Link key={v.id} href={`/flota/${v.id}`} className={v.activo ? "veh-card" : "veh-card inactivo"} style={{ position: "relative" }}>
              {puedeActivar && (
                <input type="checkbox" aria-label={`Seleccionar ${v.targa}`} checked={sel.includes(v.id)} style={{ position: "absolute", top: 8, left: 8, zIndex: 2, width: 20, height: 20 }}
                  onClick={(e) => e.stopPropagation()} onChange={(e) => setSel(e.target.checked ? [...sel, v.id] : sel.filter((x) => x !== v.id))} />
              )}
              <div className="veh-foto">{v.tieneFoto ? <img src={`/api/vehiculos/${v.id}/foto`} alt="" loading="lazy" /> : <span aria-hidden="true">🚐</span>}</div>
              <span className="veh-placa">{v.pendiente ? "Placa pendiente" : v.targa}</span>
              {(v.codigo || v.empresa) && <span className="muted" style={{ fontSize: 12 }}>{[v.codigo, v.empresa].filter(Boolean).join(" · ")}</span>}
              <strong>{v.titulo}</strong>
              <span className="muted">{v.detalle}</span>
              <span className="muted" style={{ fontSize: 12 }}>{v.chofer ? `👤 ${v.chofer}` : "Libre hoy"}</span>
              <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <span className={`veh-badge ${v.movimientoClase}`}>{v.movimiento}</span>
                {!v.activo && <span className="veh-badge veh-gris">Inactivo</span>}
                {v.estado && v.estado !== "activo" && ESTADOS[v.estado] && <span className={`veh-badge ${ESTADOS[v.estado].c}`}>{ESTADOS[v.estado].t}</span>}
                {v.apps.length > 0 && <span className="veh-badge veh-gris">{v.apps.length} {v.apps.length === 1 ? "app" : "apps"}</span>}
                {v.apps.includes("trasporti") && <span className="veh-badge veh-ok">Trasporti</span>}
                {v.apps.includes("farmacia") && <span className="veh-badge veh-ok">Farmacia</span>}
              </span>
              <span style={{ display: "flex", gap: 4, flexWrap: "wrap" }} aria-label="Documentos del vehículo">
                {v.docs.map((d) => <span key={d.tipo} className={`veh-badge ${d.clase}`} title={d.titulo} aria-label={d.titulo} style={{ fontSize: 11 }}>{d.texto}</span>)}
              </span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
