import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import FlotaTabs from "@/components/FlotaTabs";
import VehicleForm from "@/components/VehicleForm";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { leerPosiciones } from "@/lib/gps";
import { categoriaConsumoTexto, combustibleTexto, DOC_TIPOS, docEstado, movimiento, MOVIMIENTO_TEXTO, type DocEstado } from "@/lib/vehicles";
import { getVehicle, listHistorial } from "@/lib/vehiclesDb";
import { Icono, IconoDoc, Vacio } from "@/components/Iconos";
import VisorDocumento from "@/components/VisorDocumento";
import BotonBorrar from "@/components/BotonBorrar";
import FotoVehiculo from "@/components/FotoVehiculo";
import FormDocumento from "@/components/FormDocumento";
import { cargar } from "@/lib/sources";
import { canon } from "@/lib/verification";
import KmGrafico from "@/components/KmGrafico";
import { diasRango, hoyRoma, odometroEstimado, resumenKm, sumarDias } from "@/lib/km";
import { kmDeVehiculo, leerKmBase } from "@/lib/kmDb";
import { getAssignment } from "@/lib/assignDb";
import { GPS_PROVEEDORES, HUB_APPS } from "@/lib/hubApps";
import FichaPestanas from "@/components/FichaPestanas";
import DocsVista from "@/components/DocsVista";
import FotoMarco from "@/components/FotoMarco";
import Modal from "@/components/Modal";
import PerteneceA from "@/components/PerteneceA";
import FotosExtra from "@/components/FotosExtra";
import { listDocFotos } from "@/lib/docFotosDb";

export const dynamic = "force-dynamic";

const MENSAJES: Record<string, { texto: string; ok: boolean }> = {
  creado: { texto: "Vehículo creado. Completa sus datos y documentos.", ok: true },
  guardado: { texto: "Datos guardados.", ok: true },
  asignado: { texto: "Aplicaciones y GPS guardados. El cambio queda en la actividad.", ok: true },
  doc_sin_datos: { texto: "No se guardó: no se leyó ningún dato del archivo. Sube otra foto más nítida, o usa «Guardar de todos modos sin datos».", ok: false },
  doc_otra_placa: { texto: "No se guardó: el documento es de otra placa o telaio. Elige «mover» o «guardar de todos modos» al subirlo.", ok: false },
  doc_reemplazo: { texto: "No se guardó: el documento nuevo vence antes que el actual (vigente). Marca que quieres reemplazarlo.", ok: false },
  foto_ok: { texto: "Foto guardada.", ok: true },
  archivo: { texto: "El archivo o la fecha no son válidos (foto o PDF de hasta unos 600 KB).", ok: false },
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

const ESTADO_TEXTO: Record<string, string> = { activo: "Activo", en_mecanica: "En mecánica", fuera_servicio: "Fuera de servicio", prestamo: "En préstamo", leasing: "Leasing", baja: "De baja", otro: "Otro estado" };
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

  const hoy = hoyRoma();
  const inicioKm = sumarDias(hoy, -29);
  const [asignacion, gps, kmTodo, base, historial, fotosExtra] = await Promise.all([
    getAssignment(v.id), leerPosiciones().catch(() => null),
    kmDeVehiculo(v.targa, "2000-01-01", hoy), leerKmBase(v.id), listHistorial(v.id), listDocFotos("vehiculo", v.id),
  ]);
  const trasporti = (await cargar().catch(() => null))?.entrada.trasporti ?? null;
  const misServicios = (trasporti?.servicios ?? []).filter((x) => canon(x.placa) === canon(v.targa) || canon(x.placaFinal) === canon(v.targa)).sort((a, b) => b.desde.localeCompare(a.desde));
  const nombreChofer = new Map((trasporti?.choferes ?? []).map((c) => [String(c.id), c.nombre]));
  const mesTxt = hoy.slice(0, 7);
  const delMes = misServicios.filter((x) => x.desde.slice(0, 7) === mesTxt);
  const horasMes = Math.round(delMes.reduce((t, x) => t + (x.hasta ? Math.max(0, Date.parse(x.hasta) - Date.parse(x.desde)) : 0), 0) / 3_600_000);
  const choferesMes = new Set(delMes.map((x) => x.choferId).filter((c) => c != null)).size;
  const enCurso = misServicios.find((x) => Date.parse(x.desde) <= Date.now() && (!x.hasta || Date.parse(x.hasta) >= Date.now()));
  const choferHoy = (enCurso?.choferId != null ? nombreChofer.get(String(enCurso.choferId)) : null) ?? v.choferHabitual;
  const duracion = (a: string, b: string | null) => (b ? `${Math.floor((Date.parse(b) - Date.parse(a)) / 3_600_000)}:${String(Math.floor(((Date.parse(b) - Date.parse(a)) % 3_600_000) / 60_000)).padStart(2, "0")}` : "—");
  const resKm = resumenKm(kmTodo, hoy);
  const porDia = new Map<string, number>();
  for (const f of kmTodo) porDia.set(f.dia, (porDia.get(f.dia) ?? 0) + f.km);
  const grafico = diasRango(inicioKm, hoy).map((d) => ({ dia: d, km: Math.round((porDia.get(d) ?? 0) * 10) / 10 }));
  const odo = odometroEstimado(base.km, base.desde, kmTodo);
  const nkm = (n: number) => n.toLocaleString("it-IT", { maximumFractionDigits: 1 });
  const pos = gps?.positions.find((p) => p.targa === v.targa);
  const mov = movimiento(pos);
  const movClase = { en_marcha: "veh-ok", parado: "veh-aviso", sin_senal: "veh-mal", sin_gps: "veh-gris" }[mov];
  const docsPorTipo = new Map(v.docs.map((d) => [d.tipo, d]));
  const fotosPorTipo = new Map<string, typeof fotosExtra>();
  for (const f of fotosExtra) fotosPorTipo.set(f.tipo, [...(fotosPorTipo.get(f.tipo) ?? []), f]);
  const titulo = [v.marca, v.modelo].filter(Boolean).join(" ") || "Vehículo sin modelo";
  const docsConAviso = v.docs.filter((d) => { const e = docEstado(d.vence ?? null).estado; return e === "vencido" || e === "por_vencer"; }).length;
  const estaEn = (app: "farmacia" | "trasporti") => Boolean(asignacion[app]?.ver);
  const serviceVencido = v.proximoServiceKm != null && v.kmRegistrados != null && v.kmRegistrados >= v.proximoServiceKm;

  return (
    <>
      <FlotaTabs active="lista" />
      <main style={{ padding: 10 }}>
        <div className="veh-perfil">
          <Link href="/flota">← Flota</Link>
          {msg && <p className={msg.ok ? "ok" : "err"} role="status">{msg.texto}</p>}

          <header className="card ficha-cabecera">
            <FotoMarco src={v.tieneFoto ? `/api/vehiculos/${v.id}/foto` : null} tipo="vehiculo" clase="fm-ficha-veh" titulo={`${v.targa} · ${titulo}`} />
            <div className="ficha-cab-datos">
              <div className="ficha-cab-titulo">
                <span className="veh-placa">{v.placaPendiente ? "Placa pendiente" : v.targa}</span>
                <h1>{titulo}</h1>
                {v.estado && <span className={`veh-badge ${v.estado === "activo" ? "veh-ok" : v.estado === "en_mecanica" ? "veh-mal" : v.estado === "prestamo" ? "veh-aviso" : "veh-gris"}`}>{ESTADO_TEXTO[v.estado]}</span>}
                {!v.activo && <span className="veh-badge veh-gris">De baja</span>}
              </div>
              {v.placaPendiente && <span className="veh-badge veh-aviso">Edita la placa cuando la tengas (guardada como {v.targa})</span>}
              <span className="muted">{[v.codigo, v.empresa, v.tipo, v.anio, combustibleTexto(v.combustible)].filter(Boolean).join(" · ") || "Sin datos"}{v.estadoNota ? ` — ${v.estadoNota}` : ""}</span>
              <span className="muted">{choferHoy ? <>Hoy lo maneja <b>{choferHoy}</b></> : "Libre hoy"}</span>
              <div className="veh-chips">
                {estaEn("farmacia") && <span className="veh-badge c-farm">One Driver Salute</span>}
                {estaEn("trasporti") && <span className="veh-badge c-tras">ONE DRIVER Express</span>}
                {!estaEn("farmacia") && !estaEn("trasporti") && <span className="veh-badge veh-gris">Sin app asignada</span>}
                <span className={`veh-badge ${pos || v.gpsProvider ? "veh-ok" : "veh-gris"}`}>{pos ? `GPS ${pos.provider} · ${MOVIMIENTO_TEXTO[mov]}` : v.gpsProvider ? `GPS ${v.gpsProvider}` : "Sin GPS"}</span>
                {docsConAviso > 0 && <span className="veh-badge veh-aviso">{docsConAviso} documento(s) por revisar</span>}
                {serviceVencido && <span className="veh-badge veh-mal">Service vencido</span>}
              </div>
            </div>
            {puedeEditar && (
              <div className="ficha-cab-botones">
                <Modal titulo="Editar vehículo" subtitulo={v.targa} ancla="editar-datos" ancho={860} disparador={<><Icono name="editar" size={16} /> Editar</>}><VehicleForm vehicle={v} /></Modal>
                <FotoVehiculo id={v.id} />
                {session.role === "admin" && v.tieneFoto && <BotonBorrar accion="foto" id={v.id} etiqueta="🗑 Quitar foto" mensaje="¿Quitar la foto de este vehículo? Esto no se puede deshacer." />}
              </div>
            )}
          </header>

          <FichaPestanas clave={`vehiculo-${v.id}`} pestanas={[
            { id: "resumen", etiqueta: "Resumen", contenido: (
              <div style={{ display: "grid", gap: 10 }}>
                <h2 className="veh-sec">Este mes</h2>
          <div className="veh-numeros">
            <div><b>{trasporti ? delMes.length : "—"}</b><span>servicios</span></div>
            <div><b>{kmTodo.length ? nkm(resKm.mes) : "—"}</b><span>km recorridos</span></div>
            <div><b>{trasporti ? `${horasMes} h` : "—"}</b><span>de ruta</span></div>
            <div><b>{trasporti ? choferesMes : "—"}</b><span>choferes</span></div>
          </div>
          {!trasporti && <p className="muted" style={{ margin: 0 }}>Servicios, horas y choferes llegan de Trasporti, que aún no está conectado. Los km vienen de OneTrack.</p>}

                <div className="ficha-grid">
                  <div style={{ display: "grid", gap: 6, alignContent: "start" }}>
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

                  </div>
                  <div style={{ display: "grid", gap: 6, alignContent: "start" }}>
                    <h2 className="veh-sec">Kilómetros (OneTrack)</h2>
          <div className="card" style={{ display: "grid", gap: 10 }}>
            {kmTodo.length === 0 ? (
              <span className="muted">Todavía no hay km guardados para esta matrícula. Se llenan al sincronizar con OneTrack (Flota → Kilómetros).</span>
            ) : (
              <>
                {resKm.prueba && <span className="veh-badge veh-aviso">Incluye datos de PRUEBA, no reales</span>}
                <dl className="veh-datos">
                  <dt>Hoy</dt><dd>{nkm(resKm.hoy)} km</dd>
                  <dt>Ayer</dt><dd>{nkm(resKm.ayer)} km</dd>
                  <dt>Últimos 7 días</dt><dd>{nkm(resKm.sieteDias)} km</dd>
                  <dt>Este mes</dt><dd>{nkm(resKm.mes)} km</dd>
                  <dt>Acumulado en el hub</dt><dd>{nkm(resKm.total)} km ({resKm.dias} días con dato)</dd>
                </dl>
                <KmGrafico datos={grafico} />
              </>
            )}
            <p style={{ margin: 0 }}>
              <a className="btn" href={`/api/km/exportar?targa=${encodeURIComponent(v.targa)}&desde=${inicioKm}&hasta=${hoy}`}>Exportar últimos 30 días a Excel</a>
              {" "}<Link href="/flota/km">Ver toda la flota</Link>
            </p>
            <p className="muted" style={{ margin: 0 }}>
              Odómetro estimado: <strong>{odo == null ? "sin odómetro base" : `${nkm(odo)} km (estimado)`}</strong>. Es el odómetro base que se anota aquí + los km que el hub ha sumado desde esa fecha; no es el odómetro real del vehículo.
            </p>
            {puedeEditar && (
              <form method="post" action="/api/vehiculos" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
                <input type="hidden" name="accion" value="km_base" />
                <input type="hidden" name="id" value={v.id} />
                <label>Odómetro base (km)<input name="km_base" inputMode="numeric" defaultValue={base.km ?? ""} /></label>
                <label>Medido el día<input type="date" name="km_base_desde" defaultValue={base.desde ?? hoy} /></label>
                <button type="submit">Guardar base</button>
              </form>
            )}
          </div>

                  </div>
                </div>
              </div>
            ) },
            { id: "documentos", etiqueta: "Documentos", contador: v.docs.length, aviso: docsConAviso > 0, contenido: (
              <div style={{ display: "grid", gap: 8 }}>
          <DocsVista resumen={<span className="muted">{v.docs.length} de {DOC_TIPOS.length} cargados{docsConAviso ? ` · ${docsConAviso} por revisar` : ""} · toca uno para ver sus fotos y actualizarlo</span>}>
          {DOC_TIPOS.map(({ tipo, nombre }) => {
            const d = docsPorTipo.get(tipo);
            const e = docEstado(d?.vence ?? null);
            const sinVto = tipo === "libretto" && !d?.vence;
            const clase = !d ? "veh-mal" : sinVto ? "veh-ok" : ETIQUETA[e.estado].clase;
            const estadoTxt = !d ? "Falta" : sinVto ? "Sin vencimiento" : ETIQUETA[e.estado].texto(e.dias);
            const extras = fotosPorTipo.get(tipo) ?? [];
            const nFotos = (d?.tieneArchivo ? 1 : 0) + extras.length;
            return (
              <div key={tipo} className={`doc-fila ${clase}${d ? "" : " vacio"}`}>
              <Modal titulo={nombre} subtitulo={v.targa} claseDisparador="doc-fila-main" ancho={820}
                disparador={
                  <>
                    <span className="doc-fila-mini">{d?.tieneArchivo && !d.esPdf ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={d.tieneMiniatura ? `/api/vehiculos/${v.id}/documento/${tipo}?mini=1` : `/api/vehiculos/${v.id}/documento/${tipo}`} alt="" loading="lazy" /> : d?.tieneArchivo ? <span className="doc-pdf">PDF</span> : <IconoDoc tipo={tipo} size={20} />}</span>
                    <span className="doc-fila-nombre"><strong>{nombre.split(" (")[0]}</strong><small>{d?.numero ? `N.º ${d.numero}` : d ? "Sin número" : "Sin cargar"}</small></span>
                    <span className="doc-fila-dato"><small>Emisión</small>{fecha(d?.inicio ?? null)}</span>
                    <span className="doc-fila-dato"><small>Vence</small>{fecha(d?.vence ?? null)}</span>
                    <span className="doc-fila-fotos" title="Fotos y archivos"><Icono name="camara" size={13} /> {nFotos}</span>
                    <span className={`veh-badge ${clase}`}>{estadoTxt}</span>
                    <span className="doc-fila-ir"><Icono name="flecha" size={16} /></span>
                  </>
                }>
                <div className="doc-detalle">
                  <dl className="doc-detalle-datos">
                    <div><dt>Estado</dt><dd><span className={`veh-badge ${clase}`}>{estadoTxt}</span></dd></div>
                    <div><dt>Número</dt><dd>{d?.numero ?? "—"}</dd></div>
                    <div><dt>Inicio</dt><dd>{fecha(d?.inicio ?? null)}</dd></div>
                    <div><dt>Vencimiento</dt><dd>{fecha(d?.vence ?? null)}</dd></div>
                  </dl>
                  <h3 className="doc-detalle-tit">Fotos y archivos</h3>
                  <div className="doc-card-fotos">
                    {d?.tieneArchivo ? (
                      <div className="foto-extra">
                        <VisorDocumento src={`/api/vehiculos/${v.id}/documento/${tipo}`} esPdf={Boolean(d.esPdf)} tieneMiniatura={Boolean(d.tieneMiniatura)} titulo={nombre} />
                        <span className="foto-extra-pie">Principal</span>
                      </div>
                    ) : <div className="doc-sin-foto"><Icono name="camara" size={22} /><small>Sin foto principal</small></div>}
                    <FotosExtra entidad="vehiculo" ownerId={v.id} tipo={tipo} titulo={nombre} fotos={extras} puedeSubir={puedeEditar} puedeQuitar={session.role === "admin"} hayPrincipal={Boolean(d?.tieneArchivo)} />
                  </div>
                  {puedeEditar && (
                    <details className="doc-card-editar" open={!d}>
                      <summary>{d ? "Actualizar datos o foto principal" : "Subir el documento"}</summary>
                      <div style={{ marginTop: 8 }}>
                        <FormDocumento vehicleId={v.id} tipo={tipo} esSeguro={tipo === "seguro"} esLibretto={tipo === "libretto"} vence={d?.vence ?? ""} numero={d?.numero ?? ""} inicio={d?.inicio ?? ""} tieneDoc={false} />
                      </div>
                    </details>
                  )}
                  {session.role === "admin" && d && (
                    <div className="doc-detalle-peligro">
                      {d.tieneArchivo && <BotonBorrar accion="archivo_doc" id={v.id} tipo={tipo} etiqueta="🗑 Quitar archivo" discreto mensaje={`¿Quitar el archivo de «${nombre}»? Se conservan la fecha y el número. Esto no se puede deshacer.`} />}
                      <BotonBorrar accion="documento" id={v.id} tipo={tipo} etiqueta="🗑 Borrar documento" discreto mensaje={`¿Borrar «${nombre}» completo (fecha, número y archivo)? Esto no se puede deshacer.`} />
                    </div>
                  )}
                </div>
              </Modal>
              <span className="doc-fila-acc">
                {d?.tieneArchivo && (
                  <>
                    <a className="lv-icono" href={`/api/vehiculos/${v.id}/documento/${tipo}`} target="_blank" rel="noopener" title="Abrir el archivo" aria-label={`Abrir ${nombre}`}><Icono name="ojo" size={16} /></a>
                    <a className="lv-icono" href={`/api/vehiculos/${v.id}/documento/${tipo}?dl=1`} download title="Descargar" aria-label={`Descargar ${nombre}`}><Icono name="descargar" size={16} /></a>
                  </>
                )}
              </span>
              </div>
            );
          })}
          </DocsVista>


              </div>
            ) },
            { id: "historial", etiqueta: "Historial", contenido: (
              <div style={{ display: "grid", gap: 10 }}>
                <h2 className="veh-sec">Últimos servicios</h2>
          {!trasporti ? (
            <p className="muted">Trasporti aún no está conectado: no hay servicios que mostrar.</p>
          ) : misServicios.length === 0 ? (
            <p className="muted">Sin servicios recientes con este vehículo (Trasporti entrega solo los últimos días).</p>
          ) : (
            <div className="veh-tabla">
              <table>
                <thead><tr><th>Fecha</th><th>Chofer</th><th>Servicio</th><th>Km</th><th>Duración</th></tr></thead>
                <tbody>
                  {misServicios.slice(0, 15).map((x) => (
                    <tr key={`${x.servicioId}-${x.desde}`}>
                      <td>{x.desde.slice(8, 10)}/{x.desde.slice(5, 7)}</td>
                      <td>{(x.choferId != null ? nombreChofer.get(String(x.choferId)) : null) ?? "—"}</td>
                      <td>{String(x.servicioId)}</td>
                      <td>—</td>
                      <td>{duracion(x.desde, x.hasta)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

                <h2 className="veh-sec">Documentos reemplazados</h2>
                {historial.length === 0 ? (
                  <Vacio icono="vacio">Todavía no se ha reemplazado ningún documento de este vehículo.</Vacio>
                ) : (
                  <section className="card">
                    <ol className="linea-tiempo">
                      {historial.map((h, i) => (
                        <li key={i}>
                          <span className="lt-punto" />
                          <div>
                            <strong>{DOC_TIPOS.find((t) => t.tipo === h.tipo)?.nombre ?? h.tipo} reemplazado</strong>
                            <p className="muted">El anterior vencía el {fecha(h.vence)}{h.numero ? ` · Nº ${h.numero}` : ""}</p>
                            <small className="muted">{fecha(h.archivadoEn)}{h.archivadoPor ? ` · ${h.archivadoPor}` : ""}</small>
                          </div>
                        </li>
                      ))}
                    </ol>
                  </section>
                )}
              </div>
            ) },
            { id: "apps", etiqueta: "Apps y GPS", contenido: (
              <div style={{ display: "grid", gap: 10 }}>
                <section className="card" style={{ display: "grid", gap: 10 }}>
                  <h3 style={{ margin: 0, fontSize: 15 }}>Pertenece a</h3>
                  <div className="pertenece">
                    <div className={`pertenece-app ${estaEn("farmacia") ? "si" : ""}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/apps/farmacia.png" alt="" /><div><strong>One Driver Salute</strong><span>{estaEn("farmacia") ? "Sí aparece" : "No aparece"}</span></div>
                    </div>
                    <div className={`pertenece-app ${estaEn("trasporti") ? "si" : ""}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/apps/trasporti.png" alt="" /><div><strong>ONE DRIVER Express</strong><span>{estaEn("trasporti") ? "Sí aparece" : "No aparece"}</span></div>
                    </div>
                  </div>
                  {session.role === "admin" && (
                    <>
                      <p className="muted" style={{ margin: 0 }}>Para cambiarlo, elige una opción: verás un resumen y nada cambia hasta que confirmes.</p>
                      <PerteneceA entidad="vehiculos" id={v.id} />
                    </>
                  )}
                </section>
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

              </div>
            ) },
            { id: "datos", etiqueta: "Datos", contenido: (
              <div style={{ display: "grid", gap: 10 }}>
          <div className="ficha-grid">
                  <section className="card ficha-bloque">
                    <h3><Icono name="vehiculo" size={16} /> Vehículo</h3>
                    <dl className="ficha-dl">
                      <Dato l="Placa" v={v.placaPendiente ? "Pendiente" : v.targa} /><Dato l="Código" v={v.codigo} />
                      <Dato l="Marca" v={v.marca} /><Dato l="Modelo" v={v.modelo} />
                      <Dato l="Año" v={v.anio ? String(v.anio) : null} /><Dato l="Tipo" v={v.tipo} />
                      <Dato l="Combustible" v={combustibleTexto(v.combustible)} /><Dato l="Categoría de consumo" v={categoriaConsumoTexto(v.categoriaConsumo)} />
                      <Dato l="Bastidor (VIN)" v={v.vin} />
                    </dl>
                  </section>
                  <section className="card ficha-bloque">
                    <h3><Icono name="seguro" size={16} /> Empresa y seguro</h3>
                    <dl className="ficha-dl">
                      <Dato l="Empresa" v={v.empresa} /><Dato l="Titular" v={v.titular} />
                      <Dato l="Estado" v={v.estado ? `${ESTADO_TEXTO[v.estado]}${v.estadoNota ? ` — ${v.estadoNota}` : ""}` : null} /><Dato l="Fecha de compra" v={v.fechaCompra ? fecha(v.fechaCompra) : null} />
                      <Dato l="Compañía de seguros" v={v.companiaSeguro} /><Dato l="Cobertura RCA" v={v.estadoCobertura} />
                    </dl>
                  </section>
                  <section className="card ficha-bloque">
                    <h3><Icono name="persona" size={16} /> Uso y mantenimiento</h3>
                    <dl className="ficha-dl">
                      <Dato l="Chofer habitual" v={v.choferHabitual} /><Dato l="Km registrados" v={v.kmRegistrados != null ? miles(v.kmRegistrados) : null} />
                      <Dato l="Próximo service" v={v.proximoServiceKm != null ? `${miles(v.proximoServiceKm)}${serviceVencido ? " (vencido)" : ""}` : null} />
                      <Dato l="Notas" v={v.notas} full />
                    </dl>
                  </section>
                </div>
          {session.role === "admin" && (
            <section className="card" id="zona-peligro" style={{ display: "grid", gap: 8 }}>
              <strong>Dar de baja o eliminar</strong>
              <p className="muted" style={{ margin: 0 }}>«Archivar» lo deja de baja y lo desactiva en Trasporti y Farmacia (no borra nada). «Eliminar definitivamente» borra el vehículo con su foto, documentos e historial, no se puede deshacer y no se permite si sigue activo en esas apps.</p>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <BotonBorrar accion="vehiculo_archivar" id={v.id} etiqueta="Archivar (dar de baja)" mensaje={`¿Archivar ${v.targa}? Quedará de baja y se desactivará en Trasporti y Farmacia.`} />
                <BotonBorrar accion="vehiculo_eliminar" id={v.id} peligro etiqueta="Eliminar definitivamente…" volver="/flota" escribir={v.targa}
                  mensaje={`Esto no se puede deshacer.\nSe borrará ${v.targa} con su foto, ${v.docs.length} documento(s) y su historial.`} />
              </div>
            </section>
          )}

              </div>
            ) },
          ]} />
        </div>
      </main>
    </>
  );
}

function Dato({ l, v, full }: { l: string; v: string | null | undefined; full?: boolean }) {
  return (
    <div className={full ? "ficha-dato completo" : "ficha-dato"}>
      <dt>{l}</dt>
      <dd>{v || "—"}</dd>
    </div>
  );
}
