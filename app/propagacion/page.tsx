import Link from "next/link";
import { redirect } from "next/navigation";
import Nav from "@/components/Nav";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { appNombre, HUB_APPS } from "@/lib/hubApps";
import { switchName, switchOn, webhookConfig } from "@/lib/propagation";
import { listQueue, listRules } from "@/lib/propagationDb";

export const dynamic = "force-dynamic";

const ESTADO: Record<string, { texto: string; clase: string }> = {
  pendiente: { texto: "Pendiente", clase: "veh-aviso" },
  ok: { texto: "Enviado", clase: "veh-ok" },
  fallo: { texto: "Falló", clase: "veh-mal" },
  conflicto: { texto: "Conflicto", clase: "veh-mal" },
  apagado: { texto: "No enviado (interruptor apagado)", clase: "veh-gris" },
};

function mensaje(m: string | undefined): { texto: string; ok: boolean } | null {
  if (!m) return null;
  const p = /^procesado_(\d+)_(\d+)_(\d+)$/.exec(m);
  if (p) return { texto: `Procesado: ${p[1]} enviados, ${p[2]} fallos, ${p[3]} conflictos.`, ok: Number(p[2]) === 0 };
  const f: Record<string, { texto: string; ok: boolean }> = {
    creada: { texto: "Regla creada. El cambio queda en la actividad.", ok: true },
    ok: { texto: "Hecho. El cambio queda en la actividad.", ok: true },
    datos: { texto: "Datos no válidos (entidad en minúsculas, apps distintas).", ok: false },
    existe: { texto: "Esa regla ya existe.", ok: false },
    sin_permiso: { texto: "Solo los administradores pueden hacer eso.", ok: false },
    sin_bd: { texto: "La base de datos aún no está conectada.", ok: false },
    error: { texto: "No se pudo completar la acción.", ok: false },
  };
  return f[m] ?? null;
}

const hora = (iso: string) => new Date(iso).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });

export default async function Propagacion({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  if (session.role !== "admin") redirect("/");
  const { m } = await searchParams;
  const msg = mensaje(m);
  const hayBd = dbEnabled();
  const [reglas, cola] = hayBd ? await Promise.all([listRules(), listQueue(50)]) : [[], []];

  return (
    <>
      <Nav email={session.email} role={session.role} />
      <main style={{ padding: 16, display: "grid", gap: 16, maxWidth: 1000 }}>
        <div>
          <h1>Propagación entre apps</h1>
          <p className="muted" style={{ margin: 0 }}>
            Cuando una app avisa de un cambio, el hub puede reenviarlo a otra según estas reglas. Nada se envía a una app mientras su
            interruptor esté apagado. Cada intento queda registrado.
          </p>
        </div>
        {msg && <p className={msg.ok ? "ok" : "err"} role="status">{msg.texto}</p>}

        <section className="card" style={{ display: "grid", gap: 8 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Interruptores por app</h2>
          <p className="muted" style={{ margin: 0 }}>
            Se activan en Vercel con <code>HUB_PROPAGAR_&lt;APP&gt;=1</code>, y hace falta además la dirección y la clave del webhook de esa app
            (<code>HUB_WEBHOOK_URL_&lt;APP&gt;</code> y <code>HUB_WEBHOOK_KEY_&lt;APP&gt;</code>). Por defecto están apagados.
          </p>
          <div style={{ display: "grid", gap: 4 }}>
            {HUB_APPS.map((a) => {
              const on = switchOn(a.id);
              const cfg = webhookConfig(a.id) !== null;
              return (
                <div key={a.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", borderTop: "1px solid var(--line)", padding: "6px 0" }}>
                  <span>{a.nombre} <span className="muted">({switchName(a.id)})</span></span>
                  <span style={{ display: "flex", gap: 6 }}>
                    <span className={`veh-badge ${on ? "veh-ok" : "veh-gris"}`}>{on ? "Activado" : "Apagado"}</span>
                    <span className={`veh-badge ${cfg ? "veh-ok" : "veh-gris"}`}>{cfg ? "Webhook configurado" : "Sin webhook"}</span>
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {hayBd && (
          <>
            <section className="card" style={{ display: "grid", gap: 10 }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>Reglas ({reglas.length})</h2>
              {reglas.length === 0 ? <p className="muted" style={{ margin: 0 }}>Todavía no hay reglas: no se reenvía nada.</p> : (
                <div style={{ display: "grid", gap: 4 }}>
                  {reglas.map((r) => (
                    <div key={r.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between", borderTop: "1px solid var(--line)", padding: "6px 0" }}>
                      <span><strong>{r.entidad}</strong>: {appNombre(r.origen)} → {appNombre(r.destino)} {!r.activa && <span className="veh-badge veh-gris">Desactivada</span>}</span>
                      <span style={{ display: "flex", gap: 6 }}>
                        <form method="post" action="/api/propagacion">
                          <input type="hidden" name="id" value={r.id} />
                          <button className="ghost" type="submit" name="accion" value={r.activa ? "desactivar" : "activar"}>{r.activa ? "Desactivar" : "Activar"}</button>
                        </form>
                        <form method="post" action="/api/propagacion">
                          <input type="hidden" name="id" value={r.id} />
                          <button className="ghost" type="submit" name="accion" value="borrar">Borrar</button>
                        </form>
                      </span>
                    </div>
                  ))}
                </div>
              )}
              <form method="post" action="/api/propagacion" className="veh-form">
                <input type="hidden" name="accion" value="crear" />
                <label>Qué cambió (entidad)
                  <input name="entidad" required maxLength={40} placeholder="chofer, vehiculo…" />
                </label>
                <label>Cuando lo cambia
                  <select name="origen">{HUB_APPS.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select>
                </label>
                <label>Avisar a
                  <select name="destino" defaultValue="farmacia">{HUB_APPS.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}</select>
                </label>
                <div style={{ display: "flex", alignItems: "end" }}><button type="submit">Añadir regla</button></div>
              </form>
            </section>

            <section className="card" style={{ overflowX: "auto" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <h2 style={{ margin: 0, fontSize: 16 }}>Entregas recientes</h2>
                <form method="post" action="/api/propagacion">
                  <button className="ghost" type="submit" name="accion" value="procesar">Enviar pendientes ahora</button>
                </form>
              </div>
              {cola.length === 0 ? <p className="muted">Todavía no se ha intentado ninguna entrega.</p> : (
                <div style={{ display: "grid", gap: 4, marginTop: 8 }}>
                  {cola.map((c) => (
                    <div key={c.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", borderTop: "1px solid var(--line)", padding: "6px 0" }}>
                      <span className="muted" style={{ minWidth: 90 }}>{hora(c.creado)}</span>
                      <span className={`veh-badge ${ESTADO[c.estado].clase}`}>{ESTADO[c.estado].texto}</span>
                      <span><Link href={`/actividad/${c.eventoPk}`}>{c.entidad} {c.entidadId}</Link> de {appNombre(c.origen)} → {appNombre(c.destino)}{c.usuario ? ` (por ${c.usuario})` : ""}</span>
                      {c.ultimoError && <span className="muted">· {c.ultimoError}</span>}
                      {(c.estado === "fallo" || c.estado === "conflicto" || c.estado === "apagado") && (
                        <form method="post" action="/api/propagacion">
                          <input type="hidden" name="id" value={c.id} />
                          <button className="ghost" type="submit" name="accion" value="reintentar">Reintentar</button>
                        </form>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </>
  );
}
