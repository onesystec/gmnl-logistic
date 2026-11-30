import { notFound, redirect } from "next/navigation";
import Nav from "@/components/Nav";
import ModuleStatusCard from "@/components/ModuleStatusCard";
import { getSession } from "@/lib/auth";
import EnviosData from "@/components/EnviosData";
import { findModule, moduleStatus } from "@/lib/modules";
import { loadTrasporti, type TrasportiData } from "@/lib/trasporti";

export const dynamic = "force-dynamic";

export default async function Modulo({ params }: { params: Promise<{ modulo: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  const { modulo } = await params;
  const m = findModule(modulo);
  if (!m || m.id === "flota") notFound(); // Flota ya tiene su propia pantalla: el mapa y el panel
  const status = moduleStatus(m);

  // Envíos se alimenta de Trasporti. Si la lectura falla se dice, sin enseñar datos viejos ni inventados.
  let data: TrasportiData | null = null;
  let error: string | null = null;
  if (m.id === "envios" && status.estado === "conectado") {
    try {
      data = await loadTrasporti();
    } catch (e) {
      error = e instanceof Error ? e.message : "Error desconocido";
    }
  }

  return (
    <>
      <Nav email={session.email} role={session.role} />
      <main style={{ padding: 16, display: "grid", gap: 16, maxWidth: 960 }}>
        <div>
          <h1>{m.nombre}</h1>
          <p className="muted" style={{ margin: 0 }}>{m.descripcion} Fuente: {m.fuente}.</p>
        </div>
        <ModuleStatusCard module={m} status={status} />
        {error && (
          <p className="err" role="alert">No se pudo leer ONE DRIVER Express: {error}. Revisa la URL y la clave en Vercel.</p>
        )}
        {data && <EnviosData data={data} />}
      </main>
    </>
  );
}
