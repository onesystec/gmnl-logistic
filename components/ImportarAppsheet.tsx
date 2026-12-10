"use client";

import { useEffect, useMemo, useState } from "react";
import { buscarArchivo, canonTarga, emparejar, leerPersonas, leerVehiculos, parseCsv, type FilaPersona, type FilaVehiculo } from "@/lib/appsheet";
import { comprimirImagen, leerComoDataUrl } from "./imagen";

type DocEstado = { archivo: boolean; vence: string | null };
type Persona = { id: number; nombre: string; tieneFoto: boolean; telefono: string | null; email: string | null; direccion: string | null; nacionalidad: string | null; fechaNacimiento: string | null; area: string | null; docs: Record<string, DocEstado> };
type Vehiculo = { id: number; targa: string; tieneFoto: boolean; anio: number | null; docs: Record<string, DocEstado> };
type Archivo = { ruta: string; file: File };
type DocPlan = { tipo: string; vence: string | null; ruta: string; archivo: Archivo | null; ponerArchivo: boolean; ponerVence: boolean };
type Plan = { id: number; nombre: string; entidad: "persona" | "vehiculo"; campos: Record<string, string>; anio: number | null; foto: Archivo | null; fotoRuta: string; docs: DocPlan[] };

const NOMBRE_DOC: Record<string, string> = {
  carta_identita: "Identità", codice_fiscale: "C. fiscale", permesso_soggiorno: "Permesso", pasaporte: "Pasaporte", patente: "Patente", patente_traduccion: "Traducción patente",
  libretto: "Libretto", seguro: "Seguro", revision: "Revisión",
};
const CAMPO: Record<string, string> = { telefono: "teléfono", email: "correo", direccion: "dirección", nacionalidad: "nacionalidad", fechaNacimiento: "nacimiento", area: "área" };

// Prepara un archivo para guardarlo: fotos comprimidas (JPEG) y PDF tal cual si pesa poco.
async function preparar(f: File, max: number, limite: number): Promise<{ data: string; mini: string | null } | { error: string }> {
  const esPdf = f.type === "application/pdf" || /\.pdf$/i.test(f.name);
  if (esPdf) {
    const d = await leerComoDataUrl(f);
    const data = d.replace(/^data:[^;]*;/, "data:application/pdf;");
    return data.length > limite ? { error: "PDF muy pesado (más de ~600 KB)" } : { data, mini: null };
  }
  if (!/^image\//.test(f.type) && !/\.(jpe?g|png|webp)$/i.test(f.name)) return { error: "formato no admitido" };
  let data = await comprimirImagen(f, max, 0.72);
  if (data.length > limite) data = await comprimirImagen(f, Math.round(max * 0.6), 0.6);
  if (data.length > limite) return { error: "imagen muy pesada" };
  const mini = await comprimirImagen(f, 240, 0.6).catch(() => null);
  return { data, mini };
}

// Completa las fichas que YA están en GMNL con lo que hay en AppSheet («APP GT 1.0»): datos, foto, documentos y vencimientos.
// No crea a nadie, no pisa nada y no toca AppSheet.
export default function ImportarAppsheet() {
  const [estado, setEstado] = useState<{ personas: Persona[]; vehiculos: Vehiculo[] } | null>(null);
  const [error, setError] = useState("");
  const [filasP, setFilasP] = useState<FilaPersona[]>([]);
  const [filasV, setFilasV] = useState<FilaVehiculo[]>([]);
  const [archivos, setArchivos] = useState<Archivo[]>([]);
  const [eleccion, setEleccion] = useState<Record<number, number | null>>({});
  const [incluir, setIncluir] = useState<Record<string, boolean>>({});
  const [progreso, setProgreso] = useState<{ hecho: number; total: number; log: string[] } | null>(null);
  const [corriendo, setCorriendo] = useState(false);

  const cargarEstado = () => fetch("/api/importar/appsheet").then(async (r) => { const j = await r.json(); if (!r.ok) throw new Error(j.error ?? "Error"); setEstado(j); }).catch((e) => setError(e.message));
  useEffect(() => { void cargarEstado(); }, []);

  async function leerCsvs(files: FileList | null) {
    setError("");
    for (const f of Array.from(files ?? [])) {
      const m = parseCsv(await f.text());
      const p = leerPersonas(m);
      if (p) { setFilasP(p); continue; }
      const v = leerVehiculos(m);
      if (v) { setFilasV(v); continue; }
      setError(`«${f.name}» no parece la Hoja 1 (NOMBRE, CARGO…) ni la Hoja 2 (TARGA, MODELO…).`);
    }
  }

  useEffect(() => {
    if (!estado || !filasP.length) return;
    const auto = emparejar(estado.personas, filasP);
    setEleccion(Object.fromEntries([...auto.entries()]));
  }, [estado, filasP]);

  const planes = useMemo<Plan[]>(() => {
    if (!estado) return [];
    const out: Plan[] = [];
    for (const w of estado.personas) {
      const fila = filasP.find((f) => f.fila === eleccion[w.id]);
      if (!fila) continue;
      const campos: Record<string, string> = {};
      if (fila.telefono && !w.telefono) campos.telefono = fila.telefono;
      if (fila.email && !w.email) campos.email = fila.email;
      if (fila.direccion && !w.direccion) campos.direccion = fila.direccion;
      if (fila.nacionalidad && !w.nacionalidad) campos.nacionalidad = fila.nacionalidad;
      if (fila.nacimiento && !w.fechaNacimiento) campos.fechaNacimiento = fila.nacimiento;
      if (fila.area && !w.area) campos.area = fila.area;
      const docs = fila.docs.map((d) => {
        const a = w.docs[d.tipo];
        const archivo = d.archivo ? buscarArchivo(archivos, d.archivo) : null;
        return { tipo: d.tipo, vence: d.vence, ruta: d.archivo, archivo, ponerArchivo: Boolean(d.archivo) && !a?.archivo, ponerVence: Boolean(d.vence) && !a?.vence };
      }).filter((d) => d.ponerArchivo || d.ponerVence);
      out.push({ id: w.id, nombre: w.nombre, entidad: "persona", campos, anio: null, foto: !w.tieneFoto && fila.foto ? buscarArchivo(archivos, fila.foto) : null, fotoRuta: !w.tieneFoto ? fila.foto : "", docs });
    }
    for (const v of estado.vehiculos) {
      const fila = filasV.find((f) => f.targa === canonTarga(v.targa));
      if (!fila) continue;
      const docs = fila.docs.map((d) => {
        const a = v.docs[d.tipo];
        const archivo = d.archivo ? buscarArchivo(archivos, d.archivo) : null;
        return { tipo: d.tipo, vence: d.vence, ruta: d.archivo, archivo, ponerArchivo: Boolean(d.archivo) && !a?.archivo, ponerVence: Boolean(d.vence) && !a?.vence };
      }).filter((d) => d.ponerArchivo || d.ponerVence);
      out.push({ id: v.id, nombre: v.targa, entidad: "vehiculo", campos: {}, anio: fila.anio && !v.anio ? fila.anio : null, foto: !v.tieneFoto && fila.foto ? buscarArchivo(archivos, fila.foto) : null, fotoRuta: !v.tieneFoto ? fila.foto : "", docs });
    }
    return out;
  }, [estado, filasP, filasV, eleccion, archivos]);

  const conCambios = planes.filter((p) => Object.keys(p.campos).length || p.anio || p.foto || p.docs.length);
  const clave = (p: Plan) => `${p.entidad}-${p.id}`;
  const marcado = (p: Plan) => incluir[clave(p)] ?? true;
  const elegidos = conCambios.filter(marcado);

  async function importar() {
    if (!elegidos.length) return;
    if (!window.confirm(`Se completarán ${elegidos.length} fichas con datos de AppSheet. No se borra ni se pisa nada de lo que ya está en GMNL. ¿Continuar?`)) return;
    setCorriendo(true);
    const log: string[] = [];
    let n = 0;
    setProgreso({ hecho: 0, total: elegidos.length, log });
    const enviar = async (body: unknown) => {
      const r = await fetch("/api/importar/appsheet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const j = (await r.json().catch(() => ({}))) as { hecho?: string[]; error?: string };
      if (!r.ok) throw new Error(j.error ?? `Error ${r.status}`);
      return j.hecho ?? [];
    };
    for (const p of elegidos) {
      const hecho: string[] = [];
      const avisos: string[] = [];
      try {
        let foto: string | null = null;
        if (p.foto) { const x = await preparar(p.foto.file, 640, 240_000); if ("error" in x) avisos.push(`foto: ${x.error}`); else foto = x.data; }
        hecho.push(...(await enviar({ entidad: p.entidad, id: p.id, campos: p.campos, anio: p.anio, foto, docs: [] })));
        // Un documento por envío: así ninguna petición pesa demasiado.
        for (const d of p.docs) {
          let archivo: string | null = null, miniatura: string | null = null;
          if (d.ponerArchivo && d.archivo) {
            const x = await preparar(d.archivo.file, 1600, 850_000);
            if ("error" in x) avisos.push(`${NOMBRE_DOC[d.tipo] ?? d.tipo}: ${x.error}`); else { archivo = x.data; miniatura = x.mini; }
          } else if (d.ponerArchivo) avisos.push(`${NOMBRE_DOC[d.tipo] ?? d.tipo}: archivo no encontrado en la carpeta`);
          if (!archivo && !d.ponerVence) continue;
          hecho.push(...(await enviar({ entidad: p.entidad, id: p.id, docs: [{ tipo: d.tipo, vence: d.ponerVence ? d.vence : null, archivo, miniatura, nombre: d.archivo?.file.name ?? null }] })));
        }
        log.push(`✓ ${p.nombre}: ${hecho.length ? hecho.join(", ") : "nada nuevo"}${avisos.length ? ` — ⚠ ${avisos.join("; ")}` : ""}`);
      } catch (e) {
        log.push(`✗ ${p.nombre}: ${e instanceof Error ? e.message : "error"}${hecho.length ? ` (alcanzó a guardar: ${hecho.join(", ")})` : ""}`);
      }
      setProgreso({ hecho: ++n, total: elegidos.length, log: [...log] });
    }
    setCorriendo(false);
    await cargarEstado();
  }

  if (error && !estado) return <p className="err">{error}</p>;
  if (!estado) return <p className="muted">Cargando fichas de GMNL…</p>;
  const docsNoEncontrados = conCambios.reduce((t, p) => t + p.docs.filter((d) => d.ponerArchivo && !d.archivo).length + (p.fotoRuta && !p.foto ? 1 : 0), 0);

  return (
    <div style={{ display: "grid", gap: 12 }}>
      <section className="card" style={{ display: "grid", gap: 8 }}>
        <strong>1. Los datos (CSV de «APP GT 1.0»)</strong>
        <span className="muted">En Google Sheets abre «APP GT 1.0», ve a la pestaña <b>Hoja 1</b> → Archivo → Descargar → <b>CSV</b>. Haz lo mismo con <b>Hoja 2</b> (vehículos). Súbelos aquí (los dos a la vez o uno por uno).</span>
        <input type="file" accept=".csv,text/csv" multiple onChange={(e) => void leerCsvs(e.target.files)} />
        <span className="muted">{filasP.length ? `Hoja 1: ${filasP.length} personas leídas. ` : ""}{filasV.length ? `Hoja 2: ${filasV.length} vehículos leídos.` : ""}</span>
        {error && <p className="err" style={{ margin: 0 }}>{error}</p>}
      </section>

      <section className="card" style={{ display: "grid", gap: 8 }}>
        <strong>2. Las fotos y documentos (carpeta de Drive)</strong>
        <span className="muted">En Google Drive descarga las carpetas <b>Hoja 1_Images</b>, <b>Hoja 1_Files_</b>, <b>Hoja 2_Images</b> y <b>Hoja 2_Files_</b> de la app, descomprímelas juntas en una carpeta y elígela aquí. Sin carpeta se importan solo los datos y las fechas.</span>
        <input type="file" multiple {...({ webkitdirectory: "", directory: "" } as Record<string, string>)} onChange={(e) => setArchivos(Array.from(e.target.files ?? []).map((f) => ({ ruta: (f as File & { webkitRelativePath?: string }).webkitRelativePath || f.name, file: f })))} />
        {archivos.length > 0 && <span className="muted">{archivos.length} archivos en la carpeta.</span>}
      </section>

      {filasP.length > 0 && (
        <section className="card" style={{ display: "grid", gap: 8 }}>
          <strong>3. Personas de GMNL ({estado.personas.length}) y su fila en AppSheet</strong>
          <span className="muted">Se buscan por nombre. Revisa que cada una sea la persona correcta; si no la encontró, elígela tú o déjala sin importar.</span>
          <div className="lista-densa-caja">
            <table className="lista-densa">
              <thead><tr><th>Ficha en GMNL</th><th>Fila en AppSheet</th><th>Se completaría</th></tr></thead>
              <tbody>
                {estado.personas.map((w) => {
                  const p = planes.find((x) => x.entidad === "persona" && x.id === w.id);
                  return (
                    <tr key={w.id} style={{ cursor: "default" }}>
                      <td><strong>{w.nombre}</strong></td>
                      <td>
                        <select value={eleccion[w.id] ?? ""} onChange={(e) => setEleccion({ ...eleccion, [w.id]: e.target.value ? Number(e.target.value) : null })} style={{ fontSize: 12, padding: 3 }}>
                          <option value="">— No importar —</option>
                          {filasP.map((f) => <option key={f.fila} value={f.fila}>{f.nombre}{f.estado ? ` (${f.estado.toLowerCase()})` : ""}</option>)}
                        </select>
                      </td>
                      <td style={{ whiteSpace: "normal" }}><Resumen p={p} /></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {filasV.length > 0 && (
        <section className="card" style={{ display: "grid", gap: 8 }}>
          <strong>Vehículos de GMNL encontrados en AppSheet por placa</strong>
          <div className="lista-densa-caja">
            <table className="lista-densa">
              <thead><tr><th>Placa</th><th>Se completaría</th></tr></thead>
              <tbody>
                {planes.filter((p) => p.entidad === "vehiculo").map((p) => (
                  <tr key={p.id} style={{ cursor: "default" }}><td><span className="veh-placa">{p.nombre}</span></td><td style={{ whiteSpace: "normal" }}><Resumen p={p} /></td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {(filasP.length > 0 || filasV.length > 0) && (
        <section className="card" style={{ display: "grid", gap: 8 }}>
          <strong>4. Importar</strong>
          {conCambios.length === 0 ? <span className="muted">No hay nada nuevo que completar.</span> : (
            <>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                {conCambios.map((p) => (
                  <label key={clave(p)} className="lv-todos" style={{ border: "1px solid var(--line)", borderRadius: 999, padding: "2px 8px" }}>
                    <input type="checkbox" checked={marcado(p)} onChange={(e) => setIncluir({ ...incluir, [clave(p)]: e.target.checked })} /> {p.nombre}
                  </label>
                ))}
              </div>
              {docsNoEncontrados > 0 && <span className="aviso-caja">{docsNoEncontrados} foto(s) o documento(s) no están en la carpeta elegida: se importarán solo sus fechas.</span>}
              <div><button type="button" disabled={corriendo || !elegidos.length} onClick={() => void importar()}>{corriendo ? "Importando…" : `Importar ${elegidos.length} fichas`}</button></div>
            </>
          )}
          {progreso && (
            <div style={{ display: "grid", gap: 4 }}>
              <span>{progreso.hecho} de {progreso.total} fichas</span>
              <progress max={progreso.total} value={progreso.hecho} style={{ width: "100%" }} />
              <ul style={{ margin: 0, paddingLeft: 18, fontSize: 12 }}>{progreso.log.map((l, i) => <li key={i}>{l}</li>)}</ul>
            </div>
          )}
        </section>
      )}
    </div>
  );
}

function Resumen({ p }: { p: Plan | undefined }) {
  if (!p) return <span className="muted">—</span>;
  const partes: React.ReactNode[] = [];
  for (const k of Object.keys(p.campos)) partes.push(<span key={k} className="veh-badge veh-gris">{CAMPO[k] ?? k}</span>);
  if (p.anio) partes.push(<span key="anio" className="veh-badge veh-gris">año</span>);
  if (p.fotoRuta) partes.push(<span key="foto" className={`veh-badge ${p.foto ? "veh-ok" : "veh-aviso"}`} title={p.foto ? "Foto encontrada en la carpeta" : "La foto no está en la carpeta elegida"}>foto{p.foto ? "" : " ?"}</span>);
  for (const d of p.docs) partes.push(
    <span key={d.tipo} className={`veh-badge ${!d.ponerArchivo || d.archivo ? "veh-ok" : "veh-aviso"}`} title={d.ruta || "solo fecha"}>
      {NOMBRE_DOC[d.tipo] ?? d.tipo}{d.ponerVence && d.vence ? ` · ${d.vence.split("-").reverse().join("/")}` : ""}{d.ponerArchivo && !d.archivo ? " ?" : ""}
    </span>,
  );
  return partes.length ? <span className="chips-celda" style={{ display: "inline-flex", gap: 4, flexWrap: "wrap" }}>{partes}</span> : <span className="muted">Nada nuevo (ya está todo en GMNL)</span>;
}
