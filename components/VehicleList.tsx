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
};

// Lista con buscador por matrícula, marca, modelo o chofer.
export default function VehicleList({ items }: { items: VehicleCard[] }) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase().replace(/\s+/g, "");
  const shown = needle
    ? items.filter((v) => `${v.targa}${v.titulo}${v.detalle}`.toLowerCase().replace(/\s+/g, "").includes(needle))
    : items;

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
                {v.avisoTexto && <span className={`veh-badge ${v.avisoClase}`}>{v.avisoTexto}</span>}
              </span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
