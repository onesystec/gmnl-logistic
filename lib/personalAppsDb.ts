import bcrypt from "bcryptjs";
import { audit } from "./auditDb";
import { ensureSchema, sql } from "./db";
import { ajusteManda, completarVacios, documentosPersona, elegirCoincidencia, nivelDeCargo, puestoDeCargo, type AppPersonal, type Candidato, type DocPersonaApp, type DocPersonaRow, type PersonaApp } from "./personalApps";
import { nombreCompleto } from "./workers";

// ---- Ajustes ----
export async function getAjuste(clave: string): Promise<string | null> {
  await ensureSchema();
  return ((await sql()`SELECT valor FROM ajustes WHERE clave = ${clave}`) as { valor: string | null }[])[0]?.valor ?? null;
}
export async function setAjuste(clave: string, valor: string | null, actor: string): Promise<void> {
  await ensureSchema();
  await sql()`INSERT INTO ajustes (clave, valor, actualizado_por) VALUES (${clave}, ${valor}, ${actor})
    ON CONFLICT (clave) DO UPDATE SET valor = EXCLUDED.valor, actualizado_en = now(), actualizado_por = EXCLUDED.actualizado_por`;
}
export const personalManda = async (app: AppPersonal) => (await getAjuste(ajusteManda(app))) === "1";

// ---- Lista completa del personal para una app ----
export type PersonaParaApp = {
  id: number; nombre: string; apellidos: string | null; puesto: string; telefono: string | null; email: string | null;
  fechaNacimiento: string | null; direccion: string | null;
  activo: boolean; // false = inactivo en GMNL o sin acceso a esta app (la app lo desactiva, nunca lo borra)
  nivel: string | null; idExterno: string | null;
  documentos: Record<string, DocPersonaApp>; foto: { firma: string; mime: string; bytes: number } | null;
  clave: { version: number; hash: string } | null;
};

// Las personas con acceso a la app y las que alguna vez se enlazaron con ella (para que la app desactive a quien ya no está).
export async function personalParaApp(app: AppPersonal): Promise<PersonaParaApp[]> {
  await ensureSchema();
  const db = sql();
  const rows = (await db`
    SELECT w.id, w.nombre, w.apellidos, w.puesto, w.telefono, w.email, w.fecha_nacimiento::text AS fecha_nacimiento, w.direccion, w.activo,
      a.nivel, v.externo_id, c.version AS clave_version, c.hash AS clave_hash,
      CASE WHEN w.foto IS NULL THEN NULL ELSE md5(w.foto) END AS foto_firma,
      CASE WHEN w.foto IS NULL THEN NULL ELSE split_part(substr(w.foto, 6), ';', 1) END AS foto_mime,
      coalesce(length(w.foto), 0) AS foto_bytes
    FROM workers w
    LEFT JOIN trabajador_apps a ON a.worker_id = w.id AND a.app = ${app}
    LEFT JOIN vinculos_externos v ON v.entidad = 'trabajador' AND v.app = ${app} AND v.local_id = w.id
    LEFT JOIN trabajador_claves c ON c.worker_id = w.id AND c.app = ${app}
    WHERE a.worker_id IS NOT NULL OR v.local_id IS NOT NULL
    ORDER BY w.nombre, w.apellidos`) as {
    id: number; nombre: string; apellidos: string | null; puesto: string; telefono: string | null; email: string | null; fecha_nacimiento: string | null;
    direccion: string | null; activo: boolean; nivel: string | null; externo_id: string | null; clave_version: number | null; clave_hash: string | null;
    foto_firma: string | null; foto_mime: string | null; foto_bytes: number;
  }[];
  const ids = rows.map((r) => r.id);
  const docs = ids.length ? (await db`
    SELECT worker_id, tipo, md5(archivo) AS firma, split_part(substr(archivo, 6), ';', 1) AS mime, length(archivo) AS bytes, nombre_original, vence::text AS vence
    FROM worker_docs WHERE archivo IS NOT NULL AND worker_id = ANY(${ids}::int[])`) as DocPersonaRow[] : [];
  return rows.map((r) => ({
    id: r.id, nombre: r.nombre, apellidos: r.apellidos, puesto: r.puesto, telefono: r.telefono, email: r.email,
    fechaNacimiento: r.fecha_nacimiento, direccion: r.direccion, activo: r.activo && r.nivel != null, nivel: r.nivel, idExterno: r.externo_id,
    documentos: documentosPersona(docs, r.id),
    foto: r.foto_firma && r.foto_mime ? { firma: r.foto_firma, mime: r.foto_mime, bytes: Number(r.foto_bytes) } : null,
    clave: r.clave_hash && r.clave_version ? { version: r.clave_version, hash: r.clave_hash } : null,
  }));
}

// ¿Esta persona está en la app (con acceso o enlazada)? Para los archivos que la app baja o sube.
export async function personaEnApp(workerId: number, app: AppPersonal): Promise<boolean> {
  await ensureSchema();
  const r = (await sql()`
    SELECT 1 FROM workers w WHERE w.id = ${workerId} AND (
      EXISTS (SELECT 1 FROM trabajador_apps a WHERE a.worker_id = w.id AND a.app = ${app})
      OR EXISTS (SELECT 1 FROM vinculos_externos v WHERE v.entidad = 'trabajador' AND v.app = ${app} AND v.local_id = w.id))`) as unknown[];
  return r.length > 0;
}

// ¿Hay que avisar a la app cuando cambia esta persona?
export async function appsDePersona(workerId: number): Promise<AppPersonal[]> {
  return (await personaEnApp(workerId, "trasporti")) ? ["trasporti"] : [];
}

// ---- Contraseña inicial para una app ----
// Guarda el hash bcrypt (lo que la app usa) y sube la versión. La contraseña en claro no se guarda en ningún sitio.
export async function guardarClaveApp(workerId: number, app: AppPersonal, clave: string, actor: string): Promise<number> {
  await ensureSchema();
  const hash = await bcrypt.hash(clave, 12);
  const r = (await sql()`
    INSERT INTO trabajador_claves (worker_id, app, hash, version, creado_por) VALUES (${workerId}, ${app}, ${hash}, 1, ${actor})
    ON CONFLICT (worker_id, app) DO UPDATE SET hash = EXCLUDED.hash, version = trabajador_claves.version + 1, creado_en = now(), creado_por = EXCLUDED.creado_por
    RETURNING version`) as { version: number }[];
  return r[0].version;
}

export async function estadoClaveApp(workerId: number, app: AppPersonal): Promise<{ version: number; creadoEn: string; creadoPor: string | null } | null> {
  await ensureSchema();
  const r = (await sql()`SELECT version, creado_en::text AS en, creado_por FROM trabajador_claves WHERE worker_id = ${workerId} AND app = ${app}`) as { version: number; en: string; creado_por: string | null }[];
  return r[0] ? { version: r[0].version, creadoEn: r[0].en.slice(0, 16).replace("T", " "), creadoPor: r[0].creado_por } : null;
}

export async function vinculoApp(workerId: number, app: AppPersonal): Promise<string | null> {
  await ensureSchema();
  return ((await sql()`SELECT externo_id FROM vinculos_externos WHERE entidad = 'trabajador' AND app = ${app} AND local_id = ${workerId}`) as { externo_id: string }[])[0]?.externo_id ?? null;
}

// Correos a los que se puede avisar de una contraseña nueva: administración y oficina activas con correo.
export async function correosResponsables(): Promise<{ email: string; nombre: string }[]> {
  await ensureSchema();
  const r = (await sql()`SELECT nombre, apellidos, email FROM workers WHERE activo AND email IS NOT NULL AND puesto IN ('administrador', 'oficina') ORDER BY nombre, apellidos`) as { nombre: string; apellidos: string | null; email: string }[];
  return r.map((x) => ({ email: x.email.toLowerCase(), nombre: nombreCompleto(x) }));
}

// ---- Carga inicial desde la app ----
export type ResultadoCarga = { id: number; creado: boolean; por: string; completados: string[] };

export async function cargaInicialPersona(app: AppPersonal, p: PersonaApp): Promise<ResultadoCarga> {
  await ensureSchema();
  const db = sql();
  const actor = `carga inicial desde ${app === "trasporti" ? "ONE DRIVER Express" : app}`;
  const cands = (await db`
    SELECT w.id, w.nombre, w.apellidos, w.email, w.trasporti_id, v.externo_id
    FROM workers w LEFT JOIN vinculos_externos v ON v.entidad = 'trabajador' AND v.app = ${app} AND v.local_id = w.id`) as
    { id: number; nombre: string; apellidos: string | null; email: string | null; trasporti_id: string | null; externo_id: string | null }[];
  const candidatos: Candidato[] = cands.map((c) => ({ id: c.id, nombre: c.nombre, apellidos: c.apellidos, email: c.email, trasportiId: c.trasporti_id, vinculoExterno: c.externo_id }));
  const m = elegirCoincidencia(p, candidatos, app);
  // El correo solo se usa si nadie más en GMNL lo tiene.
  const correoLibre = p.email ? !cands.some((c) => c.email?.toLowerCase() === p.email && c.id !== m?.id) : false;
  const pp: PersonaApp = { ...p, email: correoLibre ? p.email : null };

  let id: number;
  let creado = false;
  let completados: string[] = [];
  if (!m) {
    const r = (await db`
      INSERT INTO workers (nombre, apellidos, puesto, telefono, email, activo, fecha_nacimiento, direccion)
      VALUES (${pp.nombre}, ${pp.apellido}, ${puestoDeCargo(p.cargo)}, ${pp.telefono}, ${pp.email}, true, ${pp.fechaNacimiento}::date, ${pp.direccion})
      RETURNING id`) as { id: number }[];
    id = r[0].id;
    creado = true;
  } else {
    id = m.id;
    const w = (await db`SELECT nombre, apellidos, telefono, email, fecha_nacimiento::text AS fn, direccion, activo FROM workers WHERE id = ${id}`) as
      { nombre: string; apellidos: string | null; telefono: string | null; email: string | null; fn: string | null; direccion: string | null; activo: boolean }[];
    const c = completarVacios({ nombre: w[0].nombre, apellidos: w[0].apellidos, telefono: w[0].telefono, email: w[0].email, fechaNacimiento: w[0].fn, direccion: w[0].direccion }, pp);
    if (c.nombre !== undefined) await db`UPDATE workers SET nombre = ${c.nombre} WHERE id = ${id}`;
    if (c.apellidos !== undefined) await db`UPDATE workers SET apellidos = ${c.apellidos} WHERE id = ${id}`;
    if (c.telefono !== undefined) await db`UPDATE workers SET telefono = ${c.telefono} WHERE id = ${id}`;
    if (c.email !== undefined) await db`UPDATE workers SET email = ${c.email} WHERE id = ${id}`;
    if (c.fechaNacimiento !== undefined) await db`UPDATE workers SET fecha_nacimiento = ${c.fechaNacimiento}::date WHERE id = ${id}`;
    if (c.direccion !== undefined) await db`UPDATE workers SET direccion = ${c.direccion} WHERE id = ${id}`;
    completados = Object.keys(c);
    // Está activo en la app: si en GMNL estaba inactivo, se reactiva (si no, la app lo desactivaría en la siguiente sincronización).
    if (!w[0].activo) { await db`UPDATE workers SET activo = true WHERE id = ${id}`; completados.push("activo"); }
  }
  await db`INSERT INTO trabajador_apps (worker_id, app, nivel) VALUES (${id}, ${app}, ${nivelDeCargo(p.cargo)}) ON CONFLICT (worker_id, app) DO NOTHING`;
  await db`
    INSERT INTO vinculos_externos (entidad, app, externo_id, local_id, motivo, creado_por)
    VALUES ('trabajador', ${app}, ${p.externoId}, ${id}, ${m ? `carga inicial (por ${m.por})` : "carga inicial (ficha nueva)"}, ${actor})
    ON CONFLICT (entidad, app, externo_id) DO NOTHING`;
  const nombre = [p.nombre, p.apellido].filter(Boolean).join(" ");
  if (creado || completados.length) {
    await audit({
      usuario: actor, entidad: "trabajador", entidadId: nombre, accion: creado ? "crear" : "editar",
      despues: creado ? { ficha: "nueva", puesto: puestoDeCargo(p.cargo) } : Object.fromEntries(completados.map((k) => [k, k === "direccion" || k === "telefono" ? "completado" : "completado desde la app"])),
      detalles: { origen: actor, enlazado_por: m?.por ?? "ficha nueva" },
    });
  }
  return { id, creado, por: m?.por ?? "nuevo", completados };
}
