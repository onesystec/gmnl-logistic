import { redirect } from "next/navigation";
import EstadoFuentes from "@/components/EstadoFuentes";
import Nav from "@/components/Nav";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { cargar } from "@/lib/sources";
import { UMBRALES, verificar, type Severidad } from "@/lib/verification";
import { listReviewed } from "@/lib/verificationDb";

export const dynamic = "force-dynamic";

const SEV: Record<Severidad, { texto: string; clase: string }> = {
  alta: { texto: "Alta", clase: "veh-mal" },
  media: { texto: "Media", clase: "veh-aviso" },
  baja: { texto: "Baja", clase: "veh-gris" },
};

export default async function Verificacion({ searchParams }: { searchParams: Promise<{ revisadas?: string; m?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  if (session.role !== "admin") redirect("/panel");
  const sp = await searchParams;
  const verRevisadas = sp.revisadas === "1";

  const datos = await cargar();
  const hallazgos = verificar(datos.entrada);
  const revisadas = dbEnabled() ? await listReviewed().catch(() => new Set<string>()) : new Set<string>();
  const pendientes = hallazgos.filter((h) => !revisadas.has(h.id));
  const hechos = hallazgos.length - pendientes.length;
  const lista = verRevisadas ? hallazgos : pendientes;
  const conteo = (s: Severidad) => pendientes.filter((h) => h.severidad === s).length;

  return (
    <>
      <Nav email={session.email} role={session.role} />
      <main style={{ padding: 16, display: "grid", gap: 16, maxWidth: 1000 }}>
        <div>
          <h1>Verificación de datos</h1>
          <p className="muted" style={{ margin: 0 }}>
            Cruza el GPS, la lista de Flota, Trasporti y Trabajadores y marca lo que no cuadra. <strong>Solo mira: no cambia nada</strong> en ninguna app.
            Umbrales: más de {UMBRALES.distanciaKm} km o {UMBRALES.diferenciaMinutos} min de diferencia entre proveedores de GPS.
          </p>
        </div>
        {sp.m === "error" && <p className="err" role="alert">No se pudo guardar. Inténtalo de nuevo.</p>}

        <EstadoFuentes estados={datos.estados} />

        <section className="card" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
          <span>
            <strong>{pendientes.length}</strong> por revisar
            {" · "}<span className="veh-badge veh-mal">{conteo("alta")} altas</span>{" "}
            <span className="veh-badge veh-aviso">{conteo("media")} medias</span>{" "}
            <span className="veh-badge veh-gris">{conteo("baja")} bajas</span>
            {hechos > 0 && <span className="muted"> · {hechos} ya revisadas</span>}
          </span>
          <a className="btn" style={{ background: "transparent", color: "var(--ink)", borderColor: "var(--line)" }} href={verRevisadas ? "/verificacion" : "/verificacion?revisadas=1"}>
            {verRevisadas ? "Ocultar las revisadas" : "Ver también las revisadas"}
          </a>
        </section>

        {lista.length === 0 ? (
          <p className="card" role="status">
            {hallazgos.length === 0
              ? "Todo cuadra entre las fuentes conectadas. Si falta alguna conexión, arriba se ve cuál."
              : "No queda nada por revisar."}
          </p>
        ) : (
          <div style={{ display: "grid", gap: 10 }}>
            {lista.map((h) => {
              const hecho = revisadas.has(h.id);
              return (
                <article key={h.id} className="card" style={{ display: "grid", gap: 8, opacity: hecho ? 0.65 : 1 }}>
                  <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                    <span className={`veh-badge ${SEV[h.severidad].clase}`}>{SEV[h.severidad].texto}</span>
                    <strong>{h.titulo}</strong>
                    {hecho && <span className="veh-badge veh-ok">Revisado</span>}
                  </div>
                  <p style={{ margin: 0 }}>{h.detalle}</p>
                  <div style={{ display: "grid", gap: 2 }}>
                    {h.fuentes.map((f, i) => (
                      <span key={i} className="muted"><strong>{f.fuente}:</strong> {f.dice}</span>
                    ))}
                  </div>
                  {dbEnabled() && (
                    <form method="post" action="/api/verificacion">
                      <input type="hidden" name="id" value={h.id} />
                      <input type="hidden" name="titulo" value={h.titulo} />
                      <input type="hidden" name="ver" value={verRevisadas ? "1" : "0"} />
                      <button className="ghost" type="submit" name="accion" value={hecho ? "desmarcar" : "revisar"}>
                        {hecho ? "Quitar la marca de revisado" : "Marcar revisado"}
                      </button>
                    </form>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </main>
    </>
  );
}
