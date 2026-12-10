import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { listWorkers } from "@/lib/workersDb";
import { nombreCompleto } from "@/lib/workers";
import { coincideNombre } from "@/lib/appsheet";
import { leerApps } from "@/lib/lecturaApps";
import { feriadosItalia, fichaPorNombre, resumenSalute } from "@/lib/asistencia";
import { claveMes, leerMes, nombreMes } from "@/lib/cumpleanos";
import TrabajadoresTabs from "@/components/TrabajadoresTabs";
import CabeceraModulo from "@/components/CabeceraModulo";
import MesNav from "@/components/MesNav";
import FotoMarco from "@/components/FotoMarco";
import { DetalleExpress, DetalleSalute } from "@/components/PagoDetalle";

export const dynamic = "force-dynamic";

const bonito = (n: string) => (n === n.toUpperCase() ? n.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase()) : n);
const eur = (n: number | null | undefined) => (n == null ? "—" : new Intl.NumberFormat("es-ES", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n));
const num = (n: number, dec = 0) => new Intl.NumberFormat("es-ES", { maximumFractionDigits: dec }).format(n);

// Estipendio aproximado del mes hasta hoy, leído de Express (servicios, km, horas, pago) y Salute (giros, horas, tarifa).
export default async function Pagos({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  if (session.role !== "admin") redirect("/");
  const { mes: mesParam } = await searchParams;
  const { anio, mes } = leerMes(mesParam);
  const clave = claveMes(anio, mes);
  const feriados = feriadosItalia(anio);
  const mesTexto = `${nombreMes(mes)} ${anio}`;

  const [workers, apps] = await Promise.all([dbEnabled() ? listWorkers() : Promise.resolve([]), leerApps(clave, session.email)]);
  const fichas = workers.map((w) => ({ id: w.id, nombre: nombreCompleto(w), tieneFoto: w.tieneFoto }));
  const persona = (nombre: string) => {
    const f = fichaPorNombre(nombre, fichas, coincideNombre);
    return (
      <span className="lista-persona">
        <FotoMarco src={f?.tieneFoto ? `/api/trabajadores/${f.id}/foto` : null} tipo="persona" clase="fm-avatar" />
        <span><strong>{bonito(nombre)}</strong></span>
      </span>
    );
  };

  const express = [...(apps.express?.pagos ?? [])].sort((a, b) => b.total - a.total);
  const salute = (apps.salute?.choferes ?? []).map((c) => ({ c, r: resumenSalute(c, feriados) })).filter((x) => x.r.dias > 0 || (x.r.neto ?? 0) > 0)
    .sort((a, b) => (b.r.neto ?? 0) - (a.r.neto ?? 0) || b.r.giros - a.r.giros);
  const tE = express.reduce((s, p) => ({ servicios: s.servicios + p.servicios, km: s.km + p.km, horas: s.horas + p.horas, total: s.total + p.total, dias: s.dias + (p.asistencia?.trabajados ?? 0) }), { servicios: 0, km: 0, horas: 0, total: 0, dias: 0 });
  const tS = salute.reduce((s, { r }) => ({ dias: s.dias + r.dias, giros: s.giros + r.giros, intermedios: s.intermedios + r.intermedios, domingos: s.domingos + r.domingos, festivos: s.festivos + r.festivos, horas: s.horas + r.horas, bultos: s.bultos + r.bultos, neto: s.neto + (r.neto ?? 0), bruto: s.bruto + (r.bruto ?? 0) }), { dias: 0, giros: 0, intermedios: 0, domingos: 0, festivos: 0, horas: 0, bultos: 0, neto: 0, bruto: 0 });

  return (
    <>
      <TrabajadoresTabs active="pagos" />
      <main className="mod-pagina">
        <CabeceraModulo titulo="Pagos del mes" icono="documento" subtitulo="Estipendio aproximado hasta hoy de cada chofer, calculado por Express y por Salute. Solo información."
          kpis={[
            { etiqueta: "ONE DRIVER Express (aprox.)", valor: eur(tE.total), nota: `${num(tE.servicios)} servicios · ${num(tE.km)} km`, tono: "cian" },
            { etiqueta: "One Driver Salute (aprox., neto)", valor: eur(tS.neto), nota: `${num(tS.giros)} giros · ${num(tS.dias)} días`, tono: "violeta" },
            { etiqueta: "Total aproximado", valor: eur(tE.total + tS.neto), tono: "verde" },
          ]} />
        <MesNav ruta="/trabajadores/pagos" anio={anio} mes={mes} />

        <section className="card pago-sec t-tras">
          <div className="pago-cab"><h3>ONE DRIVER Express</h3><span className="muted">Mismo cálculo que «Pago a choferes» de Express · toca un chofer para ver su resumen</span></div>
          {apps.errorExpress ? <p className="err">No se pudo leer Express: {apps.errorExpress}.</p> : express.length === 0 ? <p className="muted">Sin servicios pagables en {nombreMes(mes)}.</p> : (
            <div className="lista-densa-caja">
              <table className="lista-densa pago-tabla">
                <thead><tr><th>Chofer</th><th>Entregas / servicios</th><th>Km</th>{tE.horas > 0 && <th>Horas</th>}<th>Días trabajados</th><th>Faltas sin justificar</th><th className="num">Estipendio aprox.</th></tr></thead>
                <tbody>
                  {express.map((p) => (
                    <tr key={p.driverId}>
                      <td><DetalleExpress mes={clave} mesTexto={mesTexto} driverId={p.driverId} nombre={bonito(p.nombre)}>{persona(p.nombre)}</DetalleExpress></td>
                      <td>{num(p.servicios)}</td>
                      <td>{num(p.km)}</td>
                      {tE.horas > 0 && <td>{num(p.horas, 1)}</td>}
                      <td>{p.asistencia?.trabajados ?? "—"}</td>
                      <td>{p.asistencia ? (p.asistencia.noTrabajados ? <span className="veh-badge veh-mal">{p.asistencia.noTrabajados}</span> : "0") : "—"}</td>
                      <td className="num"><strong>{eur(p.total)}</strong></td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr><td>Total · {express.length} choferes</td><td>{num(tE.servicios)}</td><td>{num(tE.km)}</td>{tE.horas > 0 && <td>{num(tE.horas, 1)}</td>}<td>{num(tE.dias)}</td><td /><td className="num"><strong>{eur(tE.total)}</strong></td></tr></tfoot>
              </table>
            </div>
          )}
        </section>

        <section className="card pago-sec t-farm">
          <div className="pago-cab"><h3>One Driver Salute</h3><span className="muted">Horas de ruta y de carga × tarifa de Salute{apps.salute?.tarifaNeto ? ` (${eur(apps.salute.tarifaNeto)}/h neto)` : ""} · toca un chofer para ver su detalle</span></div>
          {apps.errorSalute ? <p className="err">No se pudo leer Salute: {apps.errorSalute}.</p> : salute.length === 0 ? <p className="muted">Sin giros en {nombreMes(mes)}.</p> : (
            <div className="lista-densa-caja">
              <table className="lista-densa pago-tabla">
                <thead><tr><th>Chofer</th><th>Días de giro</th><th>Giros</th><th>Intermedios</th><th>Domingos</th><th>Feriados</th><th>Horas</th><th>Bultos</th><th className="num">Estipendio aprox.</th></tr></thead>
                <tbody>
                  {salute.map(({ c, r }) => (
                    <tr key={c.chofer_id}>
                      <td><DetalleSalute mesTexto={mesTexto} chofer={c} tarifaNeto={apps.salute?.tarifaNeto ?? null} nombre={bonito(c.chofer)}>{persona(c.chofer)}</DetalleSalute></td>
                      <td>{r.dias}</td>
                      <td>{r.giros}</td>
                      <td>{r.intermedios}</td>
                      <td>{r.domingos}</td>
                      <td>{r.festivos}</td>
                      <td>{num(r.horas, 1)}</td>
                      <td>{num(r.bultos)}</td>
                      <td className="num"><strong>{eur(r.neto)}</strong>{r.bruto != null && <small className="pago-bruto">bruto {eur(r.bruto)}</small>}</td>
                    </tr>
                  ))}
                </tbody>
                <tfoot><tr><td>Total · {salute.length} choferes</td><td>{tS.dias}</td><td>{tS.giros}</td><td>{tS.intermedios}</td><td>{tS.domingos}</td><td>{tS.festivos}</td><td>{num(tS.horas, 1)}</td><td>{num(tS.bultos)}</td><td className="num"><strong>{eur(tS.neto)}</strong><small className="pago-bruto">bruto {eur(tS.bruto)}</small></td></tr></tfoot>
              </table>
            </div>
          )}
        </section>
        <p className="muted mod-pie">Importes aproximados del mes hasta hoy, leídos en este momento de cada app. No incluyen multas, adelantos ni descuentos. Para cambiar algo, hazlo en Express o en Salute.</p>
      </main>
    </>
  );
}
