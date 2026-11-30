import { createHmac, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { cache } from "react";

export type Role = "admin" | "oficina" | "lectura";
export type Session = { email: string; role: Role; exp: number; mc?: boolean };

const COOKIE = "gmnl_session";
const MAX_AGE_S = 12 * 60 * 60;

const secret = () => {
  const s = process.env.SESSION_SECRET ?? "";
  if (s.length < 32) throw new Error("SESSION_SECRET debe tener al menos 32 caracteres");
  return s;
};

const b64 = (s: string) => Buffer.from(s).toString("base64url");
const sign = (body: string) => createHmac("sha256", secret()).update(body).digest("base64url");

// `mustChange`: el usuario entró con una contraseña temporal y tiene que cambiarla antes de seguir.
export function createToken(email: string, role: Role, now = Date.now(), mustChange = false): string {
  const body = b64(JSON.stringify({ email, role, exp: Math.floor(now / 1000) + MAX_AGE_S, ...(mustChange ? { mc: true } : {}) }));
  return `${body}.${sign(body)}`;
}

export function verifyToken(token: string | undefined, now = Date.now()): Session | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const expected = sign(body);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  try {
    const s = JSON.parse(Buffer.from(body, "base64url").toString()) as Session;
    return s.exp * 1000 > now ? s : null;
  } catch {
    return null;
  }
}

type StoredUser = { email: string; role: Role; hash: string };
const ROLES: Role[] = ["admin", "oficina", "lectura"];

export function loadUsers(raw = process.env.USERS_JSON): StoredUser[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as StoredUser[];
    return parsed.filter((u) => u.email && u.hash && ROLES.includes(u.role));
  } catch {
    return [];
  }
}

export function checkPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  const actual = scryptSync(password, salt, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

export function authenticate(email: string, password: string): StoredUser | null {
  const user = loadUsers().find((u) => u.email.toLowerCase() === email.trim().toLowerCase());
  // Se calcula el hash aunque el usuario no exista, para no revelar qué correos existen por el tiempo de respuesta.
  const ok = checkPassword(password, user?.hash ?? "00:00");
  return user && ok ? user : null;
}

// Una sola lectura de la sesión por petición, aunque el layout y la página la pidan a la vez.
export const getSession = cache(async (): Promise<Session | null> => verifyToken((await cookies()).get(COOKIE)?.value));

export const sessionCookie = (token: string) => ({
  name: COOKIE,
  value: token,
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: MAX_AGE_S,
});
export const clearedCookie = () => ({ ...sessionCookie(""), maxAge: 0 });

// Clave de servicio para que otras apps (Trasporti, Farmacia) consulten sin iniciar sesión.
export function validIntegrationKey(key: string | null, raw = process.env.GMNL_API_KEYS): boolean {
  if (!key || !raw) return false;
  const k = Buffer.from(key);
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length >= 24)
    .some((valid) => {
      const v = Buffer.from(valid);
      return v.length === k.length && timingSafeEqual(v, k);
    });
}
