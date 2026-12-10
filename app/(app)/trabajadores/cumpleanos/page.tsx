import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { listWorkers } from "@/lib/workersDb";
import { nombreCompleto, puestoNombre } from "@/lib/workers";
import { claveMes, cumpleanosDelMes, leerMes, moverMes, nombreMes, proximosCumpleanos, semanasDelMes } from "@/lib/cumpleanos";
import TrabajadoresTabs from "@/components/TrabajadoresTabs";
import CabeceraModulo from "@/components/CabeceraModulo";
import ImagenCumpleanos from "@/components/ImagenCumpleanos";
import FotoMarco from "@/components/FotoMarco";
import { Icono } from "@/components/Iconos";

export const dynamic = "force-dynamic";

const MENSAJES: Record<string, { texto: string; ok: boolean }> = {
  fecha_ok: { texto: "Fecha de nacimiento guardada.", ok: true },
  fecha_mal: { texto: "La fecha no es válida.", ok: false },
  sin_permiso: { texto: "Solo los administradores pueden hacer eso.", ok: false },
  sin_bd: { texto: "La base de datos aún no está conectada.", ok: false },
  error: { texto: "No se pudo guardar. Inténtalo de nuevo.", ok: false },
};
const DIAS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const bonito = (n: string) => (n === n.toUpperCase() ? n.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase()) : n);

// Cumpleaños del mes en calendario (con nombres) y lista, imagen para compartir y quién no tiene fecha de nacimiento.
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
  const workers = hayBd ? await listWorkers() : [];
  const activos = workers.filter((w) => w.activo);
  const personas = activos.map((w) => ({ id: w.id, nombre: bonito(nombreCompleto(w)), fechaNacimiento: w.fechaNacimiento }));
  const porId = new Map(workers.map((w) => [w.id, w]));
  const cumple = cumpleanosDelMes(personas, anio, mes);
  const proximos = proximosCumpleanos(personas, hoy, 30);
  const sinFecha = activos.filter((w) => !w.fechaNacimiento);
  const esEsteMes = anio === hoy.getFullYear() && mes === hoy.getMonth() + 1;
  const diaHoy = esEsteMes ? hoy.getDate() : null;
  const mesTexto = `${nombreMes(mes)} ${anio}`;
  const cumpleDia = new Map<number, typeof cumple>();
  for (const c of cumple) cumpleDia.set(c.dia, [...(cumpleDia.get(c.dia) ?? []), c]);
  const tieneFoto = (id: number) => porId.get(id)?.tieneFoto ?? false;
  const foto = (id: number) => (tieneFoto(id) ? `/api/trabajadores/${id}/foto` : null);

  return (
    <>
      <TrabajadoresTabs active="cumpleanos" />
      <main className="mod-pagina">
        <CabeceraModulo titulo="Cumpleaños" icono="grupo" subtitulo="Para no olvidar ningún cumpleaños del equipo y felicitarlos a tiempo."
          kpis={[
            { etiqueta: `Cumpleaños en ${nombreMes(mes)}`, valor: cumple.length, tono: "violeta" },
            { etiqueta: "Próximos 30 días", valor: proximos.length, nota: proximos[0] ? `${proximos[0].faltan === 0 ? "Hoy" : `En ${proximos[0].faltan} d`}: ${proximos[0].nombre.split(" ")[0]}` : undefined, tono: "cian" },
            { etiqueta: "Sin fecha de nacimiento", valor: sinFecha.length, nota: "Complétala en su ficha", tono: "rojo" },
          ]}
          acciones={
            <ImagenCumpleanos mesTexto={mesTexto} archivo={`cumpleanos-${claveMes(anio, mes)}`}
              cumpleanos={cumple.map((c) => ({ id: c.id, nombre: c.nombre, dia: c.dia, detalle: porId.get(c.id) ? puestoNombre(porId.get(c.id)!.puesto) : "", tieneFoto: tieneFoto(c.id) }))}
              mes={nombreMes(mes)} />
          } />
        {msg && <p className={msg.ok ? "ok" : "err"} role="status">{msg.texto}</p>}

        {sinFecha.length > 0 && (
          <section className="cum-faltan" aria-label="Sin fecha de nacimiento">
            <div className="cum-faltan-cab">
              <span className="cum-faltan-icono">!</span>
              <div>
                <h3>{sinFecha.length} {sinFecha.length === 1 ? "persona no tiene" : "personas no tienen"} fecha de nacimiento</h3>
                <p>No salen en el calendario ni en la imagen. Pon la fecha aquí mismo y pulsa Guardar.</p>
              </div>
            </div>
            <div className="cum-faltan-grid">
              {sinFecha.map((w) => {
                const nombre = bonito(nombreCompleto(w));
                return (
                  <form key={w.id} method="post" action="/api/trabajadores" className="cum-faltan-card">
                    <input type="hidden" name="accion" value="fecha_nacimiento" />
                    <input type="hidden" name="id" value={w.id} />
                    <FotoMarco src={foto(w.id)} tipo="persona" clase="fm-avatar" />
                    <div className="cum-faltan-datos">
                      <Link href={`/trabajadores/${w.id}`}><strong>{nombre}</strong></Link>
                      <small>{[puestoNombre(w.puesto), w.area].filter(Boolean).join(" · ")}</small>
                    </div>
                    <div className="cum-faltan-acc">
                      <input type="date" name="fecha_nacimiento" required aria-label={`Fecha de nacimiento de ${nombre}`} max={hoy.toISOString().slice(0, 10)} />
                      <button type="submit" className="btn-nuevo">Guardar</button>
                    </div>
                  </form>
                );
              })}
            </div>
          </section>
        )}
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
                        <div className="cum-nombres">
                          {(cumpleDia.get(d) ?? []).map((c) => (
                            <Link key={c.id} href={`/trabajadores/${c.id}`} className="cum-chip" title={`${c.nombre}${c.edad ? ` · cumple ${c.edad}` : ""}`}>
                              🎂 {c.nombre.split(" ").slice(0, 2).join(" ")}
                            </Link>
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

      </main>
    </>
  );
}
