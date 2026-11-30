import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import DiffTable from "@/components/DiffTable";
import Nav from "@/components/Nav";
import { getEvent } from "@/lib/activityDb";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { resumenEvento } from "@/lib/events";

export const dynamic = "force-dynamic";

const hora = (iso: string) => new Date(iso).toLocaleString("it-IT", { dateStyle: "short", timeStyle: "medium", timeZone: "Europe/Rome" });

export default async function Detalle({ params }: { params: Promise<{ id: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  if (session.role === "lectura") redirect("/panel");
  const { id: idRaw } = await params;
  const id = Number(idRaw);
  if (!dbEnabled() || !Number.isInteger(id) || id <= 0) notFound();
  const e = await getEvent(id);
  if (!e) notFound();

  return (
    <>
      <Nav email={session.email} role={session.role} />
      <main style={{ padding: 16, display: "grid", gap: 16, maxWidth: 820 }}>
        <Link href="/actividad">← Volver a la actividad</Link>
        <div>
          <h1 style={{ fontSize: 20 }}>{resumenEvento(e)}</h1>
          <p className="muted" style={{ margin: 0 }}>{hora(e.fecha)}</p>
        </div>
        <dl className="veh-datos card">
          <dt>App</dt><dd>{e.app}</dd>
          <dt>Quién</dt><dd>{e.usuario ?? "—"}</dd>
          <dt>Qué</dt><dd>{e.entidad} {e.entidadId}</dd>
          <dt>Acción</dt><dd>{e.accion}</dd>
          <dt>Ocurrió</dt><dd>{hora(e.fecha)}</dd>
          <dt>Llegó al hub</dt><dd>{hora(e.recibidoEn)}</dd>
          <dt>Id del evento</dt><dd>{e.eventoId}</dd>
        </dl>
        <section className="card">
          <h2 style={{ marginTop: 0, fontSize: 16 }}>Cambio</h2>
          <DiffTable antes={e.antes} despues={e.despues} />
        </section>
        {e.detalles && (
          <section className="card">
            <h2 style={{ marginTop: 0, fontSize: 16 }}>Detalles</h2>
            <pre style={{ margin: 0, whiteSpace: "pre-wrap", wordBreak: "break-word" }}>{JSON.stringify(e.detalles, null, 2)}</pre>
          </section>
        )}
      </main>
    </>
  );
}
