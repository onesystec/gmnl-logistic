"use client";

import Link from "next/link";
import { useState } from "react";

export type VehicleCard = {
  id: number;
  targa: string;
  titulo: string; // marca y modelo
  detalle: string; // tipo · año · chofer
  activo: boolean;
  movimiento: string; // texto: En marcha, Parado, Sin señal, Sin GPS
  movimientoClase: string; // veh-ok, veh-aviso, veh-gris
  avisoTexto: string | null;
  avisoClase: string | null;
  apps: string[]; // ids de las apps en las que se ve
  tieneGps: boolean;
};

export type AppOpcion = { id: string; nombre: string };

// Lista con buscador por matrícula, marca, modelo o chofer.
export default function VehicleList({ items, apps }: { items: VehicleCard[]; apps: AppOpcion[] }) {
  const [q, setQ] = useState("");
  const [app, setApp] = useState("");
  const [gps, setGps] = useState("");
  const needle = q.trim().toLowerCase().replace(/\s+/g, "");
  const shown = items
    .filter((v) => !needle || `${v.targa}${v.titulo}${v.detalle}`.toLowerCase().replace(/\s+/g, "").includes(needle))
    .filter((v) => !app || v.apps.includes(app))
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
        <select value={gps} onChange={(e) => setGps(e.target.value)} aria-label="Filtrar por GPS">
          <option value="">Con y sin GPS</option>
          <option value="con">Con GPS</option>
          <option value="sin">Sin GPS</option>
        </select>
      </div>
      {shown.length === 0 ? (
        <p className="muted">{items.length === 0 ? "Todavía no hay vehículos. Añade el primero." : "Ningún vehículo coincide con la búsqueda."}</p>
      ) : (
        <div className="veh-grid">
          {shown.map((v) => (
            <Link key={v.id} href={`/flota/${v.id}`} className={v.activo ? "veh-card" : "veh-card inactivo"}>
              <span className="veh-placa">{v.targa}</span>
              <strong>{v.titulo}</strong>
              <span className="muted">{v.detalle}</span>
              <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <span className={`veh-badge ${v.movimientoClase}`}>{v.movimiento}</span>
                {!v.activo && <span className="veh-badge veh-gris">Inactivo</span>}
                <span className={`veh-badge ${v.tieneGps ? "veh-ok" : "veh-gris"}`}>{v.tieneGps ? "GPS" : "Sin GPS"}</span>
                {v.apps.length > 0 && <span className="veh-badge veh-gris">{v.apps.length} {v.apps.length === 1 ? "app" : "apps"}</span>}
                {v.avisoTexto && <span className={`veh-badge ${v.avisoClase}`}>{v.avisoTexto}</span>}
              </span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
