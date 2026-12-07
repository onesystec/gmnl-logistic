import { notFound, redirect } from "next/navigation";
import ModuleStatusCard from "@/components/ModuleStatusCard";
import { getSession } from "@/lib/auth";
import EnviosData from "@/components/EnviosData";
import { vistaFinanzasUrl } from "@/lib/finanzas";
import { findModule, moduleStatus, puedeVerModulo } from "@/lib/modules";
import { loadTrasporti, type TrasportiData } from "@/lib/trasporti";

export const dynamic = "force-dynamic";

export default async function Modulo({ params }: { params: Promise<{ modulo: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  const { modulo } = await params;
  const m = findModule(modulo);
  if (!m || m.id === "flota") notFound(); // Flota ya tiene su propia pantalla: el mapa y el panel
  if (!puedeVerModulo(m, session.role)) notFound(); // Finanzas: solo administradores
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

  // Finanzas (solo administradores): la misma app de Gamonal Finanzas, en solo lectura y solo la SRL.
  if (m.id === "facturacion") {
    const url = status.estado === "conectado" ? vistaFinanzasUrl(process.env, session.email, session.email) : null;
    return (
      <main style={{ padding: 10, display: "grid", gap: 10 }}>
        <ModuleStatusCard module={m} status={status} />
        {status.estado === "conectado" && !url && (
          <p className="err" role="alert">La clave FINANZAS_API_KEY no es válida (mínimo 24 caracteres).</p>
        )}
        {url && (
          <iframe
            src={url}
            title="Gamonal Finanzas · Gamonal Trasporti SRL (solo lectura)"
            style={{ width: "100%", height: "calc(100vh - 150px)", minHeight: 560, border: "1px solid var(--line)", borderRadius: 8, background: "var(--panel)" }}
            referrerPolicy="no-referrer"
          />
        )}
      </main>
    );
  }

  return (
    <>
      <main style={{ padding: 10, display: "grid", gap: 10 }}>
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
