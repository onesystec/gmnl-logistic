import Link from "next/link";
import { redirect } from "next/navigation";
import EnlazarApp from "@/components/EnlazarApp";
import PorRevisarFila from "@/components/PorRevisarFila";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { contarVinculos, listarPorRevisar } from "@/lib/enlazarDb";

export const dynamic = "force-dynamic";

export default async function Enlazar() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  if (session.role !== "admin") redirect("/");
  const hayBd = dbEnabled();
  const [filas, vinculos] = hayBd ? await Promise.all([listarPorRevisar(), contarVinculos()]) : [[], []];
  const nombreApp = (a: string) => (a === "trasporti" ? "Trasporti" : a === "farmacia" ? "Farmacia" : a);

  return (
    <main style={{ padding: 16, display: "grid", gap: 16, maxWidth: 1000 }}>
      <div>
        <Link href="/aplicaciones">← Aplicaciones</Link>
        <h1>Enlazar personas y vehículos</h1>
        <p className="muted" style={{ margin: 0 }}>Cada persona y cada vehículo existen UNA vez en el hub. Aquí se enlaza lo que ya tienen Trasporti y Farmacia con su ficha, sin duplicar. Los documentos y números personales nunca salen del hub.</p>
      </div>
      {!hayBd ? <p className="muted">Base de datos no conectada.</p> : (
        <>
          <EnlazarApp />
          {vinculos.length > 0 && (
            <p className="muted" style={{ margin: 0 }}>Ya enlazados: {vinculos.map((v) => `${nombreApp(v.app)} · ${v.entidad === "trabajador" ? "personas" : "vehículos"}: ${v.n}`).join(" — ")}.</p>
          )}
          <h2 className="veh-sec">Por revisar ({filas.length})</h2>
          {filas.length === 0 ? <p className="muted">Nada pendiente.</p> : filas.map((f) => (
            <PorRevisarFila key={f.id} id={f.id} app={f.app} entidad={f.entidad}
              titulo={String(f.datos.nombre ?? f.datos.placa ?? f.externoId)}
              detalle={[f.datos.email, f.datos.telefono, f.datos.documento ? "con codice fiscale" : null].filter(Boolean).map(String).join(" · ")}
              motivo={f.motivo} candidatos={f.candidatos} />
          ))}
        </>
      )}
    </main>
  );
}
