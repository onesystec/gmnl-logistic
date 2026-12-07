import { notFound, redirect } from "next/navigation";
import ModuleStatusCard from "@/components/ModuleStatusCard";
import { getSession } from "@/lib/auth";
import EnviosData from "@/components/EnviosData";
import VistaApp from "@/components/VistaApp";
import { vistaExpressUrl, vistaFarmaciaUrl, vistaFinanzasUrl, vistaOnetrackUrl } from "@/lib/finanzas";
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
  // Farmacia (solo administradores): la misma app One Driver Salute, en solo lectura y sin su menú lateral.
  // One Driver Express (solo administradores): la misma app ONE DRIVER Express, en solo lectura y sin Recursos Humanos.
  // OneTrack (solo administradores): la app de GPS, en solo lectura y sin su menú lateral.
  if (m.id === "facturacion" || m.id === "farmacia" || m.id === "express" || m.id === "onetrack") {
    const fin = m.id === "facturacion";
    const vistaUrl = fin ? vistaFinanzasUrl : m.id === "farmacia" ? vistaFarmaciaUrl : m.id === "express" ? vistaExpressUrl : vistaOnetrackUrl;
    const url = status.estado !== "conectado" ? null : vistaUrl(process.env, session.email, session.email);
    const titulo = fin ? "Gamonal Finanzas · Gamonal Trasporti SRL (solo lectura)" : `${m.nombre} (solo lectura)`;
    if (url) return <main style={{ padding: 0 }}><VistaApp url={url} titulo={titulo} /></main>;
    return (
      <main style={{ padding: 10, display: "grid", gap: 10 }}>
        <ModuleStatusCard module={m} status={status} />
        {status.estado === "conectado" && (
          <p className="err" role="alert">
            {fin
              ? "La clave FINANZAS_API_KEY no es válida (mínimo 24 caracteres)."
              : m.id === "farmacia"
                ? "Las claves de GMNL_API_KEYS_FARMACIA no son válidas (mínimo 24 caracteres)."
                : m.id === "express"
                  ? "No hay ninguna clave válida para Express (EXPRESS_VISTA_KEY o las de Trasporti, mínimo 24 caracteres)."
                  : "La clave ONETRACK_VISTA_KEY no es válida (mínimo 24 caracteres)."}
          </p>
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
