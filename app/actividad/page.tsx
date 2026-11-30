import Link from "next/link";
import { redirect } from "next/navigation";
import Nav from "@/components/Nav";
import { filterOptions, listEvents, markSeen, PAGE_SIZE, type Filters } from "@/lib/activityDb";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { EVENT_APPS, resumenEvento } from "@/lib/events";

// "gmnl" = cambios hechos dentro del propio hub (por ejemplo, asignaciones de vehículos a apps).
const FILTRO_APPS = [...EVENT_APPS, "gmnl"] as const;

export const dynamic = "force-dynamic";

type SP = { app?: string; usuario?: string; entidad?: string; desde?: string; hasta?: string; p?: string };

const DIA = /^\d{4}-\d{2}-\d{2}$/;
const ACCION_CLASE = { crear: "veh-ok", editar: "veh-aviso", borrar: "veh-mal" } as const;
const ACCION_TEXTO = { crear: "Creó", editar: "Editó", borrar: "Borró" } as const;

const hora = (iso: string) => new Date(iso).toLocaleString("it-IT", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Rome" });

export default async function Actividad({ searchParams }: { searchParams: Promise<SP> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  if (session.role === "lectura") redirect("/panel");
  const sp = await searchParams;
  const hayBd = dbEnabled();

  const f: Filters = {
    app: (FILTRO_APPS as readonly string[]).includes(sp.app ?? "") ? (sp.app as string) : null,
    usuario: sp.usuario?.trim().slice(0, 120) || null,
    entidad: sp.entidad?.trim().toLowerCase().slice(0, 40) || null,
    desde: sp.desde && DIA.test(sp.desde) ? `${sp.desde}T00:00:00Z` : null,
    // "hasta" incluye el día entero: se compara con el comienzo del día siguiente.
    hasta: sp.hasta && DIA.test(sp.hasta) ? new Date(new Date(`${sp.hasta}T00:00:00Z`).getTime() + 86_400_000).toISOString() : null,
  };
  const sinFiltros = !f.app && !f.usuario && !f.entidad && !f.desde && !f.hasta;
  const page = Math.max(1, Number(sp.p) || 1);

  let rows: Awaited<ReturnType<typeof listEvents>>["rows"] = [];
  let total = 0;
  let opciones = { usuarios: [] as string[], entidades: [] as string[] };
  let error = false;
  if (hayBd) {
    try {
      [{ rows, total }, opciones] = await Promise.all([listEvents(f, page), filterOptions()]);
      if (sinFiltros && page === 1) await markSeen(session.email); // al mirar la lista sin filtros, los avisos pasan a "vistos"
    } catch {
      error = true;
    }
  }
  const paginas = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const qs = (p: number) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ app: sp.app, usuario: sp.usuario, entidad: sp.entidad, desde: sp.desde, hasta: sp.hasta })) if (v) q.set(k, v);
    q.set("p", String(p));
    return `/actividad?${q}`;
  };

  return (
    <>
      <Nav email={session.email} role={session.role} />
      <main style={{ padding: 16, display: "grid", gap: 16, maxWidth: 1100 }}>
        <div>
          <h1>Actividad</h1>
          <p className="muted" style={{ margin: 0 }}>Quién hizo qué cambio en las apps de GMNL, con todos los detalles.</p>
        </div>
        {!hayBd && <p className="muted">Base de datos no conectada.</p>}
        {error && <p className="err" role="alert">No se pudo leer la actividad. Inténtalo de nuevo.</p>}

        <form method="get" action="/actividad" className="card veh-form">
          <label>App
            <select name="app" defaultValue={f.app ?? ""}>
              <option value="">Todas</option>
              {FILTRO_APPS.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </label>
          <label>Usuario
            <input name="usuario" list="usuarios-lista" defaultValue={f.usuario ?? ""} maxLength={120} />
            <datalist id="usuarios-lista">{opciones.usuarios.map((u) => <option key={u} value={u} />)}</datalist>
          </label>
          <label>Qué cambió (entidad)
            <input name="entidad" list="entidades-lista" defaultValue={f.entidad ?? ""} maxLength={40} placeholder="chofer, vehiculo…" />
            <datalist id="entidades-lista">{opciones.entidades.map((u) => <option key={u} value={u} />)}</datalist>
          </label>
          <label>Desde
            <input name="desde" type="date" defaultValue={sp.desde && DIA.test(sp.desde) ? sp.desde : ""} />
          </label>
          <label>Hasta
            <input name="hasta" type="date" defaultValue={sp.hasta && DIA.test(sp.hasta) ? sp.hasta : ""} />
          </label>
          <div style={{ display: "flex", gap: 8, alignItems: "end" }}>
            <button type="submit">Filtrar</button>
            {!sinFiltros && <Link href="/actividad" className="btn" style={{ background: "transparent", color: "var(--ink)", borderColor: "var(--line)" }}>Quitar filtros</Link>}
          </div>
        </form>

        {hayBd && !error && (
          <section className="card" style={{ overflowX: "auto" }}>
            <h2 style={{ marginTop: 0, fontSize: 16 }}>{total} {total === 1 ? "aviso" : "avisos"}</h2>
            {rows.length === 0 ? (
              <p className="muted" style={{ margin: 0 }}>
                {sinFiltros ? "Todavía no ha llegado ningún aviso de las apps." : "Ningún aviso coincide con esos filtros."}
              </p>
            ) : (
              <div style={{ display: "grid", gap: 4 }}>
                {rows.map((e) => (
                  <Link key={e.id} href={`/actividad/${e.id}`} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", padding: "8px 4px", borderBottom: "1px solid var(--line)", color: "inherit", textDecoration: "none" }}>
                    <span className="muted" style={{ minWidth: 90 }}>{hora(e.fecha)}</span>
                    <span className={`veh-badge ${ACCION_CLASE[e.accion]}`}>{ACCION_TEXTO[e.accion]}</span>
                    <span>{resumenEvento(e)}</span>
                  </Link>
                ))}
              </div>
            )}
            {paginas > 1 && (
              <p style={{ display: "flex", gap: 12, alignItems: "center", marginBottom: 0 }}>
                {page > 1 && <Link href={qs(page - 1)}>← Anteriores</Link>}
                <span className="muted">Página {page} de {paginas}</span>
                {page < paginas && <Link href={qs(page + 1)}>Siguientes →</Link>}
              </p>
            )}
          </section>
        )}
      </main>
    </>
  );
}
