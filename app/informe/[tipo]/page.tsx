import { notFound, redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { chipsDocumentos } from "@/lib/vehicles";
import { listVehicles } from "@/lib/vehiclesDb";
import { listAssignments } from "@/lib/assignDb";
import { HUB_APPS } from "@/lib/hubApps";
import { listWorkers } from "@/lib/workersDb";
import { listAllWorkerDocs } from "@/lib/workerDocsDb";
import { appsDeTrabajadores } from "@/lib/activacionDb";
import { chipsPersona } from "@/lib/personaDocs";
import { nombreCompleto, puestoNombre } from "@/lib/workers";
import { appsConArea, enGmnl, GRUPOS_LISTA, grupoLista, proximoVencimiento } from "@/lib/vistas";
import { listUsers } from "@/lib/users";
import BotonImprimir from "@/components/BotonImprimir";

export const dynamic = "force-dynamic";

type Chip = { tipo: string; clase: string; texto: string; titulo: string };
const ESTADO: Record<string, string> = { activo: "Activo", en_mecanica: "En mecánica", fuera_servicio: "Fuera de servicio", prestamo: "En préstamo", leasing: "Leasing", baja: "De baja", otro: "Otro" };
const appsTexto = (a: string[]) => (a.includes("trasporti") && a.includes("farmacia") ? "Express y Salute" : a.includes("trasporti") ? "Express" : a.includes("farmacia") ? "Salute" : "—");
const fecha = (iso: string | null) => (iso ? iso.split("-").reverse().join("/") : "—");
const resumenDocs = (docs: Chip[]) => {
  const ok = docs.filter((d) => d.clase === "veh-ok").length;
  const falta = docs.filter((d) => /falta/i.test(d.texto)).length;
  const aviso = docs.length - ok - falta;
  return { ok, falta, aviso, texto: `${ok}/${docs.length} al día${aviso ? ` · ${aviso} por revisar` : ""}${falta ? ` · ${falta} faltan` : ""}` };
};
const venceTxt = (d: number | null) => (d === null ? "—" : d < 0 ? `Vencido (${-d} d)` : d === 0 ? "Hoy" : `En ${d} d`);

// Informe formal (para guardar en PDF): encabezado con logo y empresa, resumen, tabla agrupada y pie con firma.
export default async function Informe({ params }: { params: Promise<{ tipo: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const { tipo } = await params;
  if (tipo !== "flota" && tipo !== "trabajadores") notFound();
  if (tipo === "trabajadores" && session.role !== "admin") redirect("/");
  const ahora = new Date();
  const fechaTxt = ahora.toLocaleDateString("es-PE", { timeZone: "Europe/Rome", day: "2-digit", month: "long", year: "numeric" });
  const horaTxt = ahora.toLocaleTimeString("es-PE", { timeZone: "Europe/Rome", hour: "2-digit", minute: "2-digit" });
  const codigo = `GMNL-${tipo === "flota" ? "FL" : "TR"}-${ahora.toISOString().slice(0, 10).replace(/-/g, "")}`;

  type Fila = { id: number; grupo: string; celdas: React.ReactNode[]; activo: boolean; docs: ReturnType<typeof resumenDocs>; proximo: number | null };
  let filas: Fila[] = [];
  let columnas: string[] = [];
  if (dbEnabled()) {
    if (tipo === "flota") {
      const [vs, asig] = await Promise.all([listVehicles(), listAssignments()]);
      columnas = ["Placa", "Vehículo", "Código", "Empresa", "Estado", "Chofer habitual", "Apps", "Documentos", "Próximo venc."];
      filas = vs.map((v) => {
        const m = asig.get(v.id);
        const apps = m ? HUB_APPS.filter((a) => m[a.id].ver).map((a) => a.id as string) : [];
        const docs = resumenDocs(chipsDocumentos(v.docs));
        const proximo = proximoVencimiento(v.docs);
        return {
          id: v.id, grupo: grupoLista(apps), activo: v.activo, docs, proximo,
          celdas: [<b key="p">{v.placaPendiente ? "Pendiente" : v.targa}</b>, [v.marca, v.modelo].filter(Boolean).join(" ") || "—", v.codigo ?? "—", v.empresa ?? "—", v.estado ? ESTADO[v.estado] ?? v.estado : "—", v.choferHabitual ?? "—", appsTexto(apps), docs.texto, venceTxt(proximo)],
        };
      });
    } else {
      const [ws, docsAll, appsOp, users] = await Promise.all([listWorkers(), listAllWorkerDocs(), appsDeTrabajadores(), listUsers()]);
      const conAcceso = new Set(users.filter((u) => u.activo).map((u) => u.email.toLowerCase()));
      columnas = ["Nombre", "Puesto", "Empresa", "Teléfono", "Correo", "Apps", "Documentos", "Próximo venc."];
      filas = ws.map((w) => {
        const apps = (appsOp.get(w.id) ?? []) as string[];
        const d = docsAll.get(w.id) ?? [];
        const docs = resumenDocs(chipsPersona(d));
        const proximo = proximoVencimiento(d);
        return {
          id: w.id, grupo: grupoLista(appsConArea(apps, w.area), enGmnl(!!w.email && conAcceso.has(w.email.toLowerCase()), puestoNombre(w.puesto), w.area)), activo: w.activo, docs, proximo,
          celdas: [<b key="n">{nombreCompleto(w)}</b>, puestoNombre(w.puesto), w.empresa ?? "—", w.telefono ?? "—", w.email ?? "—", appsTexto(apps), docs.texto, venceTxt(proximo)],
        };
      });
    }
  }
  const total = filas.length;
  const activos = filas.filter((f) => f.activo).length;
  const vencidos = filas.filter((f) => f.proximo !== null && f.proximo < 0).length;
  const porVencer = filas.filter((f) => f.proximo !== null && f.proximo >= 0 && f.proximo <= 30).length;
  const sinDocs = filas.filter((f) => f.docs.ok === 0 && f.docs.aviso === 0).length;
  const grupos = GRUPOS_LISTA.map((g) => ({ ...g, filas: filas.filter((f) => f.grupo === g.id) })).filter((g) => g.filas.length > 0);
  const titulo = tipo === "flota" ? "Informe de flota" : "Informe de personal";
  const entidad = tipo === "flota" ? "vehículos" : "trabajadores";
  let n = 0;

  return (
    <div className="informe">
      <div className="informe-acciones no-imprimir">
        <BotonImprimir />
        <span>Se abre el cuadro de imprimir: elige «Guardar como PDF».</span>
      </div>
      <header className="informe-cab">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" alt="GMNL Logística" width={74} height={74} />
        <div className="informe-empresa">
          <strong>GAMONAL TRASPORTI S.R.L.</strong>
          <span>GMNL Logística · Torre de control de la flota</span>
        </div>
        <div className="informe-meta">
          <span><b>N.º</b> {codigo}</span>
          <span><b>Fecha</b> {fechaTxt}, {horaTxt}</span>
          <span><b>Emitido por</b> {session.email}</span>
        </div>
      </header>
      <h1 className="informe-titulo-doc">{titulo}</h1>
      <p className="informe-intro">
        Situación de los {entidad} registrados en GMNL Logística al {fechaTxt}: estado, aplicación en la que operan y vigencia de su documentación.
        Los documentos se consideran «por revisar» cuando vencen en los próximos 30 días o ya vencieron.
      </p>

      <section className="informe-resumen">
        <div><b>{total}</b><span>{entidad} en total</span></div>
        <div><b>{activos}</b><span>activos</span></div>
        <div className="r-mal"><b>{vencidos}</b><span>con documento vencido</span></div>
        <div className="r-aviso"><b>{porVencer}</b><span>vencen en 30 días</span></div>
        <div><b>{sinDocs}</b><span>sin documentos cargados</span></div>
      </section>

      {grupos.map((g) => (
        <section key={g.id} className="informe-grupo">
          <h2>{g.titulo} <span>({g.filas.length})</span></h2>
          <table>
            <thead><tr><th>#</th>{columnas.map((c) => <th key={c}>{c}</th>)}</tr></thead>
            <tbody>
              {g.filas.map((f) => (
                <tr key={f.id} className={f.activo ? "" : "inactivo"}>
                  <td>{++n}</td>
                  {f.celdas.map((c, i) => <td key={i} className={i === f.celdas.length - 1 && f.proximo !== null && f.proximo < 0 ? "t-mal" : i === f.celdas.length - 1 && f.proximo !== null && f.proximo <= 30 ? "t-aviso" : ""}>{c}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      ))}
      {total === 0 && <p>No hay {entidad} registrados.</p>}

      <footer className="informe-pie">
        <div className="informe-firma"><span /> <small>Responsable de administración</small></div>
        <div className="informe-firma"><span /> <small>Visto bueno de gerencia</small></div>
        <p>Documento generado automáticamente por GMNL Logística ({codigo}). Uso interno de Gamonal Trasporti S.R.L. Contiene datos personales: no difundir.</p>
      </footer>
    </div>
  );
}
