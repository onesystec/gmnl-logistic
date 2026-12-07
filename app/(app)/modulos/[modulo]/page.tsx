import { notFound, redirect } from "next/navigation";
import ModuleStatusCard from "@/components/ModuleStatusCard";
import { getSession } from "@/lib/auth";
import EnviosData from "@/components/EnviosData";
import FinanzasData from "@/components/FinanzasData";
import { elegirMes, loadFinanzas, mesesDisponibles, type FinanzasData as DatosFinanzas } from "@/lib/finanzas";
import { findModule, moduleStatus, puedeVerModulo } from "@/lib/modules";
import { loadTrasporti, type TrasportiData } from "@/lib/trasporti";

export const dynamic = "force-dynamic";

export default async function Modulo({ params, searchParams }: { params: Promise<{ modulo: string }>; searchParams: Promise<{ mes?: string }> }) {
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

  // Finanzas (solo administradores) se alimenta de Gamonal Finanzas: módulos de la SRL, sin planilla ni RRHH.
  let fin: DatosFinanzas | null = null;
  let finError: string | null = null;
  if (m.id === "facturacion" && status.estado === "conectado") {
    try {
      fin = await loadFinanzas();
    } catch (e) {
      finError = e instanceof Error ? e.message : "Error desconocido";
    }
  }
  const meses = fin ? mesesDisponibles(fin.movimientos) : [];
  const mes = elegirMes((await searchParams).mes, meses);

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
        {finError && <p className="err" role="alert">No se pudo leer Gamonal Finanzas: {finError}.</p>}
        {fin && mes && <FinanzasData data={fin} mes={mes} meses={meses} />}
      </main>
    </>
  );
}
