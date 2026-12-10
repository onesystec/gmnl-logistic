import { ensureSchema, sql } from "./db";
import type { EstadoDia } from "./asistencia";

// Correcciones a mano de la asistencia (Trabajadores → Asistencia). Se guardan solo en GMNL: no cambian Express ni Salute.
// Una por app, chofer (su id en esa app) y día; manda sobre lo que diga la app.
export type AppAsistencia = "express" | "salute";
export type Ajuste = { app: AppAsistencia; chofer: string; fecha: string; estado: Exclude<EstadoDia, null>; nota: string | null; usuario: string; actualizado: string };
export const ESTADOS_MANUALES = ["trabajo", "falta", "justificada", "vacaciones", "descanso"] as const;

let lista: Promise<void> | null = null;
async function tabla(): Promise<void> {
  await ensureSchema();
  lista ??= sql()`
    CREATE TABLE IF NOT EXISTS asistencia_ajustes (
      app TEXT NOT NULL, chofer TEXT NOT NULL, fecha DATE NOT NULL,
      estado TEXT NOT NULL, nota TEXT, usuario TEXT NOT NULL, actualizado TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (app, chofer, fecha)
    )`.then(() => undefined).catch((e) => { lista = null; throw e; });
  return lista;
}

export async function listAjustesMes(mes: string): Promise<Ajuste[]> {
  await tabla();
  const desde = `${mes}-01`;
  const r = (await sql()`SELECT app, chofer, fecha::text AS fecha, estado, nota, usuario, actualizado::text AS actualizado FROM asistencia_ajustes
    WHERE fecha >= ${desde}::date AND fecha < (${desde}::date + INTERVAL '1 month')`) as Ajuste[];
  return r;
}

export async function guardarAjuste(a: Omit<Ajuste, "actualizado">): Promise<void> {
  await tabla();
  await sql()`INSERT INTO asistencia_ajustes (app, chofer, fecha, estado, nota, usuario) VALUES (${a.app}, ${a.chofer}, ${a.fecha}::date, ${a.estado}, ${a.nota}, ${a.usuario})
    ON CONFLICT (app, chofer, fecha) DO UPDATE SET estado = EXCLUDED.estado, nota = EXCLUDED.nota, usuario = EXCLUDED.usuario, actualizado = now()`;
}

export async function borrarAjuste(app: AppAsistencia, chofer: string, fecha: string): Promise<void> {
  await tabla();
  await sql()`DELETE FROM asistencia_ajustes WHERE app = ${app} AND chofer = ${chofer} AND fecha = ${fecha}::date`;
}
