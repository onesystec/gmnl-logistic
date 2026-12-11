import Link from "next/link";
import { Icono } from "@/components/Iconos";
import BotonPdf from "@/components/BotonPdf";
import MenuImportar from "@/components/MenuImportar";
import { redirect } from "next/navigation";
import { appsConArea, enGmnl, proximoVencimiento } from "@/lib/vistas";
import { chipsPersona, type PersonaDocTipo } from "@/lib/personaDocs";
import { listAllWorkerDocs } from "@/lib/workerDocsDb";
import { appsDeTrabajadores } from "@/lib/activacionDb";
import WorkerForm from "@/components/WorkerForm";
import Modal from "@/components/Modal";
import CabeceraModulo from "@/components/CabeceraModulo";
import TrabajadoresTabs from "@/components/TrabajadoresTabs";
import WorkerList, { type WorkerCard } from "@/components/WorkerList";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { findModule, moduleStatus } from "@/lib/modules";
import { listUsers } from "@/lib/users";
import { nombreCompleto, puestoNombre } from "@/lib/workers";
import { listWorkers } from "@/lib/workersDb";
import { getAjuste } from "@/lib/personalAppsDb";
import { ajusteManda } from "@/lib/personalApps";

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
    manda_on: { texto: "Listo: GMNL manda en el personal de ONE DRIVER Express. Express lo aplica en su próxima sincronización (en segundos o máx. 15 min).", ok: true },
    manda_off: { texto: "Express vuelve a mandar en su propio personal. GMNL deja de cambiar sus cuentas.", ok: true },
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
      telefono: w.telefono, email: w.email, cargo: w.cargo,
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
  const mandaExpress = hayBd ? (await getAjuste(ajusteManda("trasporti"))) === "1" : false;

  return (
    <>
      <TrabajadoresTabs active="personal" />
      <main className="mod-pagina">
        <CabeceraModulo titulo="Trabajadores" icono="grupo" subtitulo="Personal de GMNL, ONE DRIVER Express y One Driver Salute: ficha, documentos y accesos en un solo lugar."
          kpis={hayBd ? [
            { etiqueta: "Trabajadores", valor: items.length, nota: `${items.filter((w) => w.activo).length} activos`, tono: "azul" },
            { etiqueta: "GMNL · Administración", valor: items.filter((w) => enGmnl(w.acceso === "activo", w.puesto, w.area)).length, nota: `${items.filter((w) => w.acceso === "activo").length} con acceso`, tono: "indigo" },
            { etiqueta: "ONE DRIVER Express", valor: items.filter((w) => appsConArea(w.apps, w.area).includes("trasporti")).length, nota: `${items.filter((w) => w.apps.includes("trasporti")).length} activados en la app`, tono: "cian" },
            { etiqueta: "One Driver Salute", valor: items.filter((w) => appsConArea(w.apps, w.area).includes("farmacia")).length, nota: `${items.filter((w) => w.apps.includes("farmacia")).length} activados en la app`, tono: "violeta" },
            { etiqueta: "Documentos vencidos", valor: items.filter((w) => w.proximo !== null && w.proximo < 0).length, nota: `${items.filter((w) => w.proximo !== null && w.proximo >= 0 && w.proximo <= 30).length} vencen en 30 días`, tono: "rojo" },
          ] : []}
          acciones={hayBd && (
            <>
              <Modal titulo="Nuevo trabajador" subtitulo="Ficha y datos de trabajo. Después podrás subir sus documentos y darle acceso." ancho={860} ancla="nuevo" claseDisparador="btn btn-nuevo"
                disparador={<><Icono name="mas" size={16} /> Nuevo trabajador</>}>
                <WorkerForm />
              </Modal>
              <MenuImportar excel="/trabajadores/importar" trasporti={trasporti ? "conectado" : "sin_conectar"} />
              <BotonPdf tipo="trabajadores" />
            </>
          )} />
        {msg && <p className={msg.ok ? "ok" : "err"} role="status">{msg.texto}</p>}
        {!hayBd ? (
          <p className="muted">Base de datos no conectada: no se pueden guardar trabajadores.</p>
        ) : (
          <>
            <WorkerList items={items} puedeActivar />
            <section className="card" style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
              <div style={{ minWidth: 260, flex: 1 }}>
                <strong>Personal de ONE DRIVER Express: {mandaExpress ? "manda GMNL" : "manda Express"}</strong>
                <p className="muted" style={{ margin: "2px 0 0", fontSize: 12 }}>
                  {mandaExpress
                    ? "Las personas se crean y se editan aquí (datos, documentos, foto, contraseña y si está activo). Express solo las muestra; lo que un chofer sube desde el celular llega aquí. Los usuarios Cliente siguen en Express."
                    : "Express todavía crea y edita su personal. Al activarlo, Express deja de crear personas y copia lo de aquí."}
                </p>
              </div>
              <form method="post" action="/api/trabajadores">
                <input type="hidden" name="accion" value="personal_manda" />
                <input type="hidden" name="valor" value={mandaExpress ? "0" : "1"} />
                <button type="submit" className={mandaExpress ? "ghost" : ""}>{mandaExpress ? "Devolver el mando a Express" : "Que mande GMNL"}</button>
              </form>
            </section>
            {sinFicha.length > 0 && (
              <section className="card sin-ficha">
                <div>
                  <strong>Accesos a GMNL sin ficha ({sinFicha.length})</strong>
                  <p className="muted" style={{ margin: "2px 0 0", fontSize: 12 }}>Pueden entrar pero no tienen perfil. Crea su ficha con el mismo correo para unirlos.</p>
                </div>
                <div className="sin-ficha-lista">
                  {sinFicha.map((u) => (
                    <Modal key={u.email} titulo="Crear ficha" subtitulo={u.email} ancho={860} claseDisparador="btn ghost sin-ficha-btn"
                      disparador={<><Icono name="mas" size={14} /> {u.email}{u.activo ? "" : " · desactivado"}</>}>
                      <WorkerForm emailInicial={u.email} />
                    </Modal>
                  ))}
                </div>
              </section>
            )}
            <p className="muted mod-pie">Los choferes importados también se ven en <Link href="/modulos/envios">Envíos</Link> · <Link href="/trabajadores/plantillas">Plantillas de permisos</Link></p>
          </>
        )}
      </main>
    </>
  );
}
