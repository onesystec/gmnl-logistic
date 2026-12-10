import { redirect } from "next/navigation";
import FlotaTabs from "@/components/FlotaTabs";
import VehicleForm from "@/components/VehicleForm";
import { proximoVencimiento } from "@/lib/vistas";
import VehicleList, { type VehicleCard } from "@/components/VehicleList";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { leerPosiciones } from "@/lib/gps";
import { chipsDocumentos, avisoMasUrgente, avisoTexto, movimiento, MOVIMIENTO_TEXTO, type Movimiento } from "@/lib/vehicles";
import { listVehicles, type Vehicle } from "@/lib/vehiclesDb";
import { listAssignments } from "@/lib/assignDb";
import { HUB_APPS, type Matriz } from "@/lib/hubApps";
import Link from "next/link";
import { Icono } from "@/components/Iconos";
import BotonPdf from "@/components/BotonPdf";

export const dynamic = "force-dynamic";

const MENSAJES: Record<string, { texto: string; ok: boolean }> = {
  borrado: { texto: "Vehículo borrado.", ok: true },
  datos: { texto: "Faltan datos o no son válidos (revisa matrícula, año y números).", ok: false },
  existe: { texto: "Ya hay un vehículo con esa matrícula.", ok: false },
  sin_permiso: { texto: "Tu rol no permite esa acción.", ok: false },
  sin_bd: { texto: "La base de datos aún no está conectada.", ok: false },
  error: { texto: "No se pudo completar la acción. Inténtalo de nuevo.", ok: false },
};

const CLASE_MOV: Record<Movimiento, string> = {
  en_marcha: "veh-ok", parado: "veh-aviso", sin_senal: "veh-mal", sin_gps: "veh-gris",
};

const card = (v: Vehicle, mov: Movimiento, asig: Matriz | undefined): VehicleCard => {
  const aviso = avisoMasUrgente(v.docs);
  return {
    id: v.id,
    targa: v.targa,
    titulo: [v.marca, v.modelo].filter(Boolean).join(" ") || "Sin modelo",
    detalle: [v.tipo, v.anio, v.choferHabitual].filter(Boolean).join(" · ") || "Sin datos",
    activo: v.activo,
    movimiento: MOVIMIENTO_TEXTO[mov],
    movimientoClase: CLASE_MOV[mov],
    docs: chipsDocumentos(v.docs),
    vences: { seguro: v.docs.find((d) => d.tipo === "seguro")?.vence ?? null, revision: v.docs.find((d) => d.tipo === "revision")?.vence ?? null, bollo: v.docs.find((d) => d.tipo === "bollo")?.vence ?? null },
    proximo: proximoVencimiento(v.docs),
    avisoTexto: avisoTexto(aviso),
    avisoClase: aviso ? (aviso.estado === "vencido" ? "veh-mal" : "veh-aviso") : null,
    apps: asig ? HUB_APPS.filter((a) => asig[a.id].ver).map((a) => a.id) : [],
    tieneGps: mov !== "sin_gps" || Boolean(v.gpsProvider),
    codigo: v.codigo, empresa: v.empresa, estado: v.estado, pendiente: v.placaPendiente, tieneFoto: v.tieneFoto, chofer: v.choferHabitual,
  };
};

export default async function Flota({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  const { m } = await searchParams;
  const msg = m ? MENSAJES[m] : undefined;
  const puedeEditar = session.role !== "lectura";

  const hayBd = dbEnabled();
  // Las tres lecturas a la vez, no una detrás de otra.
  const [[vehicles, asignaciones], gps] = await Promise.all([
    hayBd ? Promise.all([listVehicles(), listAssignments()]) : Promise.resolve([[], new Map<number, Matriz>()] as const),
    leerPosiciones().catch(() => null),
  ]);
  const porTarga = new Map((gps?.positions ?? []).map((p) => [p.targa, p]));
  const items = vehicles.map((v) => card(v, movimiento(porTarga.get(v.targa)), asignaciones.get(v.id)));
  const conFicha = new Set(vehicles.map((v) => v.targa));
  const sinFicha = (gps?.positions ?? []).filter((p) => !conFicha.has(p.targa));

  return (
    <>
      <FlotaTabs active="lista" />
      <main style={{ padding: 10, display: "grid", gap: 10 }}>
        <div className="pag-titulo">
          <h1>Flota</h1>
          <span className="muted">Vehículos con sus documentos y su posición GPS en vivo.</span>
        </div>
        {msg && <p className={msg.ok ? "ok" : "err"} role="status">{msg.texto}</p>}
        {!hayBd && <p className="muted">Base de datos no conectada: no se pueden guardar vehículos.</p>}
        {gps && gps.errors.length > 0 && <p className="err">Sin GPS de: {gps.errors.map((e) => e.provider).join(", ")}</p>}

        <VehicleList items={items} apps={HUB_APPS.map((a) => ({ id: a.id, nombre: a.nombre }))} puedeActivar={session.role === "admin" && hayBd} acciones={
          <>
            {session.role === "admin" && hayBd && <Link className="btn ghost lv-btn" href="/flota/importar" title="Importar vehículos desde Excel"><Icono name="subir" size={16} /> Excel</Link>}
            {session.role === "admin" && hayBd && <Link className="btn ghost lv-btn" href="/trabajadores/importar-appsheet" title="Completar vehículos con fotos y documentos de AppSheet"><Icono name="subir" size={16} /> AppSheet</Link>}
            <BotonPdf tipo="flota" />
          </>
        } />

        {hayBd && puedeEditar && (
          <details className="card">
            <summary>Nuevo vehículo</summary>
            <div style={{ marginTop: 12 }}><VehicleForm /></div>
          </details>
        )}

        {hayBd && puedeEditar && sinFicha.length > 0 && (
          <section className="card">
            <h2 style={{ marginTop: 0, fontSize: 16 }}>Con GPS pero sin ficha ({sinFicha.length})</h2>
            <p className="muted" style={{ marginTop: 0 }}>Estas matrículas salen en el GPS y todavía no tienen ficha.</p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {sinFicha.map((p) => (
                <form key={p.targa} method="post" action="/api/vehiculos">
                  <input type="hidden" name="accion" value="crear" />
                  <input type="hidden" name="targa" value={p.targa} />
                  <button className="ghost" type="submit">+ {p.targa}</button>
                </form>
              ))}
            </div>
          </section>
        )}
        <p className="muted" style={{ margin: 0 }}><Link href="/flota/mapa">Ver el mapa en vivo</Link></p>
      </main>
    </>
  );
}
