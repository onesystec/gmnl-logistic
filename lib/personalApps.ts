// GMNL es la fuente principal del personal de las apps (hoy ONE DRIVER Express). Funciones puras: se prueban sin base de datos.
//  - La app lee su personal completo (datos, documentos, foto y contraseña inicial) de GET /api/v1/apps/<app>/trabajadores?completo=1.
//  - Carga inicial: la app manda a cada persona activa que tiene; GMNL la enlaza con su ficha (o la crea) y solo RELLENA lo que le falta.
//  - Después manda GMNL: la app solo muestra, salvo los documentos que la persona sube desde el celular, que la app reenvía aquí.
import type { Puesto } from "./workers";

export const APPS_PERSONAL = ["trasporti"] as const; // apps que leen su personal completo del hub
export type AppPersonal = (typeof APPS_PERSONAL)[number];
export const esAppPersonal = (s: string): s is AppPersonal => (APPS_PERSONAL as readonly string[]).includes(s);
export const ajusteManda = (app: AppPersonal) => `personal_manda_${app}`;

// Cargo de Express -> puesto en GMNL y nivel de acceso a la app. Solo se usa al crear una ficha nueva o dar el acceso por primera vez.
const PUESTO_DE_CARGO: Record<string, Puesto> = { CHOFER: "chofer", RRHH: "oficina", ADMIN: "oficina", OWNER: "administrador" };
const NIVEL_DE_CARGO: Record<string, "ver" | "editar" | "admin"> = { CHOFER: "ver", RRHH: "editar", ADMIN: "editar", OWNER: "admin" };
export const puestoDeCargo = (cargo: string | null | undefined): Puesto => PUESTO_DE_CARGO[String(cargo ?? "")] ?? "chofer";
export const nivelDeCargo = (cargo: string | null | undefined) => NIVEL_DE_CARGO[String(cargo ?? "")] ?? "ver";

export type PersonaApp = {
  externoId: string; nombre: string; apellido: string | null; email: string | null; telefono: string | null;
  fechaNacimiento: string | null; direccion: string | null; cargo: string | null;
};

const t = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const fechaOk = (v: unknown) => {
  const s = t(v, 10);
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const d = new Date(`${s}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s ? s : null;
};
const emailOk = (v: unknown) => {
  const s = t(v, 120)?.toLowerCase() ?? null;
  return s && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : null;
};

export function validarPersonaApp(b: unknown): PersonaApp | null {
  if (!b || typeof b !== "object") return null;
  const o = b as Record<string, unknown>;
  const externoId = t(o.externoId, 80);
  const nombre = t(o.nombre, 80);
  if (!externoId || !nombre) return null;
  return {
    externoId, nombre, apellido: t(o.apellido, 80), email: emailOk(o.email), telefono: t(o.telefono, 40),
    // 2000-01-01 es el relleno que Express pone cuando no sabe la fecha: no es un dato.
    fechaNacimiento: fechaOk(o.fechaNacimiento) === "2000-01-01" ? null : fechaOk(o.fechaNacimiento),
    direccion: t(o.direccion, 160), cargo: t(o.cargo, 20),
  };
}

// Nombre comparable: sin acentos, mayúsculas ni signos, y las palabras en orden.
export const nombreClave = (...partes: (string | null | undefined)[]) =>
  partes.filter(Boolean).join(" ").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]/g, " ")
    .split(/\s+/).filter(Boolean).sort().join(" ");

export type Candidato = { id: number; nombre: string; apellidos: string | null; email: string | null; trasportiId: string | null; vinculoExterno: string | null };
export type Coincidencia = { id: number; por: "vinculo" | "id_express" | "correo" | "nombre" };

// Con qué ficha de GMNL se enlaza una persona de la app. Por nombre solo si hay UNA ficha con ese nombre completo exacto y libre.
export function elegirCoincidencia(p: PersonaApp, candidatos: Candidato[], app: AppPersonal): Coincidencia | null {
  const v = candidatos.find((c) => c.vinculoExterno === p.externoId);
  if (v) return { id: v.id, por: "vinculo" };
  const libre = (c: Candidato) => !c.vinculoExterno; // ya enlazada con OTRA persona de la app: no se toca
  if (app === "trasporti") {
    const x = candidatos.find((c) => libre(c) && c.trasportiId === p.externoId);
    if (x) return { id: x.id, por: "id_express" };
  }
  if (p.email) {
    const x = candidatos.filter((c) => libre(c) && c.email?.toLowerCase() === p.email);
    if (x.length === 1) return { id: x[0].id, por: "correo" };
  }
  const k = nombreClave(p.nombre, p.apellido);
  const x = candidatos.filter((c) => libre(c) && nombreClave(c.nombre, c.apellidos) === k);
  return x.length === 1 ? { id: x[0].id, por: "nombre" } : null;
}

export type FichaActual = { nombre: string; apellidos: string | null; telefono: string | null; email: string | null; fechaNacimiento: string | null; direccion: string | null };

// Lo que la carga inicial completa en la ficha de GMNL: solo lo que está vacío. Si la ficha no tiene apellidos (venía incompleta,
// por ejemplo «Eduard»), se toman nombre y apellidos de la app juntos. El correo solo si nadie más lo usa (eso lo mira quien llama).
export function completarVacios(w: FichaActual, p: PersonaApp): Partial<FichaActual> {
  const out: Partial<FichaActual> = {};
  if (!w.apellidos && p.apellido) {
    if (p.nombre !== w.nombre) out.nombre = p.nombre;
    out.apellidos = p.apellido;
  }
  if (!w.telefono && p.telefono) out.telefono = p.telefono;
  if (!w.email && p.email) out.email = p.email;
  if (!w.fechaNacimiento && p.fechaNacimiento) out.fechaNacimiento = p.fechaNacimiento;
  if (!w.direccion && p.direccion) out.direccion = p.direccion;
  return out;
}

// ---- Lista completa para la app ----
export type DocPersonaApp = { firma: string; mime: string; bytes: number; nombre: string | null; vence: string | null };
export type DocPersonaRow = { worker_id: number; tipo: string; firma: string; mime: string; bytes: number; nombre_original: string | null; vence: string | null };
export function documentosPersona(filas: DocPersonaRow[], workerId: number): Record<string, DocPersonaApp> {
  const out: Record<string, DocPersonaApp> = {};
  for (const r of filas) if (r.worker_id === workerId) out[r.tipo] = { firma: r.firma, mime: r.mime, bytes: Number(r.bytes), nombre: r.nombre_original, vence: r.vence ? String(r.vence).slice(0, 10) : null };
  return out;
}
