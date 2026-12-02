import { audit } from "./auditDb";
import { ensureSchema, sql } from "./db";
import { HUB_APPS, isHubApp } from "./hubApps";
import { appsResumen, isNivel, PLANTILLAS_INICIALES, sanitizarApps, type AppsAcceso, type Plantilla } from "./permisos";
import type { Role } from "./auth";
import type { EventApp } from "./events";

// Las plantillas iniciales se crean la primera vez; lo que se edite después se respeta.
async function sembrarPlantillas() {
  const db = sql();
  const hay = (await db`SELECT 1 FROM plantillas_permisos LIMIT 1`) as unknown[];
  if (hay.length > 0) return;
  for (const p of PLANTILLAS_INICIALES) {
    await db`INSERT INTO plantillas_permisos (id, nombre, rol, apps) VALUES (${p.id}, ${p.nombre}, ${p.rol}, ${JSON.stringify(p.apps)}::jsonb) ON CONFLICT (id) DO NOTHING`;
  }
}

type PRow = { id: string; nombre: string; rol: Role; apps: unknown };
const toPlantilla = (r: PRow): Plantilla => ({ id: r.id, nombre: r.nombre, rol: r.rol, apps: sanitizarApps(r.apps) });

export async function listPlantillas(): Promise<Plantilla[]> {
  await ensureSchema();
  await sembrarPlantillas();
  return ((await sql()`SELECT id, nombre, rol, apps FROM plantillas_permisos ORDER BY nombre`) as PRow[]).map(toPlantilla);
}

export async function getPlantilla(id: string): Promise<Plantilla | null> {
  return (await listPlantillas()).find((p) => p.id === id) ?? null;
}

export async function savePlantilla(id: string, rol: Role, apps: AppsAcceso, actor: string): Promise<void> {
  const antes = await getPlantilla(id);
  await sql()`UPDATE plantillas_permisos SET rol = ${rol}, apps = ${JSON.stringify(apps)}::jsonb WHERE id = ${id}`;
  await audit({
    usuario: actor, entidad: "plantilla_permisos", entidadId: id, accion: "editar",
    antes: antes ? { rol: antes.rol, ...appsResumen(antes.apps) } : null, despues: { rol, ...appsResumen(apps) },
  });
}

export async function getWorkerApps(workerId: number): Promise<AppsAcceso> {
  await ensureSchema();
  const rows = (await sql()`SELECT app, nivel FROM trabajador_apps WHERE worker_id = ${workerId}`) as { app: string; nivel: string }[];
  const out: AppsAcceso = {};
  for (const r of rows) if (isHubApp(r.app) && isNivel(r.nivel)) out[r.app] = r.nivel;
  return out;
}

// Guarda a qué apps tiene acceso un trabajador y con qué nivel. Registra el cambio (quién, antes y después).
export async function saveWorkerApps(workerId: number, nombre: string, apps: AppsAcceso, actor: string): Promise<void> {
  const antes = await getWorkerApps(workerId);
  const db = sql();
  for (const a of HUB_APPS) {
    const n = apps[a.id];
    if (!n) await db`DELETE FROM trabajador_apps WHERE worker_id = ${workerId} AND app = ${a.id}`;
    else await db`
      INSERT INTO trabajador_apps (worker_id, app, nivel) VALUES (${workerId}, ${a.id}, ${n})
      ON CONFLICT (worker_id, app) DO UPDATE SET nivel = EXCLUDED.nivel`;
  }
  const a = appsResumen(antes);
  const d = appsResumen(apps);
  if (JSON.stringify(a) !== JSON.stringify(d)) {
    await audit({ usuario: actor, entidad: "acceso_trabajador", entidadId: nombre, accion: "editar", antes: a, despues: d });
  }
}

export type WorkerForApp = {
  id: number; nombre: string; apellidos: string | null; puesto: string; telefono: string | null; email: string | null;
  vehiculoHabitual: string | null; nivel: string;
  idExterno: string | null; // id de esa persona dentro de la app, si ya está enlazada (no se envían documentos ni números personales)
};

// Trabajadores activos con acceso a una app, para que esa app los consulte.
export async function workersForApp(app: EventApp): Promise<WorkerForApp[]> {
  await ensureSchema();
  const rows = (await sql()`
    SELECT w.id, w.nombre, w.apellidos, w.puesto, w.telefono, w.email, w.vehiculo_habitual, a.nivel, v.externo_id
    FROM trabajador_apps a JOIN workers w ON w.id = a.worker_id
    LEFT JOIN vinculos_externos v ON v.entidad = 'trabajador' AND v.app = a.app AND v.local_id = w.id
    WHERE a.app = ${app} AND w.activo ORDER BY w.nombre, w.apellidos`) as {
    id: number; nombre: string; apellidos: string | null; puesto: string; telefono: string | null; email: string | null;
    vehiculo_habitual: string | null; nivel: string; externo_id: string | null;
  }[];
  return rows.map((r) => ({
    id: r.id, nombre: r.nombre, apellidos: r.apellidos, puesto: r.puesto, telefono: r.telefono, email: r.email,
    vehiculoHabitual: r.vehiculo_habitual, nivel: r.nivel, idExterno: r.externo_id,
  }));
}
