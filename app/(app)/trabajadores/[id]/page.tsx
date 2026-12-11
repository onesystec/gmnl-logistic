import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Icono, IconoDoc, Vacio } from "@/components/Iconos";
import VisorDocumento from "@/components/VisorDocumento";
import BotonBorrar from "@/components/BotonBorrar";
import WorkerForm from "@/components/WorkerForm";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { getUser, ROLES } from "@/lib/users";
import { nombreCompleto, puestoNombre, ROL_NOMBRE } from "@/lib/workers";
import { getWorker } from "@/lib/workersDb";
import FotoTrabajador from "@/components/FotoTrabajador";
import FormDocumentoPersona from "@/components/FormDocumentoPersona";
import { listWorkerDocs, listWorkerHistorial } from "@/lib/workerDocsDb";
import { PERSONA_DOC_TIPOS } from "@/lib/personaDocs";
import { docEstado } from "@/lib/vehicles";
import AppsNiveles from "@/components/AppsNiveles";
import { HUB_APPS } from "@/lib/hubApps";
import { PLANTILLA_POR_PUESTO } from "@/lib/permisos";
import { getWorkerApps, listPlantillas } from "@/lib/permisosDb";
import { appsDeTrabajadores } from "@/lib/activacionDb";
import FichaPestanas from "@/components/FichaPestanas";
import DocsVista from "@/components/DocsVista";
import FotoMarco from "@/components/FotoMarco";
import Modal from "@/components/Modal";
import PerteneceA from "@/components/PerteneceA";
import FotosExtra from "@/components/FotosExtra";
import { listDocFotos } from "@/lib/docFotosDb";
import { correosResponsables, estadoClaveApp, personalManda, vinculoApp } from "@/lib/personalAppsDb";

export const dynamic = "force-dynamic";

const MENSAJES: Record<string, { texto: string; ok: boolean }> = {
  creado: { texto: "Trabajador creado. Ya puedes crearle un acceso.", ok: true },
  guardado: { texto: "Datos guardados.", ok: true },
  rol_ok: { texto: "Rol actualizado.", ok: true },
  desactivado: { texto: "Acceso desactivado: ya no puede entrar.", ok: true },
  reactivado: { texto: "Acceso reactivado.", ok: true },
  datos: { texto: "Faltan datos o no son válidos.", ok: false },
  sin_email: { texto: "Para crear el acceso, primero pon el correo del trabajador.", ok: false },
  ya_tiene_acceso: { texto: "Ese trabajador ya tiene acceso.", ok: false },
  sin_acceso: { texto: "Ese trabajador todavía no tiene acceso.", ok: false },
  email_acceso: { texto: "No se puede cambiar el correo mientras tenga acceso: el acceso usa ese correo.", ok: false },
  tu_acceso: { texto: "No puedes desactivar ni borrar tu propio acceso.", ok: false },
  tu_rol: { texto: "No puedes quitarte a ti mismo el rol de administrador.", ok: false },
  existe: { texto: "Ya existe otra persona con ese correo o ese documento.", ok: false },
  foto_ok: { texto: "Foto guardada.", ok: true },
  doc_ok: { texto: "Documento guardado.", ok: true },
  fecha: { texto: "La fecha no es válida.", ok: false },
  archivo: { texto: "El archivo no es válido (foto o PDF de hasta unos 600 KB).", ok: false },
  doc_sin_datos: { texto: "No se guardó: no se leyó ningún dato del archivo. Sube otra foto más nítida, o usa «Guardar de todos modos sin datos».", ok: false },
  doc_otra_persona: { texto: "No se guardó: el documento parece de otra persona. Elige «moverlo» o «guardar de todos modos» al subirlo.", ok: false },
  doc_reemplazo: { texto: "No se guardó: el documento nuevo vence antes que el actual (vigente). Marca que quieres reemplazarlo.", ok: false },
  doc_cf_duplicado: { texto: "El documento se guardó, pero el codice fiscale ya lo tiene otra persona: no se copió a la ficha.", ok: false },
  sin_permiso: { texto: "Solo los administradores pueden hacer eso.", ok: false },
  apps_ok: { texto: "Aplicaciones guardadas. El cambio queda en la actividad.", ok: true },
  plantilla_aplicada: { texto: "Perfil aplicado (rol y aplicaciones). El cambio queda en la actividad.", ok: true },
  sin_bd: { texto: "La base de datos aún no está conectada.", ok: false },
  no_manda: { texto: "Primero activa «Que mande GMNL» en Trabajadores: hasta entonces Express no acepta contraseñas de GMNL.", ok: false },
  inactivo: { texto: "Esta persona está inactiva: actívala antes de darle acceso a una app.", ok: false },
  avisar_a: { texto: "Elige a quién se envía la contraseña (un responsable o administrador con correo).", ok: false },
  error: { texto: "No se pudo completar la acción. Inténtalo de nuevo.", ok: false },
};

export default async function Ficha({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  if (session.role !== "admin") redirect("/");
  const { id: idRaw } = await params;
  const { m } = await searchParams;
  const id = Number(idRaw);
  if (!dbEnabled() || !Number.isInteger(id) || id <= 0) notFound();
  const w = await getWorker(id);
  if (!w) notFound();
  const user = w.email ? await getUser(w.email) : null;
  const [plantillas, appsAcceso, docs, historial, appsOpTodas, fotosExtra] = await Promise.all([listPlantillas(), getWorkerApps(w.id), listWorkerDocs(w.id), listWorkerHistorial(w.id), appsDeTrabajadores(), listDocFotos("trabajador", w.id)]);
  const appsOp = appsOpTodas.get(w.id) ?? [];
  const [enlaceExpress, claveExpress, responsables, mandaExpress] = await Promise.all([vinculoApp(w.id, "trasporti"), estadoClaveApp(w.id, "trasporti"), correosResponsables(), personalManda("trasporti")]);
  const avisables = [...new Map([...responsables, { email: session.email.toLowerCase(), nombre: "Yo" }].map((c) => [c.email, c])).values()];
  const fotosPorTipo = new Map<string, typeof fotosExtra>();
  for (const f of fotosExtra) fotosPorTipo.set(f.tipo, [...(fotosPorTipo.get(f.tipo) ?? []), f]);
  const docsConAviso = docs.filter((d) => { const e = docEstado(d.vence ?? null).estado; return e === "vencido" || e === "por_vencer"; }).length;
  const subtitulo = [puestoNombre(w.puesto), w.area, w.empresa].filter(Boolean).join(" · ");
  const docPorTipo = new Map(docs.map((d) => [d.tipo, d]));
  const fechaTxt = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "—");
  const plantillaSugerida = PLANTILLA_POR_PUESTO[w.puesto] ?? "oficina";
  const msg = m ? MENSAJES[m] : undefined;
  const esYo = !!user && user.email.toLowerCase() === session.email.toLowerCase();

  const datos = (
    <div className="ficha-grid">
      <section className="card ficha-bloque">
        <h3><Icono name="persona" size={16} /> Datos personales</h3>
        <dl className="ficha-dl">
          <Dato l="Nombre" v={nombreCompleto(w)} full />
          <Dato l="Codice fiscale" v={w.documento} />
          <Dato l="Fecha de nacimiento" v={w.fechaNacimiento ? fechaTxt(w.fechaNacimiento) : null} />
          <Dato l="Lugar de nacimiento" v={w.lugarNacimiento} />
          <Dato l="Nacionalidad" v={w.nacionalidad} />
          <Dato l="Dirección" v={w.direccion} full />
        </dl>
      </section>
      <section className="card ficha-bloque">
        <h3><Icono name="vehiculo" size={16} /> Datos laborales y contacto</h3>
        <dl className="ficha-dl">
          <Dato l="Puesto" v={puestoNombre(w.puesto)} />
          <Dato l="Cargo" v={w.cargo} />
          <Dato l="Área" v={w.area} />
          <Dato l="Empresa" v={w.empresa} />
          <Dato l="Teléfono" v={w.telefono} />
          <Dato l="Correo" v={w.email} />
          <Dato l="Vehículo habitual" v={w.vehiculoHabitual} />
          <Dato l="Estado" v={w.activo ? "Activo" : "Inactivo"} />
          <Dato l="Notas" v={w.notas} full />
        </dl>
      </section>
    </div>
  );

  const historialTab = historial.length === 0 ? (
    <Vacio icono="vacio">Sin movimientos todavía. Aquí aparecen los documentos que se reemplazan (con la fecha y quién lo hizo).</Vacio>
  ) : (
    <section className="card">
      <ol className="linea-tiempo">
        {historial.map((h, i) => (
          <li key={i}>
            <span className="lt-punto" />
            <div>
              <strong>{PERSONA_DOC_TIPOS.find((t) => t.tipo === h.tipo)?.nombre ?? h.tipo} reemplazado</strong>
              <p className="muted">El anterior vencía el {fechaTxt(h.vence)}</p>
              <small className="muted">{fechaTxt(h.archivadoEn)}{h.archivadoPor ? ` · ${h.archivadoPor}` : ""}</small>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );

  return (
    <>
      <main style={{ padding: 10 }}>
        <div className="veh-perfil">
          <Link href="/trabajadores">← Trabajadores</Link>
          {msg && <p className={msg.ok ? "ok" : "err"} role="status">{msg.texto}</p>}

          <header className="card ficha-cabecera">
            <FotoMarco src={w.tieneFoto ? `/api/trabajadores/${w.id}/foto` : null} tipo="persona" clase="fm-ficha" titulo={nombreCompleto(w)} />
            <div className="ficha-cab-datos">
              <div className="ficha-cab-titulo">
                <h1>{nombreCompleto(w)}</h1>
                <span className={`veh-badge ${w.activo ? "veh-ok" : "veh-gris"}`}>{w.activo ? "Activo" : "Inactivo"}</span>
              </div>
              <span className="muted">{subtitulo || "Sin puesto"}{w.documento ? ` · CF ${w.documento}` : ""}</span>
              <div className="veh-chips">
                {appsOp.includes("farmacia") && <span className="veh-badge c-farm">One Driver Salute</span>}
                {appsOp.includes("trasporti") && <span className="veh-badge c-tras">ONE DRIVER Express</span>}
                {appsOp.length === 0 && <span className="veh-badge veh-gris">Sin app asignada</span>}
                <span className={`veh-badge ${user ? (user.activo ? "veh-ok" : "veh-mal") : "veh-gris"}`}>{user ? (user.activo ? "Con acceso a GMNL" : "Acceso desactivado") : "Sin acceso a GMNL"}</span>
                {docsConAviso > 0 && <span className="veh-badge veh-aviso">{docsConAviso} documento(s) por revisar</span>}
                {w.trasportiId && <span className="veh-badge veh-gris">Importado de Trasporti</span>}
              </div>
            </div>
            <div className="ficha-cab-botones">
              <Modal titulo="Editar trabajador" subtitulo={nombreCompleto(w)} ancla="editar-perfil" ancho={860} disparador={<><Icono name="editar" size={16} /> Editar</>}><WorkerForm worker={w} /></Modal>
              <FotoTrabajador id={w.id} />
              {w.tieneFoto && <BotonBorrar accion="trabajador_foto" id={w.id} etiqueta="🗑 Quitar foto" mensaje="¿Quitar la foto de esta persona? Esto no se puede deshacer." />}
            </div>
          </header>

          <FichaPestanas clave={`trabajador-${w.id}`} pestanas={[
            { id: "ficha", etiqueta: "Ficha", contenido: (
              <div style={{ display: "grid", gap: 10 }}>
                {datos}
          <section className="card" style={{ display: "grid", gap: 8 }}>
            <strong>Dar de baja o eliminar</strong>
            <p className="muted" style={{ margin: 0 }}>«Archivar» lo deja inactivo, le quita el acceso y lo desactiva en Trasporti y Farmacia (no borra nada). «Eliminar definitivamente» no se puede deshacer y no se permite si sigue activo en alguna de esas apps.</p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <BotonBorrar accion="trabajador_archivar" id={w.id} etiqueta="Archivar (dar de baja)" mensaje={`¿Archivar a ${nombreCompleto(w)}? Quedará inactivo${user ? ", sin acceso" : ""} y se desactivará en Trasporti y Farmacia.`} />
              <BotonBorrar accion="trabajador_eliminar" id={w.id} peligro etiqueta="Eliminar definitivamente…" volver="/trabajadores" escribir={nombreCompleto(w)} mensaje={`Esto no se puede deshacer.\nSe borrará a ${nombreCompleto(w)}${user ? " y su acceso (usuario)" : ""}.`} />
            </div>
          </section>

              </div>
            ) },
            { id: "documentos", etiqueta: "Documentos", contador: docs.length, aviso: docsConAviso > 0, contenido: (
              <div style={{ display: "grid", gap: 8 }}>
          <DocsVista resumen={<span className="muted">{docs.length} de {PERSONA_DOC_TIPOS.length} cargados{docsConAviso ? ` · ${docsConAviso} por revisar` : ""} · toca uno para ver sus fotos y actualizarlo</span>}>
          {PERSONA_DOC_TIPOS.map(({ tipo, nombre, sinVencimiento }) => {
            const d = docPorTipo.get(tipo);
            const e = docEstado(d?.vence ?? null);
            const clase = !d ? "veh-mal" : sinVencimiento && !d.vence ? "veh-ok" : e.estado === "vencido" ? "veh-mal" : e.estado === "por_vencer" ? "veh-aviso" : e.estado === "sin_fecha" ? "veh-gris" : "veh-ok";
            const extras = fotosPorTipo.get(tipo) ?? [];
            const nFotos = (d?.tieneArchivo ? 1 : 0) + extras.length;
            const estadoTxt = !d ? "Falta" : sinVencimiento && !d.vence ? "Sin vencimiento" : e.estado === "vencido" ? "Vencido" : e.estado === "por_vencer" ? `Vence en ${e.dias} d` : e.estado === "sin_fecha" ? "Sin fecha" : "Vigente";
            return (
              <div key={tipo} className={`doc-fila ${clase}${d ? "" : " vacio"}`}>
              <Modal titulo={nombre} subtitulo={nombreCompleto(w)} claseDisparador="doc-fila-main" ancho={820}
                disparador={
                  <>
                    <span className="doc-fila-mini">{d?.tieneArchivo && !d.esPdf ? /* eslint-disable-next-line @next/next/no-img-element */ <img src={d.tieneMiniatura ? `/api/trabajadores/${w.id}/documento/${tipo}?mini=1` : `/api/trabajadores/${w.id}/documento/${tipo}`} alt="" loading="lazy" /> : d?.tieneArchivo ? <span className="doc-pdf">PDF</span> : <IconoDoc tipo={tipo} size={20} />}</span>
                    <span className="doc-fila-nombre"><strong>{nombre.split(" (")[0]}</strong><small>{d?.numero ? `N.º ${d.numero}` : d ? "Sin número" : "Sin cargar"}</small></span>
                    <span className="doc-fila-dato"><small>Emisión</small>{fechaTxt(d?.inicio ?? null)}</span>
                    <span className="doc-fila-dato"><small>Vence</small>{fechaTxt(d?.vence ?? null)}</span>
                    <span className="doc-fila-fotos" title="Fotos y archivos"><Icono name="camara" size={13} /> {nFotos}</span>
                    <span className={`veh-badge ${clase}`}>{estadoTxt}</span>
                    <span className="doc-fila-ir"><Icono name="flecha" size={16} /></span>
                  </>
                }>
                <div className="doc-detalle">
                  <dl className="doc-detalle-datos">
                    <div><dt>Estado</dt><dd><span className={`veh-badge ${clase}`}>{estadoTxt}</span></dd></div>
                    <div><dt>Número</dt><dd>{d?.numero ?? "—"}</dd></div>
                    <div><dt>Emisión</dt><dd>{fechaTxt(d?.inicio ?? null)}</dd></div>
                    <div><dt>Vencimiento</dt><dd>{fechaTxt(d?.vence ?? null)}</dd></div>
                    <div><dt>Autoridad</dt><dd>{d?.autoridad ?? "—"}</dd></div>
                  </dl>
                  <h3 className="doc-detalle-tit">Fotos y archivos</h3>
                  <div className="doc-card-fotos">
                    {d?.tieneArchivo ? (
                      <div className="foto-extra">
                        <VisorDocumento src={`/api/trabajadores/${w.id}/documento/${tipo}`} esPdf={Boolean(d.esPdf)} tieneMiniatura={Boolean(d.tieneMiniatura)} titulo={nombre} />
                        <span className="foto-extra-pie">Principal</span>
                      </div>
                    ) : <div className="doc-sin-foto"><Icono name="camara" size={22} /><small>Sin foto principal</small></div>}
                    <FotosExtra entidad="trabajador" ownerId={w.id} tipo={tipo} titulo={nombre} fotos={extras} puedeSubir puedeQuitar hayPrincipal={Boolean(d?.tieneArchivo)} />
                  </div>
                  <details className="doc-card-editar" open={!d}>
                    <summary>{d ? "Actualizar datos o foto principal" : "Subir el documento"}</summary>
                    <div style={{ marginTop: 8 }}>
                      <FormDocumentoPersona workerId={w.id} tipo={tipo} sinVencimiento={Boolean(sinVencimiento)} conInicio={tipo !== "codice_fiscale"} vence={d?.vence ?? ""} numero={d?.numero ?? ""} inicio={d?.inicio ?? ""} autoridad={d?.autoridad ?? ""} />
                    </div>
                  </details>
                  {d && (
                    <div className="doc-detalle-peligro">
                      {d.tieneArchivo && <BotonBorrar accion="trabajador_archivo_doc" id={w.id} tipo={tipo} etiqueta="🗑 Quitar archivo" discreto mensaje={`¿Quitar el archivo de «${nombre}»? Se conservan la fecha y el número. Esto no se puede deshacer.`} />}
                      <BotonBorrar accion="trabajador_documento" id={w.id} tipo={tipo} etiqueta="🗑 Borrar documento" discreto mensaje={`¿Borrar «${nombre}» completo (fecha, número y archivo)? Esto no se puede deshacer.`} />
                    </div>
                  )}
                </div>
              </Modal>
              <span className="doc-fila-acc">
                {d?.tieneArchivo && (
                  <>
                    <a className="lv-icono" href={`/api/trabajadores/${w.id}/documento/${tipo}`} target="_blank" rel="noopener" title="Abrir el archivo" aria-label={`Abrir ${nombre}`}><Icono name="ojo" size={16} /></a>
                    <a className="lv-icono" href={`/api/trabajadores/${w.id}/documento/${tipo}?dl=1`} download title="Descargar" aria-label={`Descargar ${nombre}`}><Icono name="descargar" size={16} /></a>
                  </>
                )}
              </span>
              </div>
            );
          })}
          </DocsVista>

              </div>
            ) },
            { id: "historial", etiqueta: "Historial", contador: historial.length || undefined, contenido: historialTab },
            { id: "apps", etiqueta: "Apps", contenido: (
              <div style={{ display: "grid", gap: 10 }}>
                <section className="card" style={{ display: "grid", gap: 10 }}>
                  <h3 style={{ margin: 0, fontSize: 15 }}>Pertenece a</h3>
                  <div className="pertenece">
                    <div className={`pertenece-app ${appsOp.includes("farmacia") ? "si" : ""}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/apps/farmacia.png" alt="" /><div><strong>One Driver Salute</strong><span>{appsOp.includes("farmacia") ? "Sí aparece" : "No aparece"}</span></div>
                    </div>
                    <div className={`pertenece-app ${appsOp.includes("trasporti") ? "si" : ""}`}>
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src="/apps/trasporti.png" alt="" /><div><strong>ONE DRIVER Express</strong><span>{appsOp.includes("trasporti") ? "Sí aparece" : "No aparece"}</span></div>
                    </div>
                  </div>
                  <p className="muted" style={{ margin: 0 }}>Para cambiarlo, elige una opción: verás un resumen y nada cambia hasta que confirmes.</p>
                  <PerteneceA entidad="trabajadores" id={w.id} />
                </section>
          <section className="card" style={{ display: "grid", gap: 10 }}>
            <h3 style={{ margin: 0, fontSize: 15 }}>Cuenta en ONE DRIVER Express</h3>
            <p className="muted" style={{ margin: 0 }}>
              {enlaceExpress ? "Enlazado con su cuenta de Express." : appsOp.includes("trasporti") ? "Aparece en Express, pero todavía no tiene cuenta allí." : "No tiene cuenta en Express."}
              {" "}{mandaExpress ? "GMNL manda: nombre, teléfono, correo, nacimiento, dirección, documentos y foto se cambian aquí y Express los copia." : "Por ahora Express sigue mandando en su personal (se activa en Trabajadores)."}
              {claveExpress && <> Contraseña de Express creada en GMNL el {claveExpress.creadoEn}{claveExpress.creadoPor ? ` por ${claveExpress.creadoPor}` : ""}.</>}
            </p>
            {!mandaExpress ? (
              <p className="muted" style={{ margin: 0 }}>Las contraseñas de Express se crean aquí cuando GMNL manda en el personal de Express.</p>
            ) : w.email && w.activo ? (
              <form method="post" action="/api/trabajadores" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
                <input type="hidden" name="accion" value="clave_app" />
                <input type="hidden" name="id" value={w.id} />
                <label>Enviar los datos de acceso a
                  <select name="avisar_a" required defaultValue="">
                    <option value="" disabled>Elige un responsable o admin…</option>
                    {avisables.map((c) => <option key={c.email} value={c.email}>{c.nombre} · {c.email}</option>)}
                  </select>
                </label>
                <button type="submit">{enlaceExpress || claveExpress ? "Crear contraseña nueva de Express" : "Dar acceso a Express"}</button>
              </form>
            ) : (
              <p className="muted" style={{ margin: 0 }}>{w.activo ? "Para darle acceso a Express, primero guarda su correo." : "Está inactivo: no puede tener acceso a Express."}</p>
            )}
            <p className="muted" style={{ margin: 0, fontSize: 12 }}>GMNL crea la contraseña y te la muestra una vez; Express guarda solo una versión cifrada y envía usuario y contraseña al correo elegido para que se los entregue. {enlaceExpress ? "Su contraseña actual de Express deja de valer." : ""}</p>
          </section>
          <section className="card" style={{ display: "grid", gap: 12 }}>
            <form method="post" action="/api/trabajadores" style={{ display: "grid", gap: 10 }}>
              <input type="hidden" name="accion" value="apps" />
              <input type="hidden" name="id" value={w.id} />
              <p className="muted" style={{ margin: 0 }}>A qué aplicaciones tiene acceso y con qué nivel. Cada app consulta al hub su propio personal.</p>
              <AppsNiveles apps={HUB_APPS.map((x) => ({ id: x.id, nombre: x.nombre }))} inicial={appsAcceso as Record<string, string>} />
              <div><button type="submit">Guardar aplicaciones</button></div>
            </form>
            <form method="post" action="/api/trabajadores" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
              <input type="hidden" name="accion" value="aplicar_plantilla" />
              <input type="hidden" name="id" value={w.id} />
              <label>Aplicar un perfil
                <select name="plantilla" defaultValue={plantillaSugerida}>
                  {plantillas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </select>
              </label>
              <button className="ghost" type="submit">Aplicar perfil</button>
            </form>
          </section>

              </div>
            ) },
            { id: "acceso", etiqueta: "Acceso a GMNL", contenido: (
          <section className="card" style={{ display: "grid", gap: 10 }}>
            {!user ? (
              <form method="post" action="/api/trabajadores" style={{ display: "grid", gap: 10 }}>
                <input type="hidden" name="accion" value="crear_acceso" />
                <input type="hidden" name="id" value={w.id} />
                <p style={{ margin: 0 }}>
                  {w.email
                    ? <>Todavía no tiene acceso. Se creará con el usuario <strong>{w.email}</strong> y una contraseña temporal que se muestra <strong>una sola vez</strong>; tendrá que cambiarla al entrar.</>
                    : "Para crearle un acceso, primero guarda su correo en el perfil (más abajo)."}
                </p>
                {w.email && (
                  <>
                    <label>Perfil (rol y aplicaciones)
                      <select name="plantilla" defaultValue={plantillaSugerida}>
                        {plantillas.map((p) => <option key={p.id} value={p.id}>{p.nombre} · {ROL_NOMBRE[p.rol]}</option>)}
                      </select>
                    </label>
                    <div><button type="submit">Crear acceso</button></div>
                  </>
                )}
              </form>
            ) : (
              <>
                <p style={{ margin: 0 }}>
                  Usuario: <strong>{user.email}</strong> ·{" "}
                  <span className={`veh-badge ${user.activo ? "veh-ok" : "veh-mal"}`}>{user.activo ? "Activo" : "Desactivado"}</span>
                  {user.mustChange && <span className="veh-badge veh-aviso" style={{ marginLeft: 6 }}>Debe cambiar la contraseña</span>}
                </p>
                <form method="post" action="/api/trabajadores" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
                  <input type="hidden" name="accion" value="rol" />
                  <input type="hidden" name="id" value={w.id} />
                  <label>Rol
                    <select name="role" defaultValue={user.role}>
                      {ROLES.map((r) => <option key={r} value={r}>{ROL_NOMBRE[r]}</option>)}
                    </select>
                  </label>
                  <button className="ghost" type="submit">Cambiar rol</button>
                </form>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <form method="post" action="/api/trabajadores">
                    <input type="hidden" name="accion" value="restablecer" />
                    <input type="hidden" name="id" value={w.id} />
                    <button className="ghost" type="submit">Restablecer contraseña</button>
                  </form>
                  {!esYo && (
                    <form method="post" action="/api/trabajadores">
                      <input type="hidden" name="accion" value={user.activo ? "desactivar" : "reactivar"} />
                      <input type="hidden" name="id" value={w.id} />
                      <button className="ghost" type="submit">{user.activo ? "Desactivar acceso" : "Reactivar acceso"}</button>
                    </form>
                  )}
                </div>
                <p className="muted" style={{ margin: 0 }}>Restablecer genera una contraseña temporal nueva, que se muestra una sola vez.</p>
              </>
            )}
          </section>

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
