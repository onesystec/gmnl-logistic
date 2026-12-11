import { createHash } from "node:crypto";
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

// La base de datos es opcional: sin DATABASE_URL la app sigue funcionando con USERS_JSON y sin historial.
export const dbEnabled = () => Boolean(process.env.DATABASE_URL);

type Sql = NeonQueryFunction<false, false>;
let client: Sql | null = null;
export const sql = (): Sql => (client ??= neon(process.env.DATABASE_URL as string));

let ready: Promise<void> | null = null;

// Crea las tablas (y columnas) que falten. Es seguro repetirlo.
async function crearTodo(db: Sql): Promise<void> {
  await db`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL CHECK (role IN ('admin', 'oficina', 'lectura')),
      password_hash TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS activo BOOLEAN NOT NULL DEFAULT true`;
  await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT false`;
  await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS nombre TEXT`;
  await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS apellidos TEXT`;
  await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS telefono TEXT`;
  await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS cargo TEXT`;
  await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS idioma TEXT`;
  await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar TEXT`;
  await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS modo TEXT`;
  await db`ALTER TABLE users ADD COLUMN IF NOT EXISTS tema TEXT`;
  await db`
    CREATE TABLE IF NOT EXISTS workers (
      id SERIAL PRIMARY KEY,
      nombre TEXT NOT NULL,
      apellidos TEXT,
      puesto TEXT NOT NULL CHECK (puesto IN ('chofer', 'oficina', 'almacen', 'administrador')),
      telefono TEXT,
      email TEXT UNIQUE,
      activo BOOLEAN NOT NULL DEFAULT true,
      vehiculo_habitual TEXT,
      notas TEXT,
      trasporti_id TEXT UNIQUE,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await db`
    CREATE TABLE IF NOT EXISTS eventos (
      id BIGSERIAL PRIMARY KEY,
      evento_id TEXT NOT NULL,
      app TEXT NOT NULL,
      entidad TEXT NOT NULL,
      entidad_id TEXT NOT NULL,
      accion TEXT NOT NULL CHECK (accion IN ('crear', 'editar', 'borrar')),
      usuario TEXT,
      fecha TIMESTAMPTZ NOT NULL,
      recibido_en TIMESTAMPTZ NOT NULL DEFAULT now(),
      antes JSONB,
      despues JSONB,
      detalles JSONB,
      UNIQUE (app, evento_id)
    )`;
  await db`
    CREATE TABLE IF NOT EXISTS actividad_vista (
      email TEXT PRIMARY KEY,
      last_id BIGINT NOT NULL DEFAULT 0
    )`;
  await db`
    CREATE TABLE IF NOT EXISTS reglas_propagacion (
      id SERIAL PRIMARY KEY,
      entidad TEXT NOT NULL,
      origen TEXT NOT NULL,
      destino TEXT NOT NULL,
      activa BOOLEAN NOT NULL DEFAULT true,
      UNIQUE (entidad, origen, destino)
    )`;
  await db`
    CREATE TABLE IF NOT EXISTS propagacion_cola (
      id BIGSERIAL PRIMARY KEY,
      evento_pk BIGINT NOT NULL REFERENCES eventos(id) ON DELETE CASCADE,
      regla_id INTEGER,
      destino TEXT NOT NULL,
      estado TEXT NOT NULL CHECK (estado IN ('pendiente', 'ok', 'fallo', 'conflicto', 'apagado')),
      intentos INTEGER NOT NULL DEFAULT 0,
      proximo_intento TIMESTAMPTZ NOT NULL DEFAULT now(),
      ultimo_error TEXT,
      creado TIMESTAMPTZ NOT NULL DEFAULT now(),
      enviado TIMESTAMPTZ
    )`;
  await db`CREATE INDEX IF NOT EXISTS propagacion_pend ON propagacion_cola (estado, proximo_intento)`;
  await db`
    CREATE TABLE IF NOT EXISTS verificacion_revisadas (
      id TEXT PRIMARY KEY,
      revisado_por TEXT NOT NULL,
      revisado_en TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await db`CREATE INDEX IF NOT EXISTS eventos_app_fecha ON eventos (app, fecha DESC)`;
  await db`CREATE INDEX IF NOT EXISTS eventos_entidad ON eventos (entidad, entidad_id)`;
  await db`CREATE INDEX IF NOT EXISTS eventos_usuario ON eventos (usuario)`;
  await db`CREATE INDEX IF NOT EXISTS eventos_fecha ON eventos (fecha DESC)`;
  await db`
    CREATE TABLE IF NOT EXISTS vehicles (
      id SERIAL PRIMARY KEY,
      targa TEXT NOT NULL UNIQUE,
      marca TEXT,
      modelo TEXT,
      activo BOOLEAN NOT NULL DEFAULT true,
      tipo TEXT,
      anio INTEGER,
      combustible TEXT,
      vin TEXT,
      chofer_habitual TEXT,
      km_registrados INTEGER,
      proximo_service_km INTEGER,
      notas TEXT,
      created_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`;
  await db`ALTER TABLE workers ADD COLUMN IF NOT EXISTS documento TEXT`;
  await db`ALTER TABLE workers ADD COLUMN IF NOT EXISTS area TEXT`;
  await db`ALTER TABLE workers ADD COLUMN IF NOT EXISTS cargo TEXT`;
  await db`ALTER TABLE workers ADD COLUMN IF NOT EXISTS empresa TEXT`;
  await db`ALTER TABLE workers ADD COLUMN IF NOT EXISTS foto TEXT`;
  await db`ALTER TABLE workers ADD COLUMN IF NOT EXISTS fecha_nacimiento DATE`;
  await db`ALTER TABLE workers ADD COLUMN IF NOT EXISTS lugar_nacimiento TEXT`;
  await db`ALTER TABLE workers ADD COLUMN IF NOT EXISTS nacionalidad TEXT`;
  await db`ALTER TABLE workers ADD COLUMN IF NOT EXISTS direccion TEXT`;
  await db`
    CREATE TABLE IF NOT EXISTS worker_docs (
      worker_id INTEGER NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
      tipo TEXT NOT NULL,
      vence DATE,
      numero TEXT,
      inicio DATE,
      autoridad TEXT,
      archivo TEXT,
      nombre_original TEXT,
      PRIMARY KEY (worker_id, tipo)
    )`;
  await db`ALTER TABLE worker_docs ADD COLUMN IF NOT EXISTS miniatura TEXT`;
  await db`
    CREATE TABLE IF NOT EXISTS worker_docs_historial (
      id SERIAL PRIMARY KEY,
      worker_id INTEGER NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
      tipo TEXT NOT NULL,
      vence DATE,
      numero TEXT,
      inicio DATE,
      autoridad TEXT,
      archivo TEXT,
      nombre_original TEXT,
      archivado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
      archivado_por TEXT
    )`;
  await db`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS gps_provider TEXT`;
  await db`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS codigo TEXT`;
  await db`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS empresa TEXT`;
  await db`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS estado TEXT`;
  await db`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS estado_nota TEXT`;
  await db`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS fecha_compra DATE`;
  await db`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS placa_pendiente BOOLEAN NOT NULL DEFAULT false`;
  await db`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS km_base INTEGER`;
  await db`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS km_base_desde DATE`;
  await db`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS foto TEXT`;
  await db`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS titular TEXT`;
  await db`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS compania_seguro TEXT`;
  await db`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS estado_cobertura TEXT`;
  await db`ALTER TABLE vehicles ADD COLUMN IF NOT EXISTS categoria_consumo TEXT`; // auto_furgoncino | h1_l1 | h2_l2 | casonato (ver lib/vehicles.ts)
  await db`
    CREATE TABLE IF NOT EXISTS vehiculo_km (
      targa TEXT NOT NULL,
      dia DATE NOT NULL,
      km NUMERIC(10, 2) NOT NULL,
      horas NUMERIC(8, 2),
      viajes INTEGER,
      fuente TEXT NOT NULL,
      prueba BOOLEAN NOT NULL DEFAULT false,
      actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (targa, dia, fuente)
    )`;
  await db`CREATE INDEX IF NOT EXISTS vehiculo_km_dia ON vehiculo_km (dia)`;
  await db`
    CREATE TABLE IF NOT EXISTS vehiculo_apps (
      vehicle_id INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
      app TEXT NOT NULL,
      ver BOOLEAN NOT NULL DEFAULT false,
      editar BOOLEAN NOT NULL DEFAULT false,
      PRIMARY KEY (vehicle_id, app)
    )`;
  await db`
    CREATE TABLE IF NOT EXISTS app_ultima_comunicacion (
      app TEXT PRIMARY KEY,
      visto TIMESTAMPTZ NOT NULL DEFAULT now(),
      endpoint TEXT
    )`;
  await db`
    CREATE TABLE IF NOT EXISTS trabajador_apps (
      worker_id INTEGER NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
      app TEXT NOT NULL,
      nivel TEXT NOT NULL CHECK (nivel IN ('ver', 'editar', 'admin')),
      PRIMARY KEY (worker_id, app)
    )`;
  await db`
    CREATE TABLE IF NOT EXISTS plantillas_permisos (
      id TEXT PRIMARY KEY,
      nombre TEXT NOT NULL,
      rol TEXT NOT NULL CHECK (rol IN ('admin', 'oficina', 'lectura')),
      apps JSONB NOT NULL DEFAULT '{}'::jsonb
    )`;
  await db`
    CREATE TABLE IF NOT EXISTS vinculos_externos (
      entidad TEXT NOT NULL CHECK (entidad IN ('trabajador', 'vehiculo')),
      app TEXT NOT NULL,
      externo_id TEXT NOT NULL,
      local_id INTEGER NOT NULL,
      motivo TEXT,
      creado_por TEXT,
      creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
      PRIMARY KEY (entidad, app, externo_id)
    )`;
  await db`CREATE UNIQUE INDEX IF NOT EXISTS vinculos_local ON vinculos_externos (entidad, app, local_id)`;
  await db`
    CREATE TABLE IF NOT EXISTS por_revisar (
      id SERIAL PRIMARY KEY,
      entidad TEXT NOT NULL CHECK (entidad IN ('trabajador', 'vehiculo')),
      app TEXT NOT NULL,
      externo_id TEXT NOT NULL,
      datos JSONB NOT NULL,
      candidatos JSONB NOT NULL DEFAULT '[]'::jsonb,
      motivo TEXT,
      estado TEXT NOT NULL DEFAULT 'pendiente',
      resolucion TEXT,
      creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
      resuelto_por TEXT,
      resuelto_en TIMESTAMPTZ,
      UNIQUE (entidad, app, externo_id)
    )`;
  await db`
    CREATE TABLE IF NOT EXISTS vehicle_docs (
      vehicle_id INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
      tipo TEXT NOT NULL,
      vence DATE,
      numero TEXT,
      PRIMARY KEY (vehicle_id, tipo)
    )`;
  await db`ALTER TABLE vehicle_docs ADD COLUMN IF NOT EXISTS inicio DATE`;
  await db`ALTER TABLE vehicle_docs ADD COLUMN IF NOT EXISTS archivo TEXT`;
  await db`ALTER TABLE vehicle_docs ADD COLUMN IF NOT EXISTS nombre_original TEXT`;
  await db`ALTER TABLE vehicle_docs ADD COLUMN IF NOT EXISTS miniatura TEXT`;
  await db`
    CREATE TABLE IF NOT EXISTS vehicle_docs_historial (
      id SERIAL PRIMARY KEY,
      vehicle_id INTEGER NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
      tipo TEXT NOT NULL,
      vence DATE,
      numero TEXT,
      inicio DATE,
      archivo TEXT,
      nombre_original TEXT,
      archivado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
      archivado_por TEXT
    )`;
  // Contraseña inicial de una persona para una app (hoy ONE DRIVER Express). Solo el hash bcrypt: la app lo copia tal cual.
  // version sube cada vez que GMNL crea una contraseña nueva; la app la aplica una sola vez por versión.
  await db`
    CREATE TABLE IF NOT EXISTS trabajador_claves (
      worker_id INTEGER NOT NULL REFERENCES workers(id) ON DELETE CASCADE,
      app TEXT NOT NULL,
      hash TEXT NOT NULL,
      version INTEGER NOT NULL DEFAULT 1,
      creado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
      creado_por TEXT,
      PRIMARY KEY (worker_id, app)
    )`;
  // Ajustes generales del hub (clave -> valor). Ej.: personal_manda_trasporti = "1" (GMNL manda en el personal de Express).
  await db`
    CREATE TABLE IF NOT EXISTS ajustes (
      clave TEXT PRIMARY KEY,
      valor TEXT,
      actualizado_en TIMESTAMPTZ NOT NULL DEFAULT now(),
      actualizado_por TEXT
    )`;
}

// Versión del esquema = huella del texto de crearTodo: si cambia una tabla o columna, cambia sola.
const VERSION = createHash("sha1").update(crearTodo.toString()).digest("hex").slice(0, 16);

// Si el esquema ya está al día (una sola consulta), no se repite todo el trabajo en cada arranque en frío.
export function ensureSchema(): Promise<void> {
  ready ??= (async () => {
    const db = sql();
    try {
      const rows = (await db`SELECT v FROM schema_meta WHERE id = 1`) as { v: string }[];
      if (rows[0]?.v === VERSION) return;
    } catch {
      /* la tabla de versión aún no existe: se crea todo */
    }
    await crearTodo(db);
    await db`CREATE TABLE IF NOT EXISTS schema_meta (id INTEGER PRIMARY KEY, v TEXT NOT NULL)`;
    await db`INSERT INTO schema_meta (id, v) VALUES (1, ${VERSION}) ON CONFLICT (id) DO UPDATE SET v = EXCLUDED.v`;
  })().catch((e) => {
    ready = null; // si falla, se reintenta en la siguiente petición
    throw e;
  });
  return ready;
}
