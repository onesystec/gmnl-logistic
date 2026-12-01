"use client";

import { useRef, useState } from "react";
import { Icono } from "./Iconos";
import { comprimirImagen, leerComoDataUrl } from "./imagen";

type Lectura = { targa: string | null; vin: string | null; emision: string | null; vence: string | null; numero: string | null; marca: string | null; modelo: string | null; anio: number | null; combustible: string | null; titular: string | null; primeraMatricula: string | null; fechaRegistro: string | null; ultimaRevision: string | null };
type Veh = { targa: string; vin: string | null; marca: string | null; modelo: string | null; anio: number | null; combustible: string | null; titular: string | null; fechaCompra: string | null };
type Dif = { campo: string; etiqueta: string; actual: string | null; nuevo: string; vacio: boolean };
type Resp = {
  configurado: boolean; leido: boolean; vacia?: boolean; mensajeVacia?: string | null; tipoDistinto?: string | null; lectura?: Lectura;
  comparacion?: { coincideTarga: boolean | null; coincideVin: boolean | null; bloquear: boolean; diferencias: Dif[]; revision: { ultima: string | null; proxima: string; desde: "ultima" | "matricula" } | null; reemplazo: { existe: boolean; aviso: string | null; requiereConfirmar: boolean } };
  otroVehiculo?: { id: number; targa: string } | null;
  vehiculo?: Veh;
  error?: string;
};
type Props = { vehicleId: number; tipo: string; esSeguro: boolean; esLibretto?: boolean; vence: string; numero: string; inicio: string; tieneDoc: boolean };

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
  const [mini, setMini] = useState("");
  const [sinDatosOk, setSinDatosOk] = useState(false);
  const [aplicarRevision, setAplicarRevision] = useState(false);

  async function elegir(f: File | undefined) {
    if (!f) return;
    setError(""); setR(null); setSinDatosOk(false); setMini(""); setDecision(""); setConfirmoReemplazo(false);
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
    if (f.type !== "application/pdf") { try { setMini(await comprimirImagen(f, 240, 0.6)); } catch { setMini(""); } }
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
        setAplicarRevision(Boolean(j.comparacion?.revision));
      }
    } catch {
      setR({ configurado: true, leido: false });
    } finally {
      setLeyendo(false);
    }
  }

  const c = r?.comparacion;
  const errorVacio = Boolean(r && !leyendo && r.configurado && (!r.leido || r.vacia));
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
      <input type="hidden" name="miniatura" value={mini} />
      {errorVacio && <input type="hidden" name="lectura_vacia" value="1" />}
      {errorVacio && sinDatosOk && <input type="hidden" name="confirmo_sin_datos" value="1" />}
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
          {aplicarRevision && c?.revision && (
            <>
              <input type="hidden" name="aplicar_revision" value="1" />
              <input type="hidden" name="leido_revision_ultima" value={c.revision.ultima ?? ""} />
              <input type="hidden" name="leido_revision_vence" value={c.revision.proxima} />
            </>
          )}
          {decision === "forzar" && <input type="hidden" name="forzar" value="1" />}
          {decision === "mover" && r.otroVehiculo && <input type="hidden" name="mover_a" value={r.otroVehiculo.id} />}
          {confirmoReemplazo && <input type="hidden" name="confirmo_reemplazo" value="1" />}
        </>
      )}

      <div className="veh-doc-archivo" style={{ gridColumn: "1 / -1" }}>
        <span>Archivo (foto o PDF): se lee solo y rellena los campos</span>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" className="ghost" onClick={() => camara.current?.click()}><Icono name="camara" size={16} /> Tomar foto</button>
          <button type="button" className="ghost" onClick={() => galeria.current?.click()}><Icono name="galeria" size={16} /> Galería o PDF</button>
          {nombre && <span className="muted">Nuevo: {nombre}</span>}
        </div>
        {error && <p className="err" role="alert" style={{ margin: 0 }}>{error}</p>}
        {leyendo && <p className="muted" style={{ margin: 0 }}>Leyendo el documento…</p>}
        {r && !leyendo && !r.configurado && <p className="muted" style={{ margin: 0 }}>La lectura automática no está activada (falta la clave ANTHROPIC_API_KEY en Vercel). Rellena los datos a mano.</p>}
        {errorVacio && (
          <div className="err-caja" role="alert">
            <strong style={{ color: "var(--bad)" }}><Icono name="alerta" size={16} /> No se pudo leer ningún dato</strong>
            <span>{r?.mensajeVacia ?? "Este archivo no parece un documento de este vehículo (no se encontraron datos: placa, telaio, marca, modelo, fechas…). Sube otra foto más nítida o el documento correcto."}</span>
            {!sinDatosOk ? (
              <button type="button" className="ghost" style={{ justifySelf: "start" }} onClick={() => { if (window.confirm("¿Guardar el archivo aunque no se haya leído ningún dato? Queda anotado en Actividad.")) setSinDatosOk(true); }}>
                Guardar de todos modos sin datos
              </button>
            ) : <span className="muted">Confirmado: se guardará sin datos leídos (queda anotado).</span>}
          </div>
        )}
        {r && !leyendo && r.leido && !r.vacia && r.tipoDistinto && <div className="aviso-caja" role="status"><Icono name="alerta" size={16} /> {r.tipoDistinto}</div>}
        <input ref={camara} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void elegir(e.target.files?.[0]); e.target.value = ""; }} />
        <input ref={galeria} type="file" accept="image/*,.pdf" hidden onChange={(e) => { void elegir(e.target.files?.[0]); e.target.value = ""; }} />
      </div>

      {r?.leido && !r.vacia && l && c && (
        <div className="card" style={{ gridColumn: "1 / -1", display: "grid", gap: 8 }}>
          <strong>Esto leí</strong>
          <TablaLeido l={l} v={r.vehiculo} />
          <span className="muted" style={{ fontSize: 13 }}>Revisa y corrige los campos de abajo antes de guardar.</span>

          {c.bloquear && (
            <div className="err" role="alert" style={{ display: "grid", gap: 6 }}>
              <strong><Icono name="alerta" size={16} /> Este documento parece de otro vehículo</strong>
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
          {c.revision && (
            <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <input type="checkbox" checked={aplicarRevision} onChange={(e) => setAplicarRevision(e.target.checked)} />
              Anotar en «Revisión»: {c.revision.ultima ? `última ${c.revision.ultima}, ` : ""}próxima {c.revision.proxima} (ESTIMADA: {c.revision.desde === "ultima" ? "última + 2 años" : "matriculación + 4 años"})
            </label>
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
      {p.esLibretto ? <p className="muted" style={{ margin: 0, alignSelf: "end" }}>Sin vencimiento (la carta de circulación no caduca)</p> : <label>Vence<input name="vence" type="date" value={vence} onChange={(e) => setVence(e.target.value)} /></label>}
      <label>Número<input name="numero" value={numero} maxLength={60} onChange={(e) => setNumero(e.target.value)} /></label>
      <span style={{ display: "flex", gap: 8 }}>
        <button type="submit" disabled={leyendo || bloqueado || necesitaConfirmar || (errorVacio && !sinDatosOk)}>Guardar</button>
        {p.tieneDoc && <button className="ghost" type="submit" formAction="/api/vehiculos" name="accion" value="quitar_documento">Borrar</button>}
      </span>
    </form>
  );
}

const FILAS: { k: keyof Lectura; v?: keyof Veh; etiqueta: string }[] = [
  { k: "targa", v: "targa", etiqueta: "Placa" }, { k: "vin", v: "vin", etiqueta: "Telaio (VIN)" }, { k: "marca", v: "marca", etiqueta: "Marca" },
  { k: "modelo", v: "modelo", etiqueta: "Modelo" }, { k: "anio", v: "anio", etiqueta: "Año" }, { k: "combustible", v: "combustible", etiqueta: "Combustible" },
  { k: "titular", v: "titular", etiqueta: "Titular" }, { k: "primeraMatricula", etiqueta: "Primera matriculación" }, { k: "fechaRegistro", v: "fechaCompra", etiqueta: "Fecha de registro" },
  { k: "emision", etiqueta: "Emisión / inicio" }, { k: "vence", etiqueta: "Vencimiento" }, { k: "ultimaRevision", etiqueta: "Última revisión" }, { k: "numero", etiqueta: "Número" },
];
const norm = (x: unknown) => String(x ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

// «Esto leí»: todo lo leído, y qué pasa con cada campo en la ficha (se rellena / ya coincide / es distinto).
function TablaLeido({ l, v }: { l: Lectura; v?: Veh }) {
  const filas = FILAS.filter((f) => l[f.k] !== null && l[f.k] !== "");
  if (filas.length === 0) return <span className="muted">No pude leer ningún dato claro.</span>;
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ borderCollapse: "collapse", fontSize: 13 }}>
        <tbody>
          {filas.map((f) => {
            const leido = String(l[f.k]);
            const actual = f.v && v ? v[f.v] : undefined;
            const estado = !f.v ? null : actual === null || actual === undefined || actual === "" ? "vacío" : norm(actual) === norm(leido) ? "igual" : "distinto";
            return (
              <tr key={f.k}>
                <td style={{ padding: "2px 10px 2px 0" }} className="muted">{f.etiqueta}</td>
                <td style={{ padding: "2px 10px 2px 0", fontWeight: 600 }}>{leido}</td>
                <td style={{ padding: "2px 0" }}>
                  {estado === "vacío" && <span className="veh-badge veh-ok">se rellena en la ficha</span>}
                  {estado === "igual" && <span className="veh-badge veh-gris">ya coincide</span>}
                  {estado === "distinto" && <span className="veh-badge veh-aviso">distinto de la ficha ({String(actual)})</span>}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
