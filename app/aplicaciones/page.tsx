import { redirect } from "next/navigation";
import Nav from "@/components/Nav";
import { getSession } from "@/lib/auth";
import { APPS } from "@/lib/apps";
import { ultimasComunicaciones } from "@/lib/assignDb";
import { conexionDe, ESTADO_TEXTO, hace } from "@/lib/connection";
import { dbEnabled } from "@/lib/db";
import { appNombre, HUB_APPS } from "@/lib/hubApps";

export const dynamic = "force-dynamic";

// Tarjeta de Aplicaciones GMNL -> app del hub.
const HUB_DE_TARJETA: Record<string, (typeof HUB_APPS)[number]["id"]> = {
  "one-driver-salute": "farmacia", "one-driver-express": "trasporti", "onetrack": "onetrack", "gamonal-finanzas": "finanzas", "my-secretary": "secretary",
};
const CLASE = { sin_configurar: "veh-gris", configurada: "veh-aviso", conectada: "veh-ok" } as const;

export default async function Aplicaciones({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");

  const { m } = await searchParams;
  const verEstado = session.role !== "lectura"; // el estado de conexión es para administración y oficina
  const ultimas = verEstado && dbEnabled() ? await ultimasComunicaciones().catch(() => new Map<string, string>()) : new Map<string, string>();
  const prueba = m ? /^prueba_(ok|error)_([a-z]+)_(\d+)_(\d+)$/.exec(m) : null;

  return (
    <>
      <Nav email={session.email} role={session.role} />
      <main style={{ padding: 16, display: "grid", gap: 16, maxWidth: 960 }}>
        <div>
          <h1>Aplicaciones GMNL</h1>
          <p className="muted" style={{ margin: 0 }}>Cada botón abre la aplicación en una pestaña nueva.{verEstado ? " Debajo de cada una se ve cómo está su conexión con el hub." : ""}</p>
        </div>
        {prueba && (
          <p className={prueba[1] === "ok" ? "ok" : "err"} role="status">
            {appNombre(prueba[2])}: {prueba[1] === "ok" ? `responde (código ${prueba[3]}, ${prueba[4]} ms).` : `no respondió bien${prueba[3] !== "0" ? ` (código ${prueba[3]})` : ""}.`}
          </p>
        )}
        {m === "sin_permiso" && <p className="err" role="alert">Tu rol no permite probar la conexión.</p>}
        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: 12 }}>
          {APPS.map((a) => (
            <article className="card" key={a.id} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div style={{ display: "flex", gap: 12, alignItems: "center" }}>
                <span
                  aria-hidden="true"
                  style={{
                    width: 44, height: 44, borderRadius: 10, background: a.color, color: "#fff",
                    display: "grid", placeItems: "center", fontWeight: 700, fontSize: 20, flex: "none",
                  }}
                >
                  {a.nombre.charAt(0)}
                </span>
                <h2 style={{ margin: 0, fontSize: 16 }}>{a.nombre}</h2>
              </div>
              <p className="muted" style={{ margin: 0, flex: 1 }}>{a.descripcion}</p>
              <a
                href={a.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn"
                aria-label={`Abrir ${a.nombre} en una pestaña nueva`}
              >
                Abrir
              </a>
              {verEstado && (() => {
                const hub = HUB_DE_TARJETA[a.id];
                const ultima = ultimas.get(hub) ?? null;
                const c = conexionDe(hub, ultima);
                return (
                  <div style={{ display: "grid", gap: 6, borderTop: "1px solid var(--line)", paddingTop: 8 }}>
                    <span><span className={`veh-badge ${CLASE[c.estado]}`}>{ESTADO_TEXTO[c.estado]}</span></span>
                    <span className="muted">
                      Última comunicación: {ultima ? hace(ultima) : "ninguna"}
                    </span>
                    <span className="muted">
                      Lee del hub: {c.lectura ? "sí" : "no"} · Avisa de cambios: {c.eventos ? "sí" : "no"} · Recibe cambios: {c.webhook ? "sí" : "no"}
                    </span>
                    <form method="post" action="/api/apps/probar">
                      <input type="hidden" name="app" value={hub} />
                      <button className="ghost" type="submit">Probar conexión</button>
                    </form>
                  </div>
                );
              })()}
            </article>
          ))}
        </section>
      </main>
    </>
  );
}
