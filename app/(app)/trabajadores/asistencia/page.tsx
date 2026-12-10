import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { listWorkers } from "@/lib/workersDb";
import { nombreCompleto } from "@/lib/workers";
import { coincideNombre } from "@/lib/appsheet";
import { leerApps } from "@/lib/lecturaApps";
import { listAjustesMes, type Ajuste } from "@/lib/asistenciaDb";
import { contar, diasDelMes, estadoExpress, estadoSalute, feriadosItalia, fichaPorNombre, type EstadoDia } from "@/lib/asistencia";
import { claveMes, leerMes, nombreMes } from "@/lib/cumpleanos";
import TrabajadoresTabs from "@/components/TrabajadoresTabs";
import CabeceraModulo from "@/components/CabeceraModulo";
import MesNav from "@/components/MesNav";
import AsistenciaTabla, { type FilaAsistencia } from "@/components/AsistenciaTabla";

export const dynamic = "force-dynamic";

const bonito = (n: string) => (n === n.toUpperCase() ? n.toLowerCase().replace(/(^|[\s'-])(\p{L})/gu, (_m, a: string, b: string) => a + b.toUpperCase()) : n);
const hoyRoma = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Rome" }).format(new Date());

// Asistencia del mes leída de Express y Salute (solo información: no cambia nada en esas apps).
export default async function Asistencia({ searchParams }: { searchParams: Promise<{ mes?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  if (session.role !== "admin") redirect("/");
  const { mes: mesParam } = await searchParams;
  const { anio, mes } = leerMes(mesParam);
  const clave = claveMes(anio, mes);
  const dias = diasDelMes(clave);
  const hoy = hoyRoma();
  const feriados = feriadosItalia(anio);

  const [workers, apps, ajustes] = await Promise.all([dbEnabled() ? listWorkers() : Promise.resolve([]), leerApps(clave, session.email), dbEnabled() ? listAjustesMes(clave).catch(() => [] as Ajuste[]) : Promise.resolve([] as Ajuste[])]);
  const fichas = workers.map((w) => ({ id: w.id, nombre: nombreCompleto(w), tieneFoto: w.tieneFoto }));
  // Lo corregido a mano en GMNL manda sobre lo que dice la app.
  const fila = (app: "express" | "salute", chofer: string, nombre: string, estados: Record<string, EstadoDia>): FilaAsistencia => {
    const f = fichaPorNombre(nombre, fichas, coincideNombre);
    const manual: FilaAsistencia["manual"] = {};
    for (const a of ajustes) {
      if (a.app !== app || a.chofer !== chofer || !(a.fecha in estados)) continue;
      manual[a.fecha] = { nota: a.nota, usuario: a.usuario, original: estados[a.fecha] };
      estados[a.fecha] = a.estado;
    }
    return { clave: `${app}${chofer}`, app, chofer, nombre: bonito(nombre), fichaId: f?.id ?? null, foto: f?.tieneFoto ? `/api/trabajadores/${f.id}/foto` : null, dias: estados, total: contar(Object.fromEntries(Object.entries(estados).filter(([d]) => d <= hoy))).trabajo, manual };
  };

  const filasExpress = (apps.express?.disponibilidad.choferes ?? []).map((c) =>
    fila("express", String(c.id), c.nombre, Object.fromEntries(dias.map((d) => [d, estadoExpress(c.dias[d])]))));
  const filasSalute = (apps.salute?.choferes ?? []).map((c) => {
    const porDia = new Map(c.dias.map((d) => [d.fecha, d]));
    return fila("salute", String(c.chofer_id), c.chofer, Object.fromEntries(dias.map((d) => [d, estadoSalute(porDia.get(d))])));
  });
  const orden = (a: FilaAsistencia, b: FilaAsistencia) => b.total - a.total || a.nombre.localeCompare(b.nombre, "es");
  filasExpress.sort(orden); filasSalute.sort(orden);
  const todas = [...filasExpress, ...filasSalute];
  const suma = (k: keyof ReturnType<typeof contar>) => todas.reduce((s, f) => s + contar(f.dias)[k], 0);

  return (
    <>
      <TrabajadoresTabs active="asistencia" />
      <main className="mod-pagina">
        <CabeceraModulo titulo="Asistencia" icono="reloj" subtitulo="Días trabajados, permisos y vacaciones de ONE DRIVER Express y One Driver Salute. Solo lectura."
          kpis={[
            { etiqueta: "Express trabajando este mes", valor: filasExpress.filter((f) => f.total > 0).length, nota: `${filasExpress.length} choferes`, tono: "cian" },
            { etiqueta: "Salute trabajando este mes", valor: filasSalute.filter((f) => f.total > 0).length, nota: `${filasSalute.length} choferes`, tono: "violeta" },
            { etiqueta: "Días trabajados (total)", valor: suma("trabajo"), tono: "verde" },
            { etiqueta: "Ausencias justificadas", valor: suma("justificada"), nota: `${suma("vacaciones")} de vacaciones`, tono: "ambar" },
            { etiqueta: "Corregidos a mano", valor: todas.reduce((s2, f) => s2 + Object.keys(f.manual).length, 0), tono: "indigo" },
          ]} />
        <MesNav ruta="/trabajadores/asistencia" anio={anio} mes={mes} />
        {apps.errorExpress && <p className="err">No se pudo leer ONE DRIVER Express: {apps.errorExpress}.</p>}
        {apps.errorSalute && <p className="err">No se pudo leer One Driver Salute: {apps.errorSalute}.</p>}
        <AsistenciaTabla dias={dias} hoy={hoy} feriados={[...feriados]} secciones={[
          { id: "express", titulo: "ONE DRIVER Express", tono: "t-tras", filas: filasExpress },
          { id: "salute", titulo: "One Driver Salute", tono: "t-farm", filas: filasSalute },
        ]} />
        <p className="muted mod-pie">Datos de {nombreMes(mes)} {anio} leídos ahora mismo de cada app. Las correcciones a mano solo se guardan en GMNL (quedan en Actividad).</p>
      </main>
    </>
  );
}
