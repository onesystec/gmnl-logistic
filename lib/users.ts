import { randomBytes, scryptSync } from "node:crypto";
import { checkPassword, loadUsers, type Role } from "./auth";
import { dbEnabled, ensureSchema, sql } from "./db";

export type UserRecord = { email: string; role: Role; hash: string; activo: boolean; mustChange: boolean };
export type PublicUser = { email: string; role: Role; activo: boolean; mustChange: boolean; createdAt: string | null };

export const ROLES: Role[] = ["admin", "oficina", "lectura"];
export const MIN_PASSWORD_LENGTH = 8;

const clean = (email: string) => email.trim().toLowerCase();

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  return `${salt}:${scryptSync(password, salt, 64).toString("hex")}`;
}

// Devuelve el motivo si la contraseña no sirve, o null si es válida.
export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD_LENGTH) return `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`;
  return null;
}

// Si la tabla está vacía, copia los usuarios de USERS_JSON para no quedarse sin acceso la primera vez.
async function seedFromEnv() {
  const db = sql();
  const rows = (await db`SELECT 1 FROM users LIMIT 1`) as unknown[];
  if (rows.length > 0) return;
  for (const u of loadUsers()) {
    await db`INSERT INTO users (email, role, password_hash) VALUES (${clean(u.email)}, ${u.role}, ${u.hash}) ON CONFLICT (email) DO NOTHING`;
  }
}

export async function findUser(email: string): Promise<UserRecord | null> {
  const e = clean(email);
  if (dbEnabled()) {
    try {
      await ensureSchema();
      await seedFromEnv();
      const rows = (await sql()`SELECT email, role, password_hash, activo, must_change_password FROM users WHERE email = ${e}`) as {
        email: string; role: Role; password_hash: string; activo: boolean; must_change_password: boolean;
      }[];
      const r = rows[0];
      return r ? { email: r.email, role: r.role, hash: r.password_hash, activo: r.activo, mustChange: r.must_change_password } : null;
    } catch (err) {
      console.error("No se pudo leer la base de datos; se usa USERS_JSON", err);
    }
  }
  const env = loadUsers().find((u) => clean(u.email) === e);
  return env ? { ...env, activo: true, mustChange: false } : null;
}

export async function authenticate(email: string, password: string): Promise<UserRecord | null> {
  const user = await findUser(email);
  // Se calcula el hash aunque el usuario no exista, para no revelar qué correos existen por el tiempo de respuesta.
  const ok = checkPassword(password, user?.hash ?? "00:00");
  return user && ok && user.activo ? user : null; // un acceso desactivado no entra, aunque la contraseña sea correcta
}

export async function listUsers(): Promise<PublicUser[]> {
  if (!dbEnabled()) return loadUsers().map((u) => ({ email: u.email, role: u.role, activo: true, mustChange: false, createdAt: null }));
  await ensureSchema();
  await seedFromEnv();
  const rows = (await sql()`SELECT email, role, activo, must_change_password, created_at FROM users ORDER BY email`) as {
    email: string; role: Role; activo: boolean; must_change_password: boolean; created_at: string;
  }[];
  return rows.map((r) => ({
    email: r.email, role: r.role, activo: r.activo, mustChange: r.must_change_password, createdAt: new Date(r.created_at).toISOString(),
  }));
}

// `temporal`: contraseña temporal; el usuario tendrá que cambiarla en su primer ingreso.
export async function createUser(email: string, role: Role, password: string, temporal = false): Promise<void> {
  await ensureSchema();
  await sql()`INSERT INTO users (email, role, password_hash, must_change_password) VALUES (${clean(email)}, ${role}, ${hashPassword(password)}, ${temporal})`;
}

// Cambio de contraseña. Con `temporal` (restablecida por un administrador) obliga a cambiarla al entrar; si no, quita la obligación.
export async function setPassword(email: string, password: string, temporal = false): Promise<void> {
  await ensureSchema();
  await sql()`UPDATE users SET password_hash = ${hashPassword(password)}, must_change_password = ${temporal} WHERE email = ${clean(email)}`;
}

export async function setActivo(email: string, activo: boolean): Promise<void> {
  await ensureSchema();
  await sql()`UPDATE users SET activo = ${activo} WHERE email = ${clean(email)}`;
}

export async function getUser(email: string): Promise<PublicUser | null> {
  return (await listUsers()).find((u) => clean(u.email) === clean(email)) ?? null;
}

export async function setRole(email: string, role: Role): Promise<void> {
  await ensureSchema();
  await sql()`UPDATE users SET role = ${role} WHERE email = ${clean(email)}`;
}

export async function deleteUser(email: string): Promise<void> {
  await ensureSchema();
  await sql()`DELETE FROM users WHERE email = ${clean(email)}`;
}

// ---- Perfil de cada usuario (pantalla "Mi cuenta") ----
export type Profile = {
  email: string;
  role: Role;
  nombre: string | null;
  apellidos: string | null;
  telefono: string | null;
  cargo: string | null;
  idioma: string;
  avatar: string | null; // miniatura JPEG en data URL
  modo: string | null;
  tema: string | null;
};

export const IDIOMAS = [
  { codigo: "es", nombre: "Español" },
  { codigo: "it", nombre: "Italiano" },
];

// La foto es una miniatura pequeña (JPEG en base64) que se guarda en la propia base.
export const AVATAR_MAX_CHARS = 60_000;
export const avatarValido = (s: string) => /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(s) && s.length <= AVATAR_MAX_CHARS;

export async function getProfile(email: string): Promise<Profile | null> {
  if (!dbEnabled()) return null;
  await ensureSchema();
  const rows = (await sql()`SELECT email, role, nombre, apellidos, telefono, cargo, idioma, avatar, modo, tema FROM users WHERE email = ${clean(email)}`) as {
    email: string; role: Role; nombre: string | null; apellidos: string | null; telefono: string | null; cargo: string | null;
    idioma: string | null; avatar: string | null; modo: string | null; tema: string | null;
  }[];
  const r = rows[0];
  return r ? { ...r, idioma: r.idioma ?? "es" } : null;
}

export async function saveProfile(
  email: string,
  d: { nombre: string | null; apellidos: string | null; telefono: string | null; cargo: string | null; idioma: string },
): Promise<void> {
  await ensureSchema();
  await sql()`UPDATE users SET nombre = ${d.nombre}, apellidos = ${d.apellidos}, telefono = ${d.telefono}, cargo = ${d.cargo}, idioma = ${d.idioma} WHERE email = ${clean(email)}`;
}

export async function setAvatar(email: string, avatar: string | null): Promise<void> {
  await ensureSchema();
  await sql()`UPDATE users SET avatar = ${avatar} WHERE email = ${clean(email)}`;
}

// Cambia el correo de acceso (y el del trabajador ligado, si lo hay). Falla si el nuevo ya existe.
export async function changeEmail(oldEmail: string, newEmail: string): Promise<void> {
  await ensureSchema();
  const db = sql();
  await db`UPDATE users SET email = ${clean(newEmail)} WHERE email = ${clean(oldEmail)}`;
  await db`UPDATE workers SET email = ${clean(newEmail)} WHERE email = ${clean(oldEmail)}`;
}
