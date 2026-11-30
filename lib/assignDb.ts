import { audit } from "./auditDb";
import { ensureSchema, sql } from "./db";
import { HUB_APPS, isHubApp, matrizResumen, matrizVacia, normalizarPermiso, type Matriz } from "./hubApps";
import type { EventApp } from "./events";

type AsigRow = { vehicle_id: number; app: string; ver: boolean; editar: boolean };

export async function listAssignments(): Promise<Map<number, Matriz>> {
  await ensureSchema();
  const rows = (await sql()`SELECT vehicle_id, app, ver, editar FROM vehiculo_apps`) as AsigRow[];
  const out = new Map<number, Matriz>();
  for (const r of rows) {
    if (!isHubApp(r.app)) continue;
    const m = out.get(r.vehicle_id) ?? matrizVacia();
    m[r.app] = { ver: r.ver, editar: r.editar };
    out.set(r.vehicle_id, m);
  }
  return out;
}

export async function getAssignment(vehicleId: number): Promise<Matriz> {
  return (await listAssignments()).get(vehicleId) ?? matrizVacia();
}

// Guarda la matriz vehículo × app × permiso y el proveedor GPS. Registra el cambio en la actividad (quién, antes y después).
export async function saveAssignment(
  vehicleId: number, targa: string, matriz: Matriz, gpsProvider: string | null, actor: string, gpsAntes: string | null,
): Promise<void> {
  const antes = await getAssignment(vehicleId);
  const db = sql();
  for (const a of HUB_APPS) {
    const p = normalizarPermiso(matriz[a.id]);
    if (!p.ver && !p.editar) {
      await db`DELETE FROM vehiculo_apps WHERE vehicle_id = ${vehicleId} AND app = ${a.id}`;
    } else {
      await db`
        INSERT INTO vehiculo_apps (vehicle_id, app, ver, editar) VALUES (${vehicleId}, ${a.id}, ${p.ver}, ${p.editar})
        ON CONFLICT (vehicle_id, app) DO UPDATE SET ver = EXCLUDED.ver, editar = EXCLUDED.editar`;
    }
  }
  await db`UPDATE vehicles SET gps_provider = ${gpsProvider} WHERE id = ${vehicleId}`;
  const a = { ...matrizResumen(antes), gps: gpsAntes ?? "automático" };
  const d = { ...matrizResumen(matriz), gps: gpsProvider ?? "automático" };
  if (JSON.stringify(a) !== JSON.stringify(d)) {
    await audit({ usuario: actor, entidad: "asignacion_vehiculo", entidadId: targa, accion: "editar", antes: a, despues: d });
  }
}

// Matrículas de los vehículos activos y visibles para una app.
export async function allowedTargas(app: EventApp): Promise<Set<string>> {
  await ensureSchema();
  const rows = (await sql()`
    SELECT v.targa FROM vehiculo_apps a JOIN vehicles v ON v.id = a.vehicle_id
    WHERE a.app = ${app} AND a.ver AND v.activo`) as { targa: string }[];
  return new Set(rows.map((r) => r.targa));
}

// Proveedor GPS elegido por vehículo (matrícula -> proveedor), para dárselo a mergePositions.
export async function gpsPreferences(): Promise<Map<string, string>> {
  await ensureSchema();
  const rows = (await sql()`SELECT targa, gps_provider FROM vehicles WHERE gps_provider IS NOT NULL`) as { targa: string; gps_provider: string }[];
  return new Map(rows.map((r) => [r.targa, r.gps_provider]));
}

// Anota que una app habló con el hub (para el estado de conexión). No debe romper la respuesta.
export async function touchApp(app: EventApp, endpoint: string): Promise<void> {
  try {
    await ensureSchema();
    await sql()`
      INSERT INTO app_ultima_comunicacion (app, visto, endpoint) VALUES (${app}, now(), ${endpoint})
      ON CONFLICT (app) DO UPDATE SET visto = now(), endpoint = EXCLUDED.endpoint`;
  } catch {
    /* sin importancia */
  }
}

// Última vez que cada app habló con el hub: una consulta suya o un evento que mandó. app -> ISO.
export async function ultimasComunicaciones(): Promise<Map<string, string>> {
  await ensureSchema();
  const db = sql();
  const a = (await db`SELECT app, visto FROM app_ultima_comunicacion`) as { app: string; visto: string | Date }[];
  const e = (await db`SELECT app, max(recibido_en) AS visto FROM eventos GROUP BY app`) as { app: string; visto: string | Date }[];
  const out = new Map<string, string>();
  for (const r of [...a, ...e]) {
    const iso = new Date(r.visto).toISOString();
    if (!out.has(r.app) || out.get(r.app)! < iso) out.set(r.app, iso);
  }
  return out;
}
