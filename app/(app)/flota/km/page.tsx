import Link from "next/link";
import { redirect } from "next/navigation";
import FlotaTabs from "@/components/FlotaTabs";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { diasRango, esDia, hoyRoma, sumarDias } from "@/lib/km";
import { kmDeTodos } from "@/lib/kmDb";
import { onetrackConfigurado } from "@/lib/kmOnetrack";
import { listVehicles } from "@/lib/vehiclesDb";
import { canon } from "@/lib/verification";

export const dynamic = "force-dynamic";

const MENSAJES: Record<string, { texto: string; ok: boolean }> = {
  sync_ok: { texto: "Km sincronizados con OneTrack.", ok: true },
  sync_prueba: { texto: "Km de PRUEBA generados (GPS en modo prueba). No son datos reales.", ok: true },
  sync_parcial: { texto: "Se sincronizaron algunos días; otros fallaron. Vuelve a intentarlo.", ok: false },
  sync_error: { texto: "No se pudo sincronizar. Revisa la conexión con OneTrack.", ok: false },
  sin_config: { texto: "OneTrack no está configurado (GPS_PROVIDERS, ONETRACK_API_URL y ONETRACK_API_KEY) y no estás en modo prueba.", ok: false },
  sin_permiso: { texto: "Solo administración puede sincronizar.", ok: false },
  sin_bd: { texto: "La base de datos aún no está conectada.", ok: false },
};
const num = (n: number) => n.toLocaleString("it-IT", { maximumFractionDigits: 1 });

export default async function KmPagina({ searchParams }: { searchParams: Promise<{ m?: string; desde?: string; hasta?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  const q = await searchParams;
  const hoy = hoyRoma();
  const hasta = q.hasta && esDia(q.hasta) ? q.hasta : hoy;
  let desde = q.desde && esDia(q.desde) ? q.desde : sumarDias(hasta, -29);
  if (desde > hasta || diasRango(desde, hasta).length > 366) desde = sumarDias(hasta, -29);
  const msg = q.m ? MENSAJES[q.m] : undefined;
  const hayBd = dbEnabled();
  const [filas, vehiculos] = hayBd ? await Promise.all([kmDeTodos(desde, hasta), listVehicles()]) : [[], []];
  const fichas = new Map(vehiculos.map((v) => [canon(v.targa), v]));
  const por = new Map<string, { km: number; dias: Set<string>; prueba: boolean }>();
  for (const f of filas) {
    const x = por.get(f.targa) ?? { km: 0, dias: new Set<string>(), prueba: false };
    x.km += f.km; x.dias.add(f.dia); x.prueba ||= f.prueba;
    por.set(f.targa, x);
  }
  const lista = [...por].sort((a, b) => b[1].km - a[1].km);
  const cfg = onetrackConfigurado();
  const qs = `desde=${desde}&hasta=${hasta}`;

  return (
    <>
      <FlotaTabs active="km" />
      <main style={{ padding: 16, display: "grid", gap: 16, maxWidth: 1100 }}>
        <div>
          <h1>Kilómetros recorridos</h1>
          <p className="muted" style={{ margin: 0 }}>
            Km por vehículo y día (hora de Roma), tomados de OneTrack y guardados en el hub. {cfg ? "OneTrack está conectado." : "OneTrack no está conectado: solo se ven datos ya guardados o de prueba."}
          </p>
        </div>
        {msg && <p className={msg.ok ? "ok" : "err"} role="status">{msg.texto}</p>}
        {!hayBd && <p className="muted">Base de datos no conectada.</p>}
        <form method="get" className="veh-herramientas">
          <label>Desde <input type="date" name="desde" defaultValue={desde} /></label>
          <label>Hasta <input type="date" name="hasta" defaultValue={hasta} /></label>
          <button type="submit">Ver</button>
          <a className="btn" href={`/api/km/exportar?${qs}`}>Exportar a Excel</a>
        </form>
        {session.role === "admin" && hayBd && (
          <form method="post" action="/api/km/sincronizar">
            <button type="submit">Sincronizar ahora (últimos 31 días)</button>
            <span className="muted"> · además se sincroniza solo cada día a las 03:00 UTC.</span>
          </form>
        )}
        {lista.length === 0 ? (
          <p className="muted">Todavía no hay km guardados en este rango.</p>
        ) : (
          <div style={{ overflowX: "auto" }}>
            <table style={{ borderCollapse: "collapse", width: "100%" }}>
              <thead><tr><th style={{ textAlign: "left", padding: 8 }}>Placa</th><th style={{ textAlign: "right", padding: 8 }}>Km en el rango</th><th style={{ textAlign: "right", padding: 8 }}>Días con dato</th><th style={{ textAlign: "left", padding: 8 }}>Ficha</th></tr></thead>
              <tbody>
                {lista.map(([targa, x]) => {
                  const v = fichas.get(targa);
                  return (
                    <tr key={targa}>
                      <td style={{ padding: 8, borderTop: "1px solid var(--line)" }}><span className="veh-placa">{targa}</span>{x.prueba && <span className="veh-badge veh-aviso" style={{ marginLeft: 6 }}>Prueba</span>}</td>
                      <td style={{ padding: 8, borderTop: "1px solid var(--line)", textAlign: "right" }}>{num(x.km)}</td>
                      <td style={{ padding: 8, borderTop: "1px solid var(--line)", textAlign: "right" }}>{x.dias.size}</td>
                      <td style={{ padding: 8, borderTop: "1px solid var(--line)" }}>{v ? <Link href={`/flota/${v.id}`}>Abrir ficha</Link> : <span className="veh-badge veh-mal">Sin ficha</span>}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </main>
    </>
  );
}
