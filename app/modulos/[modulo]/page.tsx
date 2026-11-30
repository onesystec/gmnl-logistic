import { notFound, redirect } from "next/navigation";
import Nav from "@/components/Nav";
import ModuleStatusCard from "@/components/ModuleStatusCard";
import { getSession } from "@/lib/auth";
import { findModule, moduleStatus } from "@/lib/modules";

export const dynamic = "force-dynamic";

export default async function Modulo({ params }: { params: Promise<{ modulo: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const { modulo } = await params;
  const m = findModule(modulo);
  if (!m || m.id === "flota") notFound(); // Flota ya tiene su propia pantalla: el mapa y el panel
  const status = moduleStatus(m);

  return (
    <>
      <Nav email={session.email} role={session.role} />
      <main style={{ padding: 16, display: "grid", gap: 16, maxWidth: 960 }}>
        <div>
          <h1>{m.nombre}</h1>
          <p className="muted" style={{ margin: 0 }}>{m.descripcion} Fuente: {m.fuente}.</p>
        </div>
        <ModuleStatusCard module={m} status={status} />
        {status.estado === "conectado" && <p className="muted">Conectado. Los datos aparecen aquí.</p>}
      </main>
    </>
  );
}
