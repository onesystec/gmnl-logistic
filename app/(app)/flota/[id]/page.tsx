import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import FlotaTabs from "@/components/FlotaTabs";
import VehicleForm from "@/components/VehicleForm";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { leerPosiciones } from "@/lib/gps";
import { DOC_TIPOS, docEstado, movimiento, MOVIMIENTO_TEXTO, type DocEstado } from "@/lib/vehicles";
import { getVehicle } from "@/lib/vehiclesDb";
import { getAssignment } from "@/lib/assignDb";
import { GPS_PROVEEDORES, HUB_APPS } from "@/lib/hubApps";

export const dynamic = "force-dynamic";

const MENSAJES: Record<string, { texto: string; ok: boolean }> = {
  creado: { texto: "Vehículo creado. Completa sus datos y documentos.", ok: true },
  guardado: { texto: "Datos guardados.", ok: true },
  asignado: { texto: "Aplicaciones y GPS guardados. El cambio queda en la actividad.", ok: true },
  doc_ok: { texto: "Documento guardado.", ok: true },
  doc_quitado: { texto: "Documento quitado.", ok: true },
  fecha: { texto: "La fecha no es válida. Usa el formato AAAA-MM-DD.", ok: false },
  datos: { texto: "Faltan datos o no son válidos.", ok: false },
  existe: { texto: "Ya hay un vehículo con esa matrícula.", ok: false },
  sin_permiso: { texto: "Tu rol no permite esa acción.", ok: false },
  sin_bd: { texto: "La base de datos aún no está conectada.", ok: false },
  error: { texto: "No se pudo completar la acción. Inténtalo de nuevo.", ok: false },
};

const ETIQUETA: Record<DocEstado, { clase: string; texto: (d: number | null) => string }> = {
  vencido: { clase: "veh-mal", texto: (d) => `Vencido hace ${Math.abs(d ?? 0)} día(s)` },
  por_vencer: { clase: "veh-aviso", texto: (d) => (d === 0 ? "Vence hoy" : `Vence en ${d} día(s)`) },
  al_dia: { clase: "veh-ok", texto: () => "Al día" },
  sin_fecha: { clase: "veh-gris", texto: () => "Sin fecha" },
};

const ESTADO_TEXTO: Record<string, string> = { activo: "Activo", en_mecanica: "En mecánica", prestamo: "En préstamo", leasing: "Leasing", baja: "De baja", otro: "Otro estado" };
const fecha = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "—");
const miles = (n: number | null) => (n == null ? "—" : n.toLocaleString("it-IT"));

export default async function Ficha({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  const { id: idRaw } = await params;
  const { m } = await searchParams;
  const id = Number(idRaw);
  if (!dbEnabled() || !Number.isInteger(id) || id <= 0) notFound();
  const v = await getVehicle(id);
  if (!v) notFound();
  const msg = m ? MENSAJES[m] : undefined;
  const puedeEditar = session.role !== "lectura";

  const [asignacion, gps] = await Promise.all([getAssignment(v.id), leerPosiciones().catch(() => null)]);
  const pos = gps?.positions.find((p) => p.targa === v.targa);
  const mov = movimiento(pos);
  const movClase = { en_marcha: "veh-ok", parado: "veh-aviso", sin_senal: "veh-mal", sin_gps: "veh-gris" }[mov];
  const docsPorTipo = new Map(v.docs.map((d) => [d.tipo, d]));
  const titulo = [v.marca, v.modelo].filter(Boolean).join(" ") || "Vehículo sin modelo";
  const serviceVencido = v.proximoServiceKm != null && v.kmRegistrados != null && v.kmRegistrados >= v.proximoServiceKm;

  return (
    <>
      <FlotaTabs active="lista" />
      <main style={{ padding: 16 }}>
        <div className="veh-perfil">
          <Link href="/flota">← Volver a la lista</Link>
          {msg && <p className={msg.ok ? "ok" : "err"} role="status">{msg.texto}</p>}

          <div className="veh-cabecera">
            <div>
              {(v.codigo || v.empresa || v.estado) && (
                <span className="muted" style={{ display: "block", fontSize: 12 }}>
                  {[v.codigo, v.empresa, v.estado ? ESTADO_TEXTO[v.estado] : null].filter(Boolean).join(" · ")}{v.estadoNota ? ` — ${v.estadoNota}` : ""}
                </span>
              )}
              <span className="veh-placa">{v.placaPendiente ? "Placa pendiente" : v.targa}</span>
              {v.placaPendiente && <span className="veh-badge veh-aviso" style={{ marginLeft: 8 }}>Edita la placa cuando la tengas (se guarda como {v.targa})</span>}
              <h1>{titulo}</h1>
              <span className="muted">{[v.tipo, v.anio, v.combustible].filter(Boolean).join(" · ") || "Sin datos"}</span>
            </div>
            {!v.activo && <span className="veh-badge veh-gris">Inactivo</span>}
          </div>

          <h2 className="veh-sec">Posición GPS</h2>
          <div className="card" style={{ display: "grid", gap: 6 }}>
            <span><span className={`veh-badge ${movClase}`}>{MOVIMIENTO_TEXTO[mov]}</span></span>
            {pos ? (
              <>
                <span>Velocidad: {pos.speed ?? 0} {pos.speedUnit ?? ""} · Contacto {pos.ignition ? "encendido" : "apagado"}</span>
                <span>
                  Última posición: {pos.updatedAt ? new Date(pos.updatedAt).toLocaleString("it-IT", { timeZone: "Europe/Rome" }) : "—"}
                  {" · "}{pos.lat.toFixed(5)}, {pos.lng.toFixed(5)} ({pos.provider})
                </span>
                <a href={`https://www.openstreetmap.org/?mlat=${pos.lat}&mlon=${pos.lng}#map=16/${pos.lat}/${pos.lng}`} target="_blank" rel="noopener noreferrer">Ver en el mapa</a>
              </>
            ) : (
              <span className="muted">Este vehículo no aparece en ningún GPS conectado (se busca por matrícula).</span>
            )}
          </div>

          <h2 className="veh-sec">Aplicaciones y GPS</h2>
          <form method="post" action="/api/vehiculos" className="card" style={{ display: "grid", gap: 10 }}>
            <input type="hidden" name="accion" value="asignar" />
            <input type="hidden" name="id" value={v.id} />
            <p className="muted" style={{ margin: 0 }}>
              Elige en qué aplicaciones aparece este vehículo. Cada app solo recibe los vehículos que tengan activado "Ver" para ella.
            </p>
            <div style={{ overflowX: "auto" }}>
              <table style={{ borderCollapse: "collapse", width: "100%" }}>
                <thead>
                  <tr>
                    <th style={{ textAlign: "left", padding: "6px 8px" }}>Aplicación</th>
                    <th style={{ padding: "6px 8px" }}>Ver</th>
                    <th style={{ padding: "6px 8px" }}>Editar</th>
                  </tr>
                </thead>
                <tbody>
                  {HUB_APPS.map((a) => (
                    <tr key={a.id}>
                      <td style={{ padding: "6px 8px", borderTop: "1px solid var(--line)" }}>{a.nombre}</td>
                      <td style={{ textAlign: "center", borderTop: "1px solid var(--line)" }}>
                        <input type="checkbox" name={`ver_${a.id}`} defaultChecked={asignacion[a.id].ver} disabled={!puedeEditar} aria-label={`Ver en ${a.nombre}`} />
                      </td>
                      <td style={{ textAlign: "center", borderTop: "1px solid var(--line)" }}>
                        <input type="checkbox" name={`editar_${a.id}`} defaultChecked={asignacion[a.id].editar} disabled={!puedeEditar} aria-label={`Editar desde ${a.nombre}`} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="muted" style={{ margin: 0 }}>"Editar" incluye "Ver". Hoy ninguna app escribe datos de vehículos en el hub: ese permiso queda registrado para cuando se active.</p>
            <label>Proveedor de GPS de este vehículo
              <select name="gps_provider" defaultValue={v.gpsProvider ?? ""} disabled={!puedeEditar}>
                <option value="">Automático (el primero que lo tenga)</option>
                {GPS_PROVEEDORES.map((g) => <option key={g} value={g}>{g}</option>)}
              </select>
            </label>
            <p style={{ margin: 0 }}>
              <span className={`veh-badge ${pos || v.gpsProvider ? "veh-ok" : "veh-gris"}`}>{pos || v.gpsProvider ? "Tiene GPS" : "Sin GPS"}</span>
              {pos && <span className="muted"> · ahora lo da {pos.provider}</span>}
            </p>
            {puedeEditar && <div><button type="submit">Guardar aplicaciones y GPS</button></div>}
          </form>

          <h2 className="veh-sec">Documentos</h2>
          {DOC_TIPOS.map(({ tipo, nombre }) => {
            const d = docsPorTipo.get(tipo);
            const e = docEstado(d?.vence ?? null);
            return (
              <div key={tipo} className={d ? "veh-doc" : "veh-doc vacio"}>
                <div className="veh-doc-fila">
                  <strong>{nombre}</strong>
                  <span style={{ display: "flex", gap: 8, alignItems: "center" }}>
                    {d ? <span className="muted">Vence: {fecha(d.vence)}{d.numero ? ` · Nº ${d.numero}` : ""}</span> : <span className="muted">Sin cargar</span>}
                    {d && <span className={`veh-badge ${ETIQUETA[e.estado].clase}`}>{ETIQUETA[e.estado].texto(e.dias)}</span>}
                  </span>
                </div>
                {puedeEditar && (
                  <form method="post" action="/api/vehiculos" className="veh-doc-form">
                    <input type="hidden" name="accion" value="documento" />
                    <input type="hidden" name="id" value={v.id} />
                    <input type="hidden" name="tipo" value={tipo} />
                    <label>Vencimiento
                      <input name="vence" type="date" defaultValue={d?.vence ?? ""} />
                    </label>
                    <label>Número (opcional)
                      <input name="numero" defaultValue={d?.numero ?? ""} maxLength={60} />
                    </label>
                    <span style={{ display: "flex", gap: 8 }}>
                      <button type="submit">Guardar</button>
                      {d && (
                        <button className="ghost" type="submit" formAction="/api/vehiculos" name="accion" value="quitar_documento">Quitar</button>
                      )}
                    </span>
                  </form>
                )}
              </div>
            );
          })}

          <h2 className="veh-sec">Datos</h2>
          <dl className="veh-datos card">
            <dt>Chofer habitual</dt><dd>{v.choferHabitual ?? "—"}</dd>
            <dt>Bastidor (VIN)</dt><dd>{v.vin ?? "—"}</dd>
            <dt>Km registrados</dt><dd>{miles(v.kmRegistrados)}</dd>
            <dt>Próximo service</dt>
            <dd>{miles(v.proximoServiceKm)}{serviceVencido && <span className="veh-badge veh-mal" style={{ marginLeft: 8 }}>Service vencido</span>}</dd>
            <dt>Notas</dt><dd>{v.notas ?? "—"}</dd>
          </dl>

          {puedeEditar && (
            <details className="card">
              <summary>Editar datos</summary>
              <div style={{ marginTop: 12 }}><VehicleForm vehicle={v} /></div>
            </details>
          )}
          {session.role === "admin" && (
            <form method="post" action="/api/vehiculos">
              <input type="hidden" name="accion" value="borrar" />
              <input type="hidden" name="id" value={v.id} />
              <button className="danger" type="submit">Borrar vehículo</button>
            </form>
          )}
        </div>
      </main>
    </>
  );
}
