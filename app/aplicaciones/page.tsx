import { redirect } from "next/navigation";
import Nav from "@/components/Nav";
import { getSession } from "@/lib/auth";
import { APPS } from "@/lib/apps";

export const dynamic = "force-dynamic";

export default async function Aplicaciones() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");

  return (
    <>
      <Nav email={session.email} role={session.role} />
      <main style={{ padding: 16, display: "grid", gap: 16, maxWidth: 960 }}>
        <div>
          <h1>Aplicaciones GMNL</h1>
          <p className="muted" style={{ margin: 0 }}>Cada botón abre la aplicación en una pestaña nueva.</p>
        </div>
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
            </article>
          ))}
        </section>
      </main>
    </>
  );
}
