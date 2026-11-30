"use client";

import { useRef, useState } from "react";
import { comprimirImagen, leerComoDataUrl } from "./imagen";

type Lectura = { targa: string | null; vin: string | null; emision: string | null; vence: string | null; numero: string | null; marca: string | null; modelo: string | null; anio: number | null; combustible: string | null };
type Dif = { campo: string; etiqueta: string; actual: string | null; nuevo: string; vacio: boolean };
type Resp = {
  configurado: boolean; leido: boolean; lectura?: Lectura;
  comparacion?: { coincideTarga: boolean | null; coincideVin: boolean | null; bloquear: boolean; diferencias: Dif[]; reemplazo: { existe: boolean; aviso: string | null; requiereConfirmar: boolean } };
  otroVehiculo?: { id: number; targa: string } | null;
  error?: string;
};
type Props = { vehicleId: number; tipo: string; esSeguro: boolean; vence: string; numero: string; inicio: string; tieneDoc: boolean };

// Formulario de un documento: al elegir la foto o el PDF se lee solo y se rellena; el admin ve «Esto leí», corrige y confirma.
export default function FormDocumento(p: Props) {
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const [vence, setVence] = useState(p.vence);
  const [numero, setNumero] = useState(p.numero);
  const [inicio, setInicio] = useState(p.inicio);
  const [data, setData] = useState("");
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState("");
  const [leyendo, setLeyendo] = useState(false);
  const [r, setR] = useState<Resp | null>(null);
  const [aplicar, setAplicar] = useState<Record<string, boolean>>({});
  const [decision, setDecision] = useState<"" | "forzar" | "mover">("");
  const [confirmoReemplazo, setConfirmoReemplazo] = useState(false);

  async function elegir(f: File | undefined) {
    if (!f) return;
    setError(""); setR(null); setDecision(""); setConfirmoReemplazo(false);
    let d: string;
    try {
      if (f.type === "application/pdf") {
        d = await leerComoDataUrl(f);
        if (d.length > 850_000) throw new Error("El PDF pesa demasiado (máximo unos 600 KB). Sube una foto del documento.");
      } else {
        d = await comprimirImagen(f, 1600, 0.72);
        if (d.length > 850_000) d = await comprimirImagen(f, 1100, 0.6);
        if (d.length > 850_000) throw new Error("La imagen sigue pesando demasiado.");
      }
    } catch (e) {
      setData(""); setNombre(""); setError(e instanceof Error ? e.message : "No se pudo leer el archivo");
      return;
    }
    setData(d); setNombre(f.name.slice(0, 120));
    setLeyendo(true);
    try {
      const res = await fetch(`/api/vehiculos/${p.vehicleId}/leer-documento`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tipo: p.tipo, archivo: d }) });
      const j = (await res.json().catch(() => ({}))) as Resp;
      setR(res.ok ? j : { configurado: true, leido: false, error: j.error });
      if (res.ok && j.leido && j.lectura) {
        if (j.lectura.vence) setVence(j.lectura.vence);
        if (j.lectura.emision && p.esSeguro) setInicio(j.lectura.emision);
        if (j.lectura.numero) setNumero(j.lectura.numero);
        // Se marcan solos los datos del vehículo que estaban vacíos; los que cambian un dato existente los decide el admin.
        setAplicar(Object.fromEntries((j.comparacion?.diferencias ?? []).map((x) => [x.campo, x.vacio])));
      }
    } catch {
      setR({ configurado: true, leido: false });
    } finally {
      setLeyendo(false);
    }
  }

  const c = r?.comparacion;
  const bloqueado = Boolean(c?.bloquear) && decision === "" ;
  const necesitaConfirmar = Boolean(c?.reemplazo.requiereConfirmar) && !confirmoReemplazo;
  const l = r?.lectura;

  return (
    <form method="post" action="/api/vehiculos" className="veh-doc-form">
      <input type="hidden" name="accion" value="documento" />
      <input type="hidden" name="id" value={p.vehicleId} />
      <input type="hidden" name="tipo" value={p.tipo} />
      <input type="hidden" name="archivo" value={data} />
      <input type="hidden" name="nombre_original" value={nombre} />
      {r?.leido && l && (
        <>
          <input type="hidden" name="leido" value="1" />
          <input type="hidden" name="lectura_targa" value={l.targa ?? ""} />
          <input type="hidden" name="lectura_vin" value={l.vin ?? ""} />
          {c?.diferencias.map((d) => (
            <span key={d.campo}>
              <input type="hidden" name={`leido_${d.campo}`} value={d.nuevo} />
              {aplicar[d.campo] && <input type="hidden" name={`aplicar_${d.campo}`} value="1" />}
            </span>
          ))}
          {decision === "forzar" && <input type="hidden" name="forzar" value="1" />}
          {decision === "mover" && r.otroVehiculo && <input type="hidden" name="mover_a" value={r.otroVehiculo.id} />}
          {confirmoReemplazo && <input type="hidden" name="confirmo_reemplazo" value="1" />}
        </>
      )}

      <div className="veh-doc-archivo" style={{ gridColumn: "1 / -1" }}>
        <span>Archivo (foto o PDF): se lee solo y rellena los campos</span>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" className="ghost" onClick={() => camara.current?.click()}>📷 Tomar foto</button>
          <button type="button" className="ghost" onClick={() => galeria.current?.click()}>🖼️ Galería o PDF</button>
          {nombre && <span className="muted">Nuevo: {nombre}</span>}
        </div>
        {error && <p className="err" role="alert" style={{ margin: 0 }}>{error}</p>}
        {leyendo && <p className="muted" style={{ margin: 0 }}>⏳ Leyendo el documento…</p>}
        {r && !leyendo && !r.configurado && <p className="muted" style={{ margin: 0 }}>La lectura automática no está activada (falta la clave ANTHROPIC_API_KEY en Vercel). Rellena los datos a mano.</p>}
        {r && !leyendo && r.configurado && !r.leido && <p className="muted" style={{ margin: 0 }}>No pude leer el documento. Rellena los datos a mano o prueba con una foto más clara.</p>}
        <input ref={camara} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void elegir(e.target.files?.[0]); e.target.value = ""; }} />
        <input ref={galeria} type="file" accept="image/*,.pdf" hidden onChange={(e) => { void elegir(e.target.files?.[0]); e.target.value = ""; }} />
      </div>

      {r?.leido && l && c && (
        <div className="card" style={{ gridColumn: "1 / -1", display: "grid", gap: 8 }}>
          <strong>Esto leí</strong>
          <span className="muted" style={{ fontSize: 13 }}>
            {[l.targa && `Placa ${l.targa}`, l.vin && `Telaio ${l.vin}`, l.emision && `Emisión ${l.emision}`, l.vence && `Vence ${l.vence}`, l.numero && `Nº ${l.numero}`, (l.marca || l.modelo) && [l.marca, l.modelo].filter(Boolean).join(" "), l.anio && `Año ${l.anio}`, l.combustible].filter(Boolean).join(" · ") || "Nada claro"}
          </span>
          <span className="muted" style={{ fontSize: 13 }}>Revisa y corrige los campos de abajo antes de guardar.</span>

          {c.bloquear && (
            <div className="err" role="alert" style={{ display: "grid", gap: 6 }}>
              <strong>⚠ Este documento parece de otro vehículo</strong>
              <span>{c.coincideTarga === false ? `La placa del documento (${l.targa}) no es la de este vehículo. ` : ""}{c.coincideVin === false ? `El telaio del documento (${l.vin}) no coincide con el de este vehículo.` : ""}</span>
              {r.otroVehiculo && (
                <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <input type="radio" name="decision" checked={decision === "mover"} onChange={() => setDecision("mover")} /> Es de otra placa: moverlo al vehículo {r.otroVehiculo.targa}
                </label>
              )}
              <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <input type="radio" name="decision" checked={decision === "forzar"} onChange={() => setDecision("forzar")} /> Guardar de todos modos aquí (lo confirmo yo; queda registrado)
              </label>
            </div>
          )}
          {c.reemplazo.aviso && (
            <div className={c.reemplazo.requiereConfirmar ? "err" : "muted"}>
              {c.reemplazo.aviso}
              {c.reemplazo.requiereConfirmar && (
                <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <input type="checkbox" checked={confirmoReemplazo} onChange={(e) => setConfirmoReemplazo(e.target.checked)} /> Sí, reemplazarlo igualmente
                </label>
              )}
            </div>
          )}
          {c.diferencias.length > 0 && (
            <div style={{ display: "grid", gap: 4 }}>
              <strong style={{ fontSize: 13 }}>Datos del vehículo según el documento</strong>
              {c.diferencias.map((d) => (
                <label key={d.campo} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <input type="checkbox" checked={Boolean(aplicar[d.campo])} onChange={(e) => setAplicar({ ...aplicar, [d.campo]: e.target.checked })} />
                  {d.etiqueta}: {d.vacio ? <>completar con <b>{d.nuevo}</b></> : <>cambiar <s>{d.actual}</s> por <b>{d.nuevo}</b> (son distintos: confirma si el documento es el correcto)</>}
                </label>
              ))}
            </div>
          )}
        </div>
      )}

      {p.esSeguro && <label>Inicio<input name="inicio" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>}
      <label>Vence<input name="vence" type="date" value={vence} onChange={(e) => setVence(e.target.value)} /></label>
      <label>Número<input name="numero" value={numero} maxLength={60} onChange={(e) => setNumero(e.target.value)} /></label>
      <span style={{ display: "flex", gap: 8 }}>
        <button type="submit" disabled={leyendo || bloqueado || necesitaConfirmar}>Guardar</button>
        {p.tieneDoc && <button className="ghost" type="submit" formAction="/api/vehiculos" name="accion" value="quitar_documento">Borrar</button>}
      </span>
    </form>
  );
}
