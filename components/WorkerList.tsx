"use client";

import Link from "next/link";
import { useState } from "react";
import BarraActivacion from "./BarraActivacion";
import { Icono, Vacio } from "./Iconos";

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
};

const ACCESO = {
  activo: { texto: "Con acceso", clase: "veh-ok" },
  desactivado: { texto: "Acceso desactivado", clase: "veh-mal" },
  sin_acceso: { texto: "Sin acceso", clase: "veh-gris" },
} as const;

// Lista con buscador por nombre, puesto, correo o teléfono.
export default function WorkerList({ items, puedeActivar = false }: { items: WorkerCard[]; puedeActivar?: boolean }) {
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<number[]>([]);
  const needle = q.trim().toLowerCase();
  const shown = needle ? items.filter((w) => `${w.nombre} ${w.puesto} ${w.contacto}`.toLowerCase().includes(needle)) : items;

  return (
    <>
      <div className="veh-herramientas">
        <input type="search" placeholder="Buscar por nombre, puesto, correo o teléfono" aria-label="Buscar trabajador" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {puedeActivar && (
        <div style={{ display: "grid", gap: 8, marginBottom: 12 }}>
          <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
            <input type="checkbox" checked={shown.length > 0 && shown.every((w) => sel.includes(w.id))} onChange={(e) => setSel(e.target.checked ? [...new Set([...sel, ...shown.map((w) => w.id)])] : sel.filter((id) => !shown.some((w) => w.id === id)))} />
            Seleccionar todos los que se ven ({shown.length})
          </label>
          <BarraActivacion entidad="trabajadores" ids={sel} onLimpiar={() => setSel([])} />
        </div>
      )}
      {shown.length === 0 ? (
        <Vacio icono="persona">{items.length === 0 ? "Todavía no hay trabajadores." : "Nadie coincide con la búsqueda."}</Vacio>
      ) : (
        <div className="veh-grid">
          {shown.map((w) => (
            <Link key={w.id} href={`/trabajadores/${w.id}`} className={w.activo ? "veh-card" : "veh-card inactivo"} style={{ position: "relative" }}>
              {puedeActivar && (
                <input type="checkbox" aria-label={`Seleccionar ${w.nombre}`} checked={sel.includes(w.id)} style={{ position: "absolute", top: 8, right: 6, zIndex: 2, width: 18, height: 18 }}
                  onClick={(e) => e.stopPropagation()} onChange={(e) => setSel(e.target.checked ? [...sel, w.id] : sel.filter((x) => x !== w.id))} />
              )}
              <div className="veh-card-fila">
                <div className="veh-card-izq">
                  <div className="veh-mini">{w.tieneFoto ? <img src={`/api/trabajadores/${w.id}/foto`} alt="" loading="lazy" /> : <Icono name="persona" size={28} strokeWidth={1.4} />}</div>
                  <div className="veh-card-texto">
                    <strong>{w.nombre}</strong>
                    <span className="muted" style={{ fontSize: 12 }}>{w.puesto}{w.contacto ? ` · ${w.contacto}` : ""}</span>
                  </div>
                </div>
                <div className="veh-card-chips">
                  <span className={`veh-badge ${ACCESO[w.acceso].clase}`}>{ACCESO[w.acceso].texto}</span>
                  {!w.activo && <span className="veh-badge veh-gris">Inactivo</span>}
                  {w.apps.includes("trasporti") && w.apps.includes("farmacia") && <span className="veh-badge c-ambas">En las dos apps</span>}
                  {w.apps.includes("trasporti") && <span className="veh-badge c-tras">Trasporti</span>}
                  {w.apps.includes("farmacia") && <span className="veh-badge c-farm">Farmacia</span>}
                  {w.docs.map((d) => <span key={d.tipo} className={`veh-badge ${d.clase}`} title={d.titulo} aria-label={d.titulo}>{d.texto}</span>)}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  );
}
