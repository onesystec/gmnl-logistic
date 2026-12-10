"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import type { EstadoDia } from "@/lib/asistencia";
import FotoMarco from "./FotoMarco";
import { Icono } from "./Iconos";

export type FilaAsistencia = {
  clave: string; app: "express" | "salute"; chofer: string; nombre: string; fichaId: number | null; foto: string | null;
  dias: Record<string, EstadoDia>; total: number;
  manual: Record<string, { nota: string | null; usuario: string; original: EstadoDia }>; // días corregidos a mano
};
export type SeccionAsistencia = { id: string; titulo: string; tono: string; nota?: string; filas: FilaAsistencia[] };

const LETRA = ["D", "L", "M", "X", "J", "V", "S"];
const TEXTO: Record<Exclude<EstadoDia, null>, string> = { trabajo: "Trabajó", falta: "Falta injustificada", vacaciones: "Vacaciones", justificada: "Ausencia justificada", descanso: "Descanso", pendiente: "Permiso por revisar" };
const OPCIONES: Exclude<EstadoDia, null | "pendiente">[] = ["trabajo", "falta", "justificada", "vacaciones", "descanso"];
const diaSemana = (iso: string) => new Date(`${iso}T12:00:00Z`).getUTCDay();
const fechaLarga = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });

type Edicion = { fila: FilaAsistencia; dia: string; x: number; y: number };

// Cuadro del mes: una fila por chofer, una casilla por día, con totales. Tocando una casilla se corrige ese día a mano
// (queda guardado en GMNL, con nota y quién lo hizo; Express y Salute no cambian).
export default function AsistenciaTabla({ dias, hoy, feriados, secciones }: { dias: string[]; hoy: string; feriados: string[]; secciones: SeccionAsistencia[] }) {
  const router = useRouter();
  const fer = new Set(feriados);
  const finde = (d: string) => diaSemana(d) === 0 || diaSemana(d) === 6 || fer.has(d);
  const [ed, setEd] = useState<Edicion | null>(null);
  const [nota, setNota] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!ed) return;
    const t = (e: KeyboardEvent) => { if (e.key === "Escape") setEd(null); };
    document.addEventListener("keydown", t);
    return () => document.removeEventListener("keydown", t);
  }, [ed]);

  const abrir = (e: React.MouseEvent<HTMLButtonElement>, fila: FilaAsistencia, dia: string) => {
    const r = e.currentTarget.getBoundingClientRect();
    const ancho = 280, alto = 330;
    setNota(fila.manual[dia]?.nota ?? "");
    setError(null);
    setEd({ fila, dia, x: Math.min(Math.max(8, r.left - ancho / 2), window.innerWidth - ancho - 8), y: r.bottom + alto > window.innerHeight ? Math.max(8, r.top - alto - 6) : r.bottom + 6 });
  };

  async function guardar(estado: EstadoDia) {
    if (!ed) return;
    setGuardando(true); setError(null);
    try {
      const r = await fetch("/api/asistencia", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ app: ed.fila.app, chofer: ed.fila.chofer, fecha: ed.dia, estado, nota }) });
      const j = (await r.json().catch(() => ({}))) as { error?: string };
      if (!r.ok) throw new Error(j.error ?? "No se pudo guardar.");
      setEd(null);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setGuardando(false);
    }
  }

  const actual = ed ? ed.fila.dias[ed.dia] ?? null : null;
  const corregido = ed ? ed.fila.manual[ed.dia] : undefined;

  return (
    <div className="asis-caja">
      <p className="asis-ayuda"><Icono name="editar" size={14} /> Toca una casilla para corregir ese día a mano (por ejemplo, si un chofer trabajó y no se registró). La corrección se guarda en GMNL con una nota y se marca con un borde; Express y Salute no cambian.</p>
      <table className="asis" style={{ ["--n" as string]: dias.length }}>
        <thead>
          <tr>
            <th className="asis-nombre">Trabajador</th>
            {dias.map((d) => (
              <th key={d} className={`${finde(d) ? "finde" : ""}${d === hoy ? " hoy" : ""}`}>
                <small>{LETRA[diaSemana(d)]}</small>{Number(d.slice(8))}
              </th>
            ))}
            <th className="asis-total">Días</th>
          </tr>
        </thead>
        {secciones.map((s) => (
          <tbody key={s.id} className={s.tono}>
            <tr className="asis-sec">
              <td colSpan={dias.length + 2}><strong>{s.titulo}</strong> · {s.filas.length}{s.nota ? <span className="muted"> · {s.nota}</span> : null}</td>
            </tr>
            {s.filas.length === 0 && <tr><td colSpan={dias.length + 2} className="muted asis-vacio">Sin datos este mes.</td></tr>}
            {s.filas.map((f) => (
              <tr key={f.clave}>
                <td className="asis-nombre">
                  <span className="asis-persona">
                    <FotoMarco src={f.foto} tipo="persona" clase="asis-foto" />
                    {f.fichaId ? <Link href={`/trabajadores/${f.fichaId}`}>{f.nombre}</Link> : <span title="Sin ficha en GMNL con este nombre">{f.nombre}</span>}
                  </span>
                </td>
                {dias.map((d) => {
                  const e = f.dias[d] ?? null;
                  const futuro = d > hoy;
                  const m = f.manual[d];
                  const titulo = `${Number(d.slice(8))}/${d.slice(5, 7)} · ${futuro && e === "trabajo" ? "Servicio programado" : e ? TEXTO[e] : futuro ? "Todavía no" : "Sin registro"}${m ? ` · corregido a mano por ${m.usuario}${m.nota ? `: ${m.nota}` : ""}` : ""}`;
                  return (
                    <td key={d} className={finde(d) ? "finde" : ""}>
                      <button type="button" className={`asis-c ${futuro && e === "trabajo" ? "programado" : e ?? (futuro ? "futuro" : "vacio")}${m ? " manual" : ""}`} title={titulo} aria-label={`${f.nombre}, ${titulo}. Corregir`} onClick={(ev) => abrir(ev, f, d)} />
                    </td>
                  );
                })}
                <td className="asis-total"><strong>{f.total}</strong></td>
              </tr>
            ))}
          </tbody>
        ))}
      </table>
      <div className="asis-leyenda">
        <span><i className="asis-c trabajo" /> Trabajó</span>
        <span><i className="asis-c falta" /> Falta injustificada</span>
        <span><i className="asis-c justificada" /> Ausencia justificada</span>
        <span><i className="asis-c vacaciones" /> Vacaciones</span>
        <span><i className="asis-c descanso" /> Descanso</span>
        <span><i className="asis-c pendiente" /> Permiso por revisar</span>
        <span><i className="asis-c programado" /> Programado</span>
        <span><i className="asis-c vacio" /> Sin registro</span>
        <span><i className="asis-c trabajo manual" /> Corregido a mano</span>
        <span><i className="asis-finde">S D</i> sábado, domingo y feriado</span>
      </div>

      {ed && createPortal(
        <div className="asis-edit-fondo" onClick={() => setEd(null)}>
          <div className="asis-edit" role="dialog" aria-modal="true" aria-label="Corregir asistencia" style={{ left: ed.x, top: ed.y }} onClick={(e) => e.stopPropagation()}>
            <div className="asis-edit-cab">
              <strong>{ed.fila.nombre}</strong>
              <span>{fechaLarga(ed.dia)}</span>
              <small>
                {corregido ? <>Ahora: {actual ? TEXTO[actual] : "—"} (a mano, por {corregido.usuario}) · en la app: {corregido.original ? TEXTO[corregido.original] : "sin registro"}</> : <>Según {ed.fila.app === "express" ? "Express" : "Salute"}: {actual ? TEXTO[actual] : "sin registro"}</>}
              </small>
            </div>
            <div className="asis-edit-ops">
              {OPCIONES.map((o) => (
                <button key={o} type="button" disabled={guardando} aria-pressed={!!corregido && actual === o} onClick={() => void guardar(o)}>
                  <i className={`asis-c ${o}`} /> {TEXTO[o]}
                </button>
              ))}
            </div>
            <label className="asis-edit-nota">Nota (opcional)
              <input value={nota} onChange={(e) => setNota(e.target.value)} maxLength={200} placeholder="Ej.: trabajó, no se registró el servicio" />
            </label>
            {error && <p className="err" style={{ margin: 0 }}>{error}</p>}
            <div className="asis-edit-pie">
              {corregido && <button type="button" className="ghost" disabled={guardando} onClick={() => void guardar(null)}>Quitar corrección</button>}
              <button type="button" className="ghost" onClick={() => setEd(null)}>Cancelar</button>
            </div>
          </div>
        </div>,
        document.body,
      )}
    </div>
  );
}
