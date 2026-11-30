import { Suspense } from "react";
import Nav from "@/components/Nav";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { leerPosiciones } from "@/lib/gps";
import { speedLimit, summarizeFleet } from "@/lib/alerts";
import EstadoFuentes from "@/components/EstadoFuentes";
import { dbEnabled } from "@/lib/db";
import { cargar } from "@/lib/sources";
import { contarPendientes, verificar } from "@/lib/verification";
import { listReviewed } from "@/lib/verificationDb";

export const dynamic = "force-dynamic";

export default async function Panel() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");

  const { positions, errors } = await leerPosiciones();
  const limit = speedLimit();
  const s = summarizeFleet(positions, limit);

  const kpis = [
    { label: "Camiones", value: s.total },
    { label: "En marcha", value: s.enMarcha },
    { label: "Parados", value: s.parados },
    { label: "Sin señal", value: s.sinSenal },
  ];

  return (
    <>
      <Nav email={session.email} role={session.role} />
      <main style={{ padding: 16, display: "grid", gap: 16, maxWidth: 960 }}>
        <h1>Panel general</h1>
        {errors.length > 0 && (
          <p className="err">
            Sin datos de: {errors.map((e) => e.provider).join(", ")}
          </p>
        )}
        <section style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 12 }}>
          {kpis.map((k) => (
            <div className="card" key={k.label}>
              <div className="muted">{k.label}</div>
              <div style={{ fontSize: 28, fontWeight: 700 }}>{k.value}</div>
            </div>
          ))}
        </section>
        {session.role !== "lectura" && (
          // Lo lento (leer Trasporti, cruzar fuentes) llega después: el resto del Panel se ve al instante.
          <Suspense fallback={<div className="esq" style={{ height: 120 }} role="status" aria-label="Cargando conexiones" />}>
            <ConexionesYVerificacion admin={session.role === "admin"} />
          </Suspense>
        )}
        <section className="card">
          <h2 style={{ marginTop: 0, fontSize: 16 }}>Alertas ({s.alertas.length})</h2>
          {s.alertas.length === 0 ? (
            <p className="muted" style={{ margin: 0 }}>Todo en orden: ningún aviso ahora mismo.</p>
          ) : (
            <ul style={{ margin: 0, paddingLeft: 18 }}>
              {s.alertas.map((a) => (
                <li key={`${a.tipo}-${a.targa}`} className={a.tipo === "sin_senal" ? "warn" : "bad"}>
                  {a.mensaje}
                </li>
              ))}
            </ul>
          )}
          <p className="muted" style={{ marginBottom: 0 }}>
            Límite de velocidad: {limit} km/h. Sin señal: más de 30 minutos sin posición.
          </p>
        </section>
      </main>
    </>
  );
}

async function ConexionesYVerificacion({ admin }: { admin: boolean }) {
  const datos = await cargar().catch(() => null);
  if (!datos) return null;
  let incoherencias: number | null = null;
  if (admin) {
    const revisadas = dbEnabled() ? await listReviewed().catch(() => new Set<string>()) : new Set<string>();
    incoherencias = contarPendientes(verificar(datos.entrada), revisadas);
  }
  return (
    <>
      {incoherencias !== null && (
        <a className="card" href="/verificacion" style={{ color: "inherit", textDecoration: "none", display: "block" }}>
          <div className="muted">Incoherencias por revisar</div>
          <div style={{ fontSize: 28, fontWeight: 700, color: incoherencias > 0 ? "var(--warn)" : "var(--ok)" }}>{incoherencias}</div>
          <div className="muted">Ver la verificación de datos →</div>
        </a>
      )}
      <EstadoFuentes estados={datos.estados} />
    </>
  );
}
