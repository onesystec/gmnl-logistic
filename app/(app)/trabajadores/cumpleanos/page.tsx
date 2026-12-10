import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { listWorkers } from "@/lib/workersDb";
import { nombreCompleto, puestoNombre } from "@/lib/workers";
import { listReconocimientosMes } from "@/lib/reconocimientosDb";
import { claveMes, cumpleanosDelMes, leerMes, moverMes, nombreMes, proximosCumpleanos, semanasDelMes } from "@/lib/cumpleanos";
import TrabajadoresTabs from "@/components/TrabajadoresTabs";
import CabeceraModulo from "@/components/CabeceraModulo";
import ImagenCumpleanos from "@/components/ImagenCumpleanos";
import FotoMarco from "@/components/FotoMarco";
import Modal from "@/components/Modal";
import { Icono } from "@/components/Iconos";

export const dynamic = "force-dynamic";

const MENSAJES: Record<string, { texto: string; ok: boolean }> = {
  rec_ok: { texto: "Reconocimiento guardado.", ok: true },
  rec_borrado: { texto: "Reconocimiento borrado.", ok: true },
  datos: { texto: "Faltan datos: elige la persona, la fecha y el motivo.", ok: false },
  sin_permiso: { texto: "Solo los administradores pueden hacer eso.", ok: false },
  sin_bd: { texto: "La base de datos aún no está conectada.", ok: false },
  error: { texto: "No se pudo guardar. Inténtalo de nuevo.", ok: false },
};
const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const MOTIVOS = ["Empleado del mes", "Aniversario en la empresa", "Excelente servicio", "Cero incidencias", "Puntualidad", "Trabajo en equipo"];
const bonito = (n: string) => (n === n.toUpperCase() ? n.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase()) : n);

// Cumpleaños del mes en calendario y lista, imagen para compartir y reconocimientos del personal.
export default async function Cumpleanos({ searchParams }: { searchParams: Promise<{ mes?: string; m?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  if (session.role !== "admin") redirect("/");
  const { mes: mesParam, m } = await searchParams;
  const msg = m ? MENSAJES[m] : undefined;
  const hoy = new Date();
  const { anio, mes } = leerMes(mesParam, hoy);
  const ant = moverMes(anio, mes, -1), sig = moverMes(anio, mes, 1);
  const hayBd = dbEnabled();
  const [workers, recs] = hayBd ? await Promise.all([listWorkers(), listReconocimientosMes(anio, mes)]) : [[], []];
  const activos = workers.filter((w) => w.activo);
  const personas = activos.map((w) => ({ id: w.id, nombre: bonito(nombreCompleto(w)), fechaNacimiento: w.fechaNacimiento }));
  const porId = new Map(workers.map((w) => [w.id, w]));
  const cumple = cumpleanosDelMes(personas, anio, mes);
  const proximos = proximosCumpleanos(personas, hoy, 30);
  const sinFecha = activos.filter((w) => !w.fechaNacimiento);
  const esEsteMes = anio === hoy.getFullYear() && mes === hoy.getMonth() + 1;
  const diaHoy = esEsteMes ? hoy.getDate() : null;
  const mesTexto = `${nombreMes(mes)} ${anio}`;
  const recsDia = new Map<number, typeof recs>();
  for (const r of recs) { const d = Number(r.fecha.slice(8, 10)); recsDia.set(d, [...(recsDia.get(d) ?? []), r]); }
  const cumpleDia = new Map<number, typeof cumple>();
  for (const c of cumple) cumpleDia.set(c.dia, [...(cumpleDia.get(c.dia) ?? []), c]);
  const tieneFoto = (id: number) => porId.get(id)?.tieneFoto ?? false;
  const foto = (id: number) => (tieneFoto(id) ? `/api/trabajadores/${id}/foto` : null);
  const fechaCorta = (dia: number) => `${dia} de ${nombreMes(mes)}`;

  return (
    <>
      <TrabajadoresTabs active="cumpleanos" />
      <main className="mod-pagina">
        <CabeceraModulo titulo="Cumpleaños y reconocimientos" icono="grupo" subtitulo="Para no olvidar ningún cumpleaños y reconocer el buen trabajo del equipo."
          kpis={[
            { etiqueta: `Cumpleaños en ${nombreMes(mes)}`, valor: cumple.length, tono: "violeta" },
            { etiqueta: "Próximos 30 días", valor: proximos.length, nota: proximos[0] ? `${proximos[0].faltan === 0 ? "Hoy" : `En ${proximos[0].faltan} d`}: ${proximos[0].nombre.split(" ")[0]}` : undefined, tono: "cian" },
            { etiqueta: `Reconocimientos en ${nombreMes(mes)}`, valor: recs.length, tono: "ambar" },
            { etiqueta: "Sin fecha de nacimiento", valor: sinFecha.length, nota: "Complétala en su ficha", tono: "rojo" },
          ]}
          acciones={
            <ImagenCumpleanos mesTexto={mesTexto} archivo={`cumpleanos-${claveMes(anio, mes)}`}
              cumpleanos={cumple.map((c) => ({ id: c.id, nombre: c.nombre, detalle: fechaCorta(c.dia), tieneFoto: tieneFoto(c.id) }))}
              reconocimientos={recs.map((r) => ({ id: r.trabajadorId, nombre: bonito(nombreCompleto(porId.get(r.trabajadorId) ?? { nombre: "—", apellidos: null })), titulo: r.titulo, detalle: fechaCorta(Number(r.fecha.slice(8, 10))), tieneFoto: tieneFoto(r.trabajadorId) }))} />
          } />
        {msg && <p className={msg.ok ? "ok" : "err"} role="status">{msg.texto}</p>}

        <div className="cum-mesbar">
          <Link className="btn ghost lv-btn" href={`/trabajadores/cumpleanos?mes=${claveMes(ant.anio, ant.mes)}`}>‹ {nombreMes(ant.mes)}</Link>
          <h2>{nombreMes(mes)} <span>{anio}</span></h2>
          <Link className="btn ghost lv-btn" href={`/trabajadores/cumpleanos?mes=${claveMes(sig.anio, sig.mes)}`}>{nombreMes(sig.mes)} ›</Link>
          {!esEsteMes && <Link className="btn ghost lv-btn" href="/trabajadores/cumpleanos">Este mes</Link>}
        </div>

        <div className="cum-grid">
          <section className="card cum-cal" aria-label={`Calendario de ${mesTexto}`}>
            <div className="cum-sem cum-cab">{DIAS.map((d) => <span key={d}>{d}</span>)}</div>
            {semanasDelMes(anio, mes).map((sem, i) => (
              <div key={i} className="cum-sem">
                {sem.map((d, k) => (
                  <div key={k} className={`cum-dia${d === null ? " vacio" : ""}${d === diaHoy ? " hoy" : ""}${d && cumpleDia.has(d) ? " con-cumple" : ""}`}>
                    {d !== null && (
                      <>
                        <span className="cum-num">{d}</span>
                        <div className="cum-caras">
                          {(cumpleDia.get(d) ?? []).map((c) => (
                            <Link key={c.id} href={`/trabajadores/${c.id}`} title={`🎂 ${c.nombre}${c.edad ? ` · cumple ${c.edad}` : ""}`}>
                              <FotoMarco src={foto(c.id)} tipo="persona" clase="cum-cara" />
                            </Link>
                          ))}
                          {(recsDia.get(d) ?? []).map((r) => (
                            <span key={`r${r.id}`} className="cum-estrella" title={`★ ${r.titulo}`}>★</span>
                          ))}
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            ))}
          </section>

          <section className="card cum-lista">
            <h3><Icono name="grupo" size={16} /> Cumplen años en {nombreMes(mes)}</h3>
            {cumple.length === 0 ? (
              <p className="muted">Nadie cumple años este mes{sinFecha.length ? " (o falta su fecha de nacimiento)" : ""}.</p>
            ) : (
              <ol className="cum-personas">
                {cumple.map((c) => {
                  const w = porId.get(c.id);
                  const pasado = esEsteMes && diaHoy !== null && c.dia < diaHoy;
                  return (
                    <li key={c.id} className={`${c.dia === diaHoy ? "hoy" : ""}${pasado ? " pasado" : ""}`}>
                      <span className="cum-fecha"><strong>{c.dia}</strong><small>{nombreMes(mes).slice(0, 3)}</small></span>
                      <FotoMarco src={foto(c.id)} tipo="persona" clase="fm-avatar" titulo={c.nombre} />
                      <Link href={`/trabajadores/${c.id}`} className="cum-nombre">
                        <strong>{c.nombre}</strong>
                        <small>{[w ? puestoNombre(w.puesto) : null, w?.area].filter(Boolean).join(" · ")}</small>
                      </Link>
                      <span className="cum-edad">{c.dia === diaHoy ? "¡Hoy! 🎉" : c.edad ? `Cumple ${c.edad}` : ""}</span>
                      {w?.telefono && (
                        <a className="lv-icono" title="Felicitar por WhatsApp" aria-label={`Felicitar a ${c.nombre} por WhatsApp`} target="_blank" rel="noopener"
                          href={`https://wa.me/${w.telefono.replace(/\D/g, "").length <= 10 ? `39${w.telefono.replace(/\D/g, "")}` : w.telefono.replace(/\D/g, "")}?text=${encodeURIComponent(`¡Feliz cumpleaños, ${c.nombre.split(" ")[0]}! 🎂 Te desea todo el equipo de Gamonal Trasporti.`)}`}>
                          <Icono name="mensaje" size={16} />
                        </a>
                      )}
                    </li>
                  );
                })}
              </ol>
            )}
            {proximos.length > 0 && esEsteMes && (
              <>
                <h4 className="cum-sub">Próximos 30 días</h4>
                <ul className="cum-proximos">
                  {proximos.slice(0, 6).map((p) => <li key={p.id}><span>{p.nombre}</span><small>{p.faltan === 0 ? "hoy" : p.faltan === 1 ? "mañana" : `en ${p.faltan} días · ${p.dia} ${nombreMes(p.mes).slice(0, 3)}`}</small></li>)}
                </ul>
              </>
            )}
          </section>
        </div>

        <section className="card cum-recs">
          <div className="cum-recs-cab">
            <h3>★ Reconocimientos de {nombreMes(mes)}</h3>
            <Modal titulo="Nuevo reconocimiento" subtitulo="Saldrá en el calendario y en la imagen del mes." ancho={560} claseDisparador="btn ghost lv-btn"
              disparador={<><Icono name="mas" size={15} /> Añadir reconocimiento</>}>
              <form method="post" action="/api/reconocimientos" className="form-bloques">
                <input type="hidden" name="accion" value="crear" />
                <fieldset className="form-bloque">
                  <div className="form-rejilla">
                    <label className="ancho">Persona *
                      <select name="trabajador_id" required defaultValue="">
                        <option value="" disabled>Elige a la persona</option>
                        {activos.map((w) => <option key={w.id} value={w.id}>{bonito(nombreCompleto(w))}</option>)}
                      </select>
                    </label>
                    <label>Fecha *<input type="date" name="fecha" required defaultValue={`${claveMes(anio, mes)}-${String(esEsteMes ? hoy.getDate() : 1).padStart(2, "0")}`} /></label>
                    <label>Motivo *<input name="titulo" required maxLength={80} list="motivos-rec" placeholder="Empleado del mes" /></label>
                    <label className="ancho">Detalle<textarea name="detalle" rows={2} maxLength={400} placeholder="Opcional: por qué se le reconoce" /></label>
                  </div>
                  <datalist id="motivos-rec">{MOTIVOS.map((x) => <option key={x} value={x} />)}</datalist>
                </fieldset>
                <div className="form-pie"><button type="submit">Guardar reconocimiento</button></div>
              </form>
            </Modal>
          </div>
          {recs.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>Todavía no hay reconocimientos este mes. Cuando los añadas, saldrán aquí, en el calendario y en la imagen para compartir.</p>
          ) : (
            <ul className="cum-rec-lista">
              {recs.map((r) => {
                const w = porId.get(r.trabajadorId);
                const nombre = w ? bonito(nombreCompleto(w)) : "Persona borrada";
                return (
                  <li key={r.id}>
                    <FotoMarco src={foto(r.trabajadorId)} tipo="persona" clase="fm-avatar" titulo={nombre} />
                    <div><strong>{nombre}</strong><small>{r.titulo} · {Number(r.fecha.slice(8, 10))} de {nombreMes(mes)}{r.detalle ? ` — ${r.detalle}` : ""}</small></div>
                    <form method="post" action="/api/reconocimientos">
                      <input type="hidden" name="accion" value="borrar" />
                      <input type="hidden" name="id" value={r.id} />
                      <input type="hidden" name="mes" value={claveMes(anio, mes)} />
                      <button type="submit" className="lv-icono" title="Borrar reconocimiento" aria-label={`Borrar el reconocimiento de ${nombre}`}><Icono name="papelera" size={16} /></button>
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        {sinFecha.length > 0 && (
          <section className="card sin-ficha">
            <div>
              <strong>Falta la fecha de nacimiento ({sinFecha.length})</strong>
              <p className="muted" style={{ margin: "2px 0 0", fontSize: 12 }}>Sin ella no salen en el calendario. Toca un nombre para completarla.</p>
            </div>
            <div className="sin-ficha-lista">
              {sinFecha.map((w) => <Link key={w.id} className="btn ghost sin-ficha-btn" href={`/trabajadores/${w.id}#editar-perfil`}><Icono name="editar" size={13} /> {bonito(nombreCompleto(w))}</Link>)}
            </div>
          </section>
        )}
      </main>
    </>
  );
}
