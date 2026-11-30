"use client";

import Link from "next/link";
import { useState } from "react";

export type WorkerCard = {
  id: number;
  nombre: string;
  puesto: string;
  contacto: string;
  activo: boolean;
  acceso: "activo" | "desactivado" | "sin_acceso";
};

const ACCESO = {
  activo: { texto: "Con acceso", clase: "veh-ok" },
  desactivado: { texto: "Acceso desactivado", clase: "veh-mal" },
  sin_acceso: { texto: "Sin acceso", clase: "veh-gris" },
} as const;

// Lista con buscador por nombre, puesto, correo o teléfono.
export default function WorkerList({ items }: { items: WorkerCard[] }) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const shown = needle ? items.filter((w) => `${w.nombre} ${w.puesto} ${w.contacto}`.toLowerCase().includes(needle)) : items;

  return (
    <>
      <div className="veh-herramientas">
        <input type="search" placeholder="Buscar por nombre, puesto, correo o teléfono" aria-label="Buscar trabajador" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {shown.length === 0 ? (
        <p className="muted">{items.length === 0 ? "Todavía no hay trabajadores." : "Nadie coincide con la búsqueda."}</p>
      ) : (
        <div className="veh-grid">
          {shown.map((w) => (
            <Link key={w.id} href={`/trabajadores/${w.id}`} className={w.activo ? "veh-card" : "veh-card inactivo"}>
              <strong>{w.nombre}</strong>
              <span className="muted">{w.puesto}{w.contacto ? ` · ${w.contacto}` : ""}</span>
              <span style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <span className={`veh-badge ${ACCESO[w.acceso].clase}`}>{ACCESO[w.acceso].texto}</span>
                {!w.activo && <span className="veh-badge veh-gris">Inactivo</span>}
              </span>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
