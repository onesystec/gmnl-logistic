"use client";

import { useRef, useState } from "react";
import { Icono } from "./Iconos";
import { comprimirImagen, leerComoDataUrl } from "./imagen";

type Lectura = {
  nombre: string | null; apellidos: string | null; sexo: string | null; fechaNacimiento: string | null; lugarNacimiento: string | null; nacionalidad: string | null;
  codiceFiscale: string | null; numero: string | null; emision: string | null; vence: string | null; autoridad: string | null; direccion: string | null;
  categorias: string | null; tipoPermesso: string | null; extranjera: boolean | null;
};
type Dif = { campo: string; etiqueta: string; actual: string | null; nuevo: string; vacio: boolean };
type Persona = { nombre: string; documento: string | null; fechaNacimiento: string | null; lugarNacimiento: string | null; nacionalidad: string | null; direccion: string | null };
type Resp = {
  configurado: boolean; leido: boolean; vacia?: boolean; mensajeVacia?: string | null; tipoDistinto?: string | null; lectura?: Lectura; persona?: Persona; error?: string;
  comparacion?: { coincideNombre: boolean | null; coincideCF: boolean | null; coincideNacimiento: boolean | null; bloquear: boolean; diferencias: Dif[]; reemplazo: { existe: boolean; aviso: string | null; requiereConfirmar: boolean } };
  otraPersona?: { id: number; nombre: string } | null;
};
type Props = { workerId: number; tipo: string; sinVencimiento: boolean; vence: string; numero: string; inicio: string; autoridad: string; conInicio: boolean };

const norm = (x: unknown) => String(x ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

// Formulario de un documento personal: se lee la foto/PDF, se rellena y el admin revisa «Esto leí» antes de guardar.
export default function FormDocumentoPersona(p: Props) {
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const [vence, setVence] = useState(p.vence);
  const [numero, setNumero] = useState(p.numero);
  const [inicio, setInicio] = useState(p.inicio);
  const [autoridad, setAutoridad] = useState(p.autoridad);
  const [data, setData] = useState("");
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState("");
  const [leyendo, setLeyendo] = useState(false);
  const [r, setR] = useState<Resp | null>(null);
  const [aplicar, setAplicar] = useState<Record<string, boolean>>({});
  const [decision, setDecision] = useState<"" | "forzar" | "mover">("");
  const [confirmo, setConfirmo] = useState(false);
  const [mini, setMini] = useState("");
  const [sinDatosOk, setSinDatosOk] = useState(false);

  async function elegir(f: File | undefined) {
    if (!f) return;
    setError(""); setR(null); setSinDatosOk(false); setMini(""); setDecision(""); setConfirmo(false);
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
      const res = await fetch(`/api/trabajadores/${p.workerId}/leer-documento`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tipo: p.tipo, archivo: d }) });
      const j = (await res.json().catch(() => ({}))) as Resp;
      setR(res.ok ? j : { configurado: true, leido: false, error: j.error });
      if (res.ok && j.leido && j.lectura) {
        if (j.lectura.vence) setVence(j.lectura.vence);
        if (j.lectura.emision) setInicio(j.lectura.emision);
        if (j.lectura.numero) setNumero(j.lectura.numero);
        if (j.lectura.autoridad) setAutoridad(j.lectura.autoridad);
        setAplicar(Object.fromEntries((j.comparacion?.diferencias ?? []).map((x) => [x.campo, x.vacio]))); // solo se marcan los vacíos
      }
    } catch {
      setR({ configurado: true, leido: false });
    } finally {
      setLeyendo(false);
    }
  }

  const c = r?.comparacion;
  const errorVacio = Boolean(r && !leyendo && r.configurado && (!r.leido || r.vacia));
  const l = r?.lectura;
  const bloqueado = Boolean(c?.bloquear) && decision === "";
  const necesitaConfirmar = Boolean(c?.reemplazo.requiereConfirmar) && !confirmo;

  return (
    <form method="post" action="/api/trabajadores" className="veh-doc-form">
      <input type="hidden" name="accion" value="documento" />
      <input type="hidden" name="id" value={p.workerId} />
      <input type="hidden" name="tipo" value={p.tipo} />
      <input type="hidden" name="archivo" value={data} />
      <input type="hidden" name="nombre_original" value={nombre} />
      <input type="hidden" name="miniatura" value={mini} />
      {errorVacio && <input type="hidden" name="lectura_vacia" value="1" />}
      {errorVacio && sinDatosOk && <input type="hidden" name="confirmo_sin_datos" value="1" />}
      {r?.leido && !r.vacia && l && c && (
        <>
          <input type="hidden" name="leido" value="1" />
          <input type="hidden" name="lectura_nombre" value={[l.nombre, l.apellidos].filter(Boolean).join(" ")} />
          <input type="hidden" name="lectura_cf" value={l.codiceFiscale ?? ""} />
          <input type="hidden" name="lectura_nacimiento" value={l.fechaNacimiento ?? ""} />
          <input type="hidden" name="misma_persona" value={c.bloquear ? "0" : "1"} />
          {c.diferencias.map((d) => (
            <span key={d.campo}>
              <input type="hidden" name={`leido_${d.campo}`} value={d.nuevo} />
              {aplicar[d.campo] && <input type="hidden" name={`aplicar_${d.campo}`} value="1" />}
            </span>
          ))}
          {decision === "forzar" && <input type="hidden" name="forzar" value="1" />}
          {decision === "mover" && r.otraPersona && <input type="hidden" name="mover_a" value={r.otraPersona.id} />}
          {confirmo && <input type="hidden" name="confirmo_reemplazo" value="1" />}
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
        {r && !leyendo && !r.configurado && <p className="muted" style={{ margin: 0 }}>La lectura automática no está activada (falta ANTHROPIC_API_KEY). Rellena los datos a mano.</p>}
        {errorVacio && (
          <div className="err-caja" role="alert">
            <strong style={{ color: "var(--bad)" }}><Icono name="alerta" size={16} /> No se pudo leer ningún dato</strong>
            <span>{r?.mensajeVacia ?? "Este archivo no parece un documento de este trabajador (no se encontraron datos: nombre, codice fiscale, número…). Sube otra foto más nítida o el documento correcto."}</span>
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
          <TablaPersona l={l} p={r.persona} />
          <span className="muted" style={{ fontSize: 13 }}>Revisa y corrige los campos de abajo antes de guardar. Los «distintos» no se marcan solos.</span>
          {c.bloquear && (
            <div className="err" role="alert" style={{ display: "grid", gap: 6 }}>
              <strong><Icono name="alerta" size={16} /> Este documento parece de OTRA persona</strong>
              <span>
                {c.coincideNombre === false ? "El nombre no coincide con la ficha. " : ""}{c.coincideCF === false ? "El codice fiscale no coincide. " : ""}{c.coincideNacimiento === false ? "La fecha de nacimiento no coincide." : ""}
              </span>
              {r.otraPersona && (
                <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <input type="radio" name="decision" checked={decision === "mover"} onChange={() => setDecision("mover")} /> Es de otra persona: moverlo a {r.otraPersona.nombre}
                </label>
              )}
              <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <input type="radio" name="decision" checked={decision === "forzar"} onChange={() => setDecision("forzar")} /> Guardar de todos modos en esta ficha (lo confirmo yo; queda registrado)
              </label>
            </div>
          )}
          {c.reemplazo.aviso && (
            <div className={c.reemplazo.requiereConfirmar ? "err" : "muted"}>
              {c.reemplazo.aviso}
              {c.reemplazo.requiereConfirmar && (
                <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <input type="checkbox" checked={confirmo} onChange={(e) => setConfirmo(e.target.checked)} /> Sí, reemplazarlo igualmente
                </label>
              )}
            </div>
          )}
          {c.diferencias.length > 0 && (
            <div style={{ display: "grid", gap: 4 }}>
              <strong style={{ fontSize: 13 }}>Datos de la ficha según el documento</strong>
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

      {p.conInicio && <label>Emisión<input name="inicio" type="date" value={inicio} onChange={(e) => setInicio(e.target.value)} /></label>}
      {p.sinVencimiento ? <p className="muted" style={{ margin: 0, alignSelf: "end" }}>Sin vencimiento (puedes anotar una fecha si el documento la trae)</p> : null}
      <label>Vence<input name="vence" type="date" value={vence} onChange={(e) => setVence(e.target.value)} /></label>
      <label>Número<input name="numero" value={numero} maxLength={64} onChange={(e) => setNumero(e.target.value)} /></label>
      <label>Autoridad emisora<input name="autoridad" value={autoridad} maxLength={80} onChange={(e) => setAutoridad(e.target.value)} /></label>
      <span style={{ display: "flex", gap: 8 }}>
        <button type="submit" disabled={leyendo || bloqueado || necesitaConfirmar || (errorVacio && !sinDatosOk)}>Guardar</button>
      </span>
    </form>
  );
}

const FILAS: { k: keyof Lectura; v?: keyof Persona; etiqueta: string }[] = [
  { k: "nombre", etiqueta: "Nombre" }, { k: "apellidos", etiqueta: "Apellidos" }, { k: "sexo", etiqueta: "Sexo" },
  { k: "fechaNacimiento", v: "fechaNacimiento", etiqueta: "Fecha de nacimiento" }, { k: "lugarNacimiento", v: "lugarNacimiento", etiqueta: "Lugar de nacimiento" },
  { k: "nacionalidad", v: "nacionalidad", etiqueta: "Nacionalidad" }, { k: "codiceFiscale", v: "documento", etiqueta: "Codice fiscale" }, { k: "numero", etiqueta: "Número" },
  { k: "emision", etiqueta: "Emisión" }, { k: "vence", etiqueta: "Vencimiento" }, { k: "autoridad", etiqueta: "Autoridad" }, { k: "direccion", v: "direccion", etiqueta: "Dirección" },
  { k: "categorias", etiqueta: "Categorías" }, { k: "tipoPermesso", etiqueta: "Tipo de permesso" },
];

function TablaPersona({ l, p }: { l: Lectura; p?: Persona }) {
  const filas = FILAS.filter((f) => l[f.k] !== null && l[f.k] !== "");
  if (filas.length === 0) return <span className="muted">No pude leer ningún dato claro.</span>;
  return (
    <div style={{ overflowX: "auto" }}>
      <table style={{ borderCollapse: "collapse", fontSize: 13 }}>
        <tbody>
          {filas.map((f) => {
            const leido = String(l[f.k]);
            const actual = f.v && p ? p[f.v] : undefined;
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
