"use client";

import { useState } from "react";

type Tipo = "flota" | "trabajadores";
type Fila = {
  fila: number; estado: "nuevo" | "existe" | "error"; motivo: string | null; aviso?: string | null; resumenCambios?: string; targa?: string; nombre?: string;
  datos: Record<string, unknown> | null;
};
type Columna = { indice: number; titulo: string; campo: string | null };
type Meta = { hojas: { nombre: string; filas: number }[]; hoja: string; columnas: Columna[]; campos: { id: string; nombre: string }[] };
type Vista = Meta & { nuevos: number; existentes: number; errores: number; totalFilas: number; filas: Fila[] };
type Resultado = {
  creados: number; actualizados: number; omitidos: number; errores: number; sinAcceso?: number;
  accesos?: { email: string; password: string }[];
};

const ESTADO = { nuevo: { t: "Nuevo", c: "veh-ok" }, existe: { t: "Ya existe", c: "veh-aviso" }, error: { t: "Error", c: "veh-mal" } } as const;
const TEXTO_ESTADO = (e: keyof typeof ESTADO, flota: boolean, modo: string) => (e === "existe" && flota && modo === "actualizar" ? "Actualizar" : ESTADO[e].t);
const MAX_MOSTRAR = 300;
const ESTADOS: Record<string, string> = { activo: "Activo", en_mecanica: "En mecánica", fuera_servicio: "Fuera de servicio", prestamo: "En préstamo", leasing: "Leasing", baja: "De baja", otro: "Otro" };

const listaApps = (d: Record<string, unknown> | null) => {
  if (!d) return "";
  if (Array.isArray(d.ver)) return (d.ver as string[]).join(", ");
  const a = d.apps as Record<string, string> | undefined;
  return a ? Object.entries(a).map(([k, v]) => `${k}:${v}`).join(", ") : "";
};

// Importar con Excel en tres pasos: elegir archivo, revisar la vista previa y confirmar. El archivo no se guarda en ningún sitio.
export default function ImportarExcel({ tipo }: { tipo: Tipo }) {
  const [archivo, setArchivo] = useState<File | null>(null);
  const [vista, setVista] = useState<Vista | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [modo, setModo] = useState<"omitir" | "actualizar">(tipo === "flota" ? "actualizar" : "omitir");
  const [pisarVacios, setPisarVacios] = useState(false);
  const [crearAccesos, setCrearAccesos] = useState(false);
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [meta, setMeta] = useState<Meta | null>(null);
  const [hoja, setHoja] = useState("");
  const [mapeo, setMapeo] = useState<Record<string, string>>({});
  const esFlota = tipo === "flota";

  async function enviar(accion: "vista-previa" | "confirmar", pisarOverride?: boolean) {
    if (!archivo) return;
    setTrabajando(true);
    setError(null);
    try {
      const fd = new FormData();
      fd.append("archivo", archivo);
      fd.append("modo", modo);
      fd.append("pisarVacios", (pisarOverride ?? pisarVacios) ? "1" : "0");
      if (hoja) fd.append("hoja", hoja);
      fd.append("mapeo", JSON.stringify(mapeo));
      if (crearAccesos) fd.append("crearAccesos", "1");
      const r = await fetch(`/api/importar/${tipo}/${accion}`, { method: "POST", body: fd });
      const j = await r.json().catch(() => ({}));
      if (j.columnas) setMeta({ hojas: j.hojas ?? [], hoja: j.hoja ?? "", columnas: j.columnas, campos: j.campos ?? [] });
      if (j.hoja) setHoja(j.hoja);
      if (!r.ok) { setError(j.error ?? "No se pudo completar. Inténtalo de nuevo."); setVista(null); return; }
      if (accion === "vista-previa") { setVista(j as Vista); setResultado(null); }
      else { setResultado(j as Resultado); setVista(null); }
    } catch {
      setError("No se pudo conectar. Inténtalo de nuevo.");
    } finally {
      setTrabajando(false);
    }
  }

  const reiniciar = () => { setMeta(null); setHoja(""); setMapeo({}); setArchivo(null); setVista(null); setResultado(null); setError(null); setCrearAccesos(false); };
  const aImportar = vista ? vista.nuevos + (modo === "actualizar" ? vista.existentes : 0) : 0;
  const filas = vista ? [...vista.filas].sort((a, b) => (a.estado === "error" ? 0 : 1) - (b.estado === "error" ? 0 : 1) || a.fila - b.fila) : [];


  const panelColumnas = meta && (
    <section className="card" style={{ display: "grid", gap: 10 }}>
      <h2 style={{ margin: 0, fontSize: 16 }}>Columnas del archivo</h2>
      {meta.hojas.length > 1 && (
        <label>Hoja del Excel
          <select value={hoja} onChange={(e) => { setHoja(e.target.value); setMapeo({}); }}>
            {meta.hojas.map((h) => <option key={h.nombre} value={h.nombre}>{h.nombre} ({h.filas} filas)</option>)}
          </select>
        </label>
      )}
      <p className="muted" style={{ margin: 0 }}>
        Reconocidas: <strong>{meta.columnas.filter((c) => c.campo).length}</strong> · Sin reconocer: <strong>{meta.columnas.filter((c) => !c.campo).length}</strong>.
        Si alguna está mal, elige a qué campo del hub corresponde y pulsa «Aplicar».
      </p>
      <div style={{ display: "grid", gap: 6, gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))" }}>
        {meta.columnas.map((c) => {
          const valor = mapeo[String(c.indice)] ?? c.campo ?? "";
          return (
            <label key={c.indice}>
              <span><span className={`veh-badge ${valor ? "veh-ok" : "veh-gris"}`}>{valor ? "Reconocida" : "Sin reconocer"}</span> «{c.titulo || `Columna ${c.indice + 1}`}»</span>
              <select value={valor} onChange={(e) => setMapeo({ ...mapeo, [String(c.indice)]: e.target.value })}>
                <option value="">— Ignorar esta columna —</option>
                {meta.campos.map((f) => <option key={f.id} value={f.id}>{f.nombre}</option>)}
              </select>
            </label>
          );
        })}
      </div>
      <div><button type="button" disabled={trabajando} onClick={() => void enviar("vista-previa")}>{trabajando ? "Revisando…" : "Aplicar y revisar de nuevo"}</button></div>
    </section>
  );

  return (
    <div style={{ display: "grid", gap: 16 }}>
      {error && <p className="err" role="alert">{error}</p>}

      {!vista && !resultado && (
        <section className="card" style={{ display: "grid", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>1. Elige el archivo</h2>
          <p className="muted" style={{ margin: 0 }}>
            Excel (.xlsx) o CSV, de hasta 2 MB y 2000 filas. <a href={`/api/importar/plantilla/${tipo}`}>Descargar la plantilla con un ejemplo</a>.
            El archivo se revisa en el momento y <strong>no se guarda</strong>.
          </p>
          <input type="file" accept=".xlsx,.csv" aria-label="Archivo de Excel" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} />
          <div><button type="button" disabled={!archivo || trabajando} onClick={() => void enviar("vista-previa")}>{trabajando ? "Revisando…" : "Revisar el archivo"}</button></div>
        </section>
      )}

      {!vista && !resultado && panelColumnas}

      {vista && (
        <>
          {panelColumnas}
          <section className="card" style={{ display: "grid", gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: 16 }}>2. Revisa antes de guardar</h2>
            <p style={{ margin: 0 }}>
              {vista.totalFilas} filas leídas: <span className="veh-badge veh-ok">{vista.nuevos} nuevas</span>{" "}
              <span className="veh-badge veh-aviso">{vista.existentes} {esFlota ? "ya existen (se actualizan)" : "ya existen"}</span>{" "}
              <span className="veh-badge veh-mal">{vista.errores} con error</span>
            </p>
            {vista.errores > 0 && <p className="muted" style={{ margin: 0 }}>Las filas con error <strong>no se importan</strong>; corrígelas en el Excel y vuelve a subirlo, o importa solo las correctas.</p>}
            {vista.existentes > 0 && (
              <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 6 }}>
                <legend className="muted">Las que ya existen:</legend>
                <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <input type="radio" name="modo" checked={modo === "omitir"} onChange={() => setModo("omitir")} /> Omitirlas (no tocar lo que ya hay)
                </label>
                <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                  <input type="radio" name="modo" checked={modo === "actualizar"} onChange={() => setModo("actualizar")} /> Actualizarlas (lo que cambie se ve abajo como «antes → después»; las celdas vacías no borran datos)
                </label>
                {esFlota && modo === "actualizar" && (
                  <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    <input type="checkbox" checked={pisarVacios} onChange={(e) => { setPisarVacios(e.target.checked); void enviar("vista-previa", e.target.checked); }} />
                    Borrar también los datos que vengan vacíos en el Excel (solo en las columnas que el archivo trae)
                  </label>
                )}
              </fieldset>
            )}
            {!esFlota && (
              <label style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <input type="checkbox" checked={crearAccesos} onChange={(e) => setCrearAccesos(e.target.checked)} />
                Crear accesos con contraseña temporal para las filas con «Crear acceso = sí» (se muestran una sola vez al terminar)
              </label>
            )}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button type="button" disabled={trabajando || aImportar === 0} onClick={() => void enviar("confirmar")}>
                {trabajando ? "Guardando…" : `Confirmar e importar (${aImportar})`}
              </button>
              <button type="button" className="ghost" disabled={trabajando} onClick={reiniciar}>Cancelar</button>
            </div>
          </section>

          <section className="card" style={{ overflowX: "auto" }}>
            <table style={{ borderCollapse: "collapse", width: "100%" }}>
              <thead>
                <tr>
                  {(esFlota ? ["Fila", "Estado", "Código", "Placa", "Tipo", "Marca / modelo", "Empresa", "Situación", "Chofer · GPS", "Apps", "Motivo"] : ["Fila", "Estado", "Nombre", "Puesto", "Área", "Correo", "Apps", "Aviso / motivo"]).map((h) => (
                    <th key={h} style={{ textAlign: "left", padding: "6px 8px", borderBottom: "1px solid var(--line)", whiteSpace: "nowrap" }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filas.slice(0, MAX_MOSTRAR).map((f) => {
                  const d = f.datos ?? {};
                  const td = { padding: "6px 8px", borderBottom: "1px solid var(--line)", verticalAlign: "top" } as const;
                  return (
                    <tr key={f.fila}>
                      <td style={td}>{f.fila}</td>
                      <td style={td}><span className={`veh-badge ${ESTADO[f.estado].c}`}>{TEXTO_ESTADO(f.estado, esFlota, modo)}</span></td>
                      {esFlota ? (
                        <>
                          <td style={td}>{String(d.codigo ?? "—")}</td>
                          <td style={td}>{d.pendiente ? <span className="veh-badge veh-aviso">Pendiente</span> : (f.targa || "—")}</td>
                          <td style={td}>{String(d.tipo ?? "—")}</td>
                          <td style={td}>{[d.marca, d.modelo, d.anio].filter(Boolean).join(" ") || "—"}</td>
                          <td style={td}>{String(d.empresa ?? "—")}</td>
                          <td style={td}>{ESTADOS[String(d.estado ?? "")] ?? "—"}</td>
                          <td style={td}>{[d.choferHabitual, d.gps].filter((x) => x !== undefined && x !== null && x !== "").join(" · ") || "—"}</td>
                        </>
                      ) : (
                        <>
                          <td style={td}>{f.nombre}</td>
                          <td style={td}>{String(d.puesto ?? "—")}{d.cargo && String(d.cargo).toLowerCase() !== String(d.puesto ?? "").toLowerCase() ? <span className="muted"> ({String(d.cargo)})</span> : null}</td>
                          <td style={td}>{String(d.area ?? "—")}</td>
                          <td style={td}>{String(d.email ?? "—")}</td>
                        </>
                      )}
                      <td style={td}>{listaApps(f.datos) || "—"}</td>
                      <td style={{ ...td, color: f.estado === "error" ? "var(--bad)" : f.aviso ? "var(--warn, #b45309)" : undefined }}>{f.motivo ?? [f.estado === "existe" ? f.resumenCambios : null, f.aviso].filter(Boolean).join(" · ")}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {filas.length > MAX_MOSTRAR && <p className="muted">Se muestran las primeras {MAX_MOSTRAR} filas (primero las que tienen error).</p>}
          </section>
        </>
      )}

      {resultado && (
        <section className="card" style={{ display: "grid", gap: 10 }} role="status">
          <h2 style={{ margin: 0, fontSize: 16 }}>3. Importación terminada</h2>
          <p style={{ margin: 0 }}>
            <strong>{resultado.creados}</strong> creados · <strong>{resultado.actualizados}</strong> actualizados · <strong>{resultado.omitidos}</strong> omitidos ·{" "}
            <strong>{resultado.errores}</strong> con error (no importados). Queda anotado en Actividad.
          </p>
          {resultado.accesos && resultado.accesos.length > 0 && (
            <div className="card" style={{ display: "grid", gap: 6 }}>
              <strong>Accesos creados: contraseñas temporales (se muestran UNA sola vez)</strong>
              <p className="muted" style={{ margin: 0 }}>Cópialas ahora y entrégalas a cada persona. Tendrán que cambiarla al entrar. No se guardan en ningún sitio.</p>
              <button type="button" className="ghost" onClick={() => void navigator.clipboard?.writeText(resultado.accesos!.map((a) => `${a.email}\t${a.password}`).join("\n"))}>Copiar la lista</button>
              <div style={{ overflowX: "auto" }}>
                {resultado.accesos.map((a) => (
                  <div key={a.email} style={{ display: "flex", gap: 12, padding: "4px 0", borderBottom: "1px solid var(--line)" }}>
                    <span style={{ minWidth: 220 }}>{a.email}</span><code>{a.password}</code>
                  </div>
                ))}
              </div>
            </div>
          )}
          {!!resultado.sinAcceso && <p className="muted" style={{ margin: 0 }}>{resultado.sinAcceso} accesos no se crearon por el límite de 100 por importación; vuelve a importar el resto.</p>}
          <div><button type="button" onClick={reiniciar}>Importar otro archivo</button></div>
        </section>
      )}
    </div>
  );
}
