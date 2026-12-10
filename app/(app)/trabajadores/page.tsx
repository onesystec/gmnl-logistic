import Link from "next/link";
import { Icono } from "@/components/Iconos";
import BotonPdf from "@/components/BotonPdf";
import { redirect } from "next/navigation";
import { proximoVencimiento } from "@/lib/vistas";
import { chipsPersona, type PersonaDocTipo } from "@/lib/personaDocs";
import { listAllWorkerDocs } from "@/lib/workerDocsDb";
import { appsDeTrabajadores } from "@/lib/activacionDb";
import WorkerForm from "@/components/WorkerForm";
import WorkerList, { type WorkerCard } from "@/components/WorkerList";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { findModule, moduleStatus } from "@/lib/modules";
import { listUsers } from "@/lib/users";
import { nombreCompleto, puestoNombre } from "@/lib/workers";
import { listWorkers } from "@/lib/workersDb";

export const dynamic = "force-dynamic";

function mensaje(m: string | undefined): { texto: string; ok: boolean } | null {
  if (!m) return null;
  const imp = /^importado_(\d+)_(\d+)$/.exec(m);
  if (imp) return { texto: `Importación de Trasporti: ${imp[1]} nuevos, ${imp[2]} actualizados.`, ok: true };
  const fijos: Record<string, { texto: string; ok: boolean }> = {
    borrado: { texto: "Trabajador borrado.", ok: true },
    no_existe: { texto: "Ese trabajador ya no existe.", ok: false },
    datos: { texto: "Faltan datos o no son válidos (nombre, puesto y correo).", ok: false },
    sin_permiso: { texto: "Solo los administradores pueden gestionar trabajadores.", ok: false },
    sin_bd: { texto: "La base de datos aún no está conectada.", ok: false },
    sin_trasporti: { texto: "Trasporti no está conectado: faltan TRASPORTI_API_URL y TRASPORTI_INTEGRATION_KEY en Vercel.", ok: false },
    existe: { texto: "Ya existe otra persona con ese correo o ese documento.", ok: false },
    error: { texto: "No se pudo completar la acción. Inténtalo de nuevo.", ok: false },
  };
  return fijos[m] ?? null;
}

export default async function Trabajadores({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  if (session.role !== "admin") redirect("/");
  const { m } = await searchParams;
  const msg = mensaje(m);
  const hayBd = dbEnabled();
  const [workers, users, appsOp, docsAll] = hayBd ? await Promise.all([listWorkers(), listUsers(), appsDeTrabajadores(), listAllWorkerDocs()]) : [[], [], new Map<number, string[]>(), new Map<number, { tipo: PersonaDocTipo; vence: string | null }[]>()];
  const porEmail = new Map(users.map((u) => [u.email.toLowerCase(), u]));
  const items: WorkerCard[] = workers.map((w) => {
    const u = w.email ? porEmail.get(w.email.toLowerCase()) : undefined;
    return {
      id: w.id,
      nombre: nombreCompleto(w),
      puesto: puestoNombre(w.puesto),
      contacto: w.email ?? w.telefono ?? "",
      activo: w.activo,
      acceso: !u ? "sin_acceso" : u.activo ? "activo" : "desactivado",
      apps: appsOp.get(w.id) ?? [],
      tieneFoto: w.tieneFoto,
      docs: chipsPersona(docsAll.get(w.id) ?? []),
      area: w.area,
      empresa: w.empresa,
      proximo: proximoVencimiento(docsAll.get(w.id) ?? []),
    };
  });
  const conFicha = new Set(workers.map((w) => w.email?.toLowerCase()).filter(Boolean));
  const sinFicha = users.filter((u) => !conFicha.has(u.email.toLowerCase()));
  const trasporti = moduleStatus(findModule("envios")!).estado === "conectado";

  return (
    <>
      <main style={{ padding: 10, display: "grid", gap: 10 }}>
        <div className="pag-titulo">
          <h1>Trabajadores</h1>
          <span className="muted">Perfil de cada trabajador y su acceso a la app, en la misma ficha.</span>
        </div>
        {msg && <p className={msg.ok ? "ok" : "err"} role="status">{msg.texto}</p>}
        {!hayBd ? (
          <p className="muted">Base de datos no conectada: no se pueden guardar trabajadores.</p>
        ) : (
          <>
            <WorkerList items={items} puedeActivar acciones={
              <>
                <Link className="btn ghost lv-btn" href="/trabajadores/importar" title="Importar trabajadores desde Excel"><Icono name="subir" size={16} /> Excel</Link>
                <Link className="btn ghost lv-btn" href="/trabajadores/importar-appsheet" title="Completar fichas con datos, fotos y documentos de AppSheet"><Icono name="subir" size={16} /> AppSheet</Link>
                <BotonPdf tipo="trabajadores" />
              </>
            } />
            <details className="card">
              <summary>Nuevo trabajador</summary>
              <div style={{ marginTop: 12 }}><WorkerForm /></div>
            </details>
            <section className="card">
              <h2 style={{ marginTop: 0, fontSize: 16 }}>Importar choferes desde Trasporti</h2>
              {trasporti ? (
                <form method="post" action="/api/trabajadores" style={{ display: "grid", gap: 8 }}>
                  <input type="hidden" name="accion" value="importar" />
                  <p className="muted" style={{ margin: 0 }}>
                    Trae nombre, teléfono, estado y vehículo habitual de los choferes. Solo lee de Trasporti: no lo modifica.
                    Los que ya se importaron se actualizan sin tocar lo que hayas editado aquí.
                  </p>
                  <div><button type="submit">Importar choferes</button></div>
                </form>
              ) : (
                <p className="muted" style={{ margin: 0 }}>
                  Trasporti no está conectado. Pon <code>TRASPORTI_API_URL</code> y <code>TRASPORTI_INTEGRATION_KEY</code> en Vercel para poder importar.
                </p>
              )}
            </section>
            {sinFicha.length > 0 && (
              <section className="card">
                <h2 style={{ marginTop: 0, fontSize: 16 }}>Accesos sin ficha de trabajador ({sinFicha.length})</h2>
                <p className="muted" style={{ marginTop: 0 }}>Usuarios que ya pueden entrar pero no tienen perfil. Crea su ficha con el mismo correo para unirlos.</p>
                <ul style={{ margin: 0, paddingLeft: 18 }}>
                  {sinFicha.map((u) => <li key={u.email}>{u.email} ({u.role}){u.activo ? "" : " · desactivado"}</li>)}
                </ul>
                <details style={{ marginTop: 12 }}>
                  <summary>Crear ficha para el primero</summary>
                  <div style={{ marginTop: 12 }}><WorkerForm emailInicial={sinFicha[0].email} /></div>
                </details>
              </section>
            )}
            <p className="muted" style={{ margin: 0 }}>Los choferes importados también se ven en <Link href="/modulos/envios">Envíos</Link>. · <Link href="/trabajadores/plantillas">Plantillas de permisos</Link></p>
          </>
        )}
      </main>
    </>
  );
}
