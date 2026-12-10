"use client";

import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icono } from "./Iconos";
import type { Bucket, ExpressDetalle, SaluteChofer } from "@/lib/lecturaApps";

const eur = (n: number | null | undefined, dec = 2) => (n == null ? "—" : new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", minimumFractionDigits: dec, maximumFractionDigits: dec }).format(n));
const num = (n: number | null | undefined, dec = 0) => (n == null ? "—" : new Intl.NumberFormat("es-ES", { maximumFractionDigits: dec }).format(n));
const hm = (min: number) => `${Math.floor(min / 60)}:${String(Math.round(min % 60)).padStart(2, "0")}`;
const fecha = (iso: string) => new Date(iso).toLocaleDateString("es-ES", { weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Rome" });

type Props = { titulo: string; subtitulo: string; children: ReactNode; contenido: () => ReactNode };

// Botón que abre un panel con el resumen de pago del chofer (como en la app de origen). Escape o tocar fuera cierra.
function Panel({ titulo, subtitulo, children, contenido }: Props) {
  const [abierto, setAbierto] = useState(false);
  useEffect(() => {
    if (!abierto) return;
    const t = (e: KeyboardEvent) => { if (e.key === "Escape") setAbierto(false); };
    document.addEventListener("keydown", t);
    return () => document.removeEventListener("keydown", t);
  }, [abierto]);
  return (
    <>
      <button type="button" className="pago-abrir" onClick={() => setAbierto(true)} title="Ver el resumen de pago">
        {children}<span className="pago-abrir-ir">Ver resumen <Icono name="flecha" size={13} /></span>
      </button>
      {abierto && createPortal(
        <div className="lv-rapida-fondo" onClick={() => setAbierto(false)}>
          <aside className="lv-rapida pago-panel" role="dialog" aria-modal="true" aria-label={titulo} onClick={(e) => e.stopPropagation()}>
            <header className="pago-panel-cab">
              <div><h2>{titulo}</h2><span>{subtitulo}</span></div>
              <button type="button" className="lv-icono" aria-label="Cerrar" onClick={() => setAbierto(false)}><Icono name="cerrar" size={18} /></button>
            </header>
            <div className="pago-panel-cuerpo">{contenido()}</div>
          </aside>
        </div>,
        document.body,
      )}
    </>
  );
}

const Kpi = ({ t, v, s }: { t: string; v: string; s?: string }) => <div className="pago-kpi"><span>{t}</span><strong>{v}</strong>{s && <small>{s}</small>}</div>;
const filaBucket = (t: string, b: Bucket | undefined) => (b && (b.servicios || b.pago) ? <tr key={t}><td>{t}</td><td>{num(b.servicios)}</td><td>{num(b.km)}</td><td>{num(b.horas, 1)}</td><td className="num">{eur(b.pago)}</td></tr> : null);

function ContenidoExpress({ mes, driverId }: { mes: string; driverId: string }) {
  const [d, setD] = useState<ExpressDetalle | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let vivo = true;
    fetch(`/api/pagos/express?mes=${mes}&chofer=${driverId}`, { cache: "no-store" })
      .then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error ?? "No se pudo leer"); return j as ExpressDetalle; })
      .then((j) => { if (vivo) setD(j); })
      .catch((e: unknown) => { if (vivo) setError(e instanceof Error ? e.message : "No se pudo leer"); });
    return () => { vivo = false; };
  }, [mes, driverId]);
  if (error) return <p className="err">{error}</p>;
  if (!d) return <p className="muted pago-cargando">Leyendo «Pago a choferes» de Express…</p>;
  const c = d.chofer;
  if (!c) return <p className="muted">Sin servicios pagables este mes.</p>;
  const g = c.desglose;
  return (
    <>
      <div className="pago-kpis">
        <Kpi t="Total a pagar (aprox.)" v={eur(c.total)} />
        <Kpi t="Servicios" v={num(c.servicios)} s={g?.validaciones.viajesIncluidos ? `${g.validaciones.viajesIncluidos} dentro de viajes` : undefined} />
        <Kpi t="Km" v={num(c.km)} s={g?.tarifas?.kmh ? `pago a ${g.tarifas.kmh} km/h` : undefined} />
        <Kpi t="Días trabajados" v={num(c.asistencia?.trabajados)} s={c.asistencia ? `${c.asistencia.noTrabajados} faltas · ${c.asistencia.justificados} justificados` : undefined} />
      </div>
      {g && (
        <>
          <h3 className="pago-tit">Desglose</h3>
          <table className="pago-mini">
            <thead><tr><th>Concepto</th><th>Servicios</th><th>Km</th><th>Horas</th><th className="num">Pago</th></tr></thead>
            <tbody>
              {filaBucket("Día · por km", g.dia.porKm)}{filaBucket("Día · tiempo de ruta", g.dia.porRuta)}{filaBucket("Día · por horas", g.dia.porHoras)}
              {filaBucket("Noche · por km", g.noche.porKm)}{filaBucket("Noche · tiempo de ruta", g.noche.porRuta)}{filaBucket("Noche · por horas", g.noche.porHoras)}
              {g.espera.pago > 0 && <tr><td>Espera</td><td>{num(g.espera.servicios)}</td><td /><td>{num(g.espera.horas, 1)}</td><td className="num">{eur(g.espera.pago)}</td></tr>}
              {g.reperibilidad.pago > 0 && <tr><td>Reperibilità</td><td>{num(g.reperibilidad.salidas)}</td><td /><td /><td className="num">{eur(g.reperibilidad.pago)}</td></tr>}
              {g.adicionales.count > 0 && <tr><td>Trabajos adicionales</td><td>{num(g.adicionales.count)}</td><td /><td>{num(g.adicionales.horas, 1)}</td><td className="num">{eur(g.adicionales.pago)}</td></tr>}
            </tbody>
            <tfoot><tr><td>Total</td><td>{num(c.servicios)}</td><td>{num(c.km)}</td><td /><td className="num">{eur(c.total)}</td></tr></tfoot>
          </table>
          {(g.validaciones.serviciosSinKm > 0 || g.validaciones.kmARevisar > 0 || g.validaciones.horasPorAprobar > 0) && (
            <p className="pago-aviso">⚠️ {[g.validaciones.serviciosSinKm && `${g.validaciones.serviciosSinKm} sin km`, g.validaciones.kmARevisar && `${g.validaciones.kmARevisar} km por revisar`, g.validaciones.horasPorAprobar && `${g.validaciones.horasPorAprobar} horas por aprobar`].filter(Boolean).join(" · ")}: el importe puede cambiar en Express.</p>
          )}
        </>
      )}
      <h3 className="pago-tit">Servicios ({d.servicios.length})</h3>
      <table className="pago-mini">
        <thead><tr><th>Fecha</th><th>Servicio</th><th>Km</th><th className="num">Pago</th></tr></thead>
        <tbody>
          {d.servicios.map((s) => (
            <tr key={s.id}>
              <td>{fecha(s.fecha)}</td>
              <td><strong>{s.codigo}</strong><small className="pago-sub">{[s.cliente, s.destinazione].filter(Boolean).join(" → ")}{s.incluidoEnViaje && s.viajeCodigo ? ` · en viaje ${s.viajeCodigo}` : ""}</small></td>
              <td>{num(s.km)}</td>
              <td className="num">{s.incluidoEnViaje ? <span className="muted">en viaje</span> : eur(s.total)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

function ContenidoSalute({ c, tarifaNeto }: { c: SaluteChofer; tarifaNeto: number | null }) {
  const dias = c.dias.filter((d) => d.giros > 0 || d.minutos > 0 || d.permiso);
  return (
    <>
      <div className="pago-kpis">
        <Kpi t="Estipendio neto (aprox.)" v={eur(c.neto)} s={c.bruto != null ? `bruto ${eur(c.bruto)}` : undefined} />
        <Kpi t="Giros" v={num(c.giros)} s={`${dias.filter((d) => d.giros > 0).length} días de giro`} />
        <Kpi t="Horas de ruta" v={hm(c.minutos)} s={c.minutos_carga ? `+ ${hm(c.minutos_carga)} de carga` : undefined} />
        <Kpi t="Bultos" v={num(c.bultos)} s={tarifaNeto ? `tarifa ${eur(tarifaNeto)}/h neto` : undefined} />
      </div>
      <h3 className="pago-tit">Día por día</h3>
      <table className="pago-mini">
        <thead><tr><th>Día</th><th>Giros</th><th>Ruta</th><th>Carga</th><th>Bultos</th></tr></thead>
        <tbody>
          {dias.map((d) => (
            <tr key={d.fecha}>
              <td>{fecha(`${d.fecha}T12:00:00Z`)}</td>
              <td>{d.permiso && !d.giros ? <span className="veh-badge veh-aviso">{d.permiso}</span> : <>{d.giros}<small className="pago-sub">{d.detalle.map((g) => g.codigo).join(" · ")}</small></>}</td>
              <td>{d.minutos ? hm(d.minutos) : "—"}</td>
              <td>{d.minutos_carga ? hm(d.minutos_carga) : "—"}</td>
              <td>{d.bultos || "—"}</td>
            </tr>
          ))}
        </tbody>
        <tfoot><tr><td>Total</td><td>{c.giros}</td><td>{hm(c.minutos)}</td><td>{hm(c.minutos_carga)}</td><td>{num(c.bultos)}</td></tr></tfoot>
      </table>
    </>
  );
}

export function DetalleExpress({ mes, mesTexto, driverId, nombre, children }: { mes: string; mesTexto: string; driverId: string; nombre: string; children: ReactNode }) {
  return <Panel titulo={nombre} subtitulo={`ONE DRIVER Express · Pago a choferes · ${mesTexto}`} contenido={() => <ContenidoExpress mes={mes} driverId={driverId} />}>{children}</Panel>;
}

export function DetalleSalute({ mesTexto, chofer, tarifaNeto, nombre, children }: { mesTexto: string; chofer: SaluteChofer; tarifaNeto: number | null; nombre: string; children: ReactNode }) {
  return <Panel titulo={nombre} subtitulo={`One Driver Salute · Horas y giros · ${mesTexto}`} contenido={() => <ContenidoSalute c={chofer} tarifaNeto={tarifaNeto} />}>{children}</Panel>;
}
