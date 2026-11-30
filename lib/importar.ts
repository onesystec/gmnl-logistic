import type { EventApp } from "./events";
import { HUB_APPS } from "./hubApps";
import { isNivel, type Nivel } from "./permisos";
import { canon } from "./verification";
import { emailValido, isPuesto, nombreCompleto, type Puesto } from "./workers";

// Lectura y validación de las hojas de Excel de Flota y Trabajadores. Parte pura (sin archivos ni base de datos): se prueba sola.

export const MAX_BYTES = 2 * 1024 * 1024;
export const MAX_FILAS = 2000;

export type Matriz = string[][];
export type EstadoFila = "nuevo" | "existe" | "error";

const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
export const norm = (s: unknown) => sinAcentos(String(s ?? "")).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const celda = (fila: string[], i: number | undefined) => (i === undefined ? "" : String(fila[i] ?? "").trim());

// ---- Columnas: nombre del título (normalizado) -> campo ----
type Spec = Record<string, string[]>;
const COLS_VEHICULOS: Spec = {
  targa: ["placa", "matricula", "targa", "patente"],
  marca: ["marca"],
  modelo: ["modelo", "modello"],
  anio: ["ano", "anio", "year"],
  tipo: ["tipo"],
  chofer: ["chofer habitual", "chofer", "conductor"],
  gps: ["gps", "proveedor gps", "proveedor de gps", "proveedor"],
  apps: ["apps", "aplicaciones", "visible en", "apps ver", "apps donde se activa"],
  appsEditar: ["apps editar", "editar en", "aplicaciones editar"],
  activo: ["activo", "estado"],
};
const COLS_TRABAJADORES: Spec = {
  nombre: ["nombre"],
  apellidos: ["apellidos", "apellido"],
  puesto: ["puesto", "cargo"],
  telefono: ["telefono", "tel", "movil", "celular"],
  email: ["email", "correo", "correo electronico", "e mail"],
  estado: ["estado", "activo"],
  vehiculo: ["vehiculo habitual", "vehiculo", "placa", "matricula"],
  notas: ["notas", "observaciones"],
  apps: ["apps", "aplicaciones", "acceso a", "acceso a apps"],
  crearAcceso: ["crear acceso", "acceso", "crear usuario"],
  rol: ["rol", "rol de acceso"],
};

function mapear(matriz: Matriz, spec: Spec, obligatorio: string): { cols: Record<string, number>; cabecera: number } | null {
  for (let i = 0; i < Math.min(matriz.length, 6); i++) {
    const cols: Record<string, number> = {};
    matriz[i].forEach((t, j) => {
      const n = norm(t);
      if (!n) return;
      for (const [campo, nombres] of Object.entries(spec)) if (!(campo in cols) && nombres.includes(n)) { cols[campo] = j; break; }
    });
    if (obligatorio in cols) return { cols, cabecera: i };
  }
  return null;
}

const SI = new Set(["si", "s", "yes", "y", "1", "true", "x", "activo", "activa"]);
const NO = new Set(["no", "n", "0", "false", "inactivo", "inactiva", "baja"]);
export function parseSiNo(v: string, porDefecto: boolean): boolean | undefined {
  const n = norm(v);
  if (!n) return porDefecto;
  if (SI.has(n)) return true;
  if (NO.has(n)) return false;
  return undefined;
}

// ---- Apps ----
const ALIAS_APPS: Record<string, EventApp> = {
  farmacia: "farmacia", "one driver salute": "farmacia", salute: "farmacia",
  trasporti: "trasporti", "one driver express": "trasporti", express: "trasporti",
  onetrack: "onetrack", "one track": "onetrack",
  finanzas: "finanzas", "gamonal finanzas": "finanzas",
  secretary: "secretary", "my secretary": "secretary", secretaria: "secretary",
};
const TODAS = new Set(["todas", "todos", "all", "tutte"]);

export function parseApps(texto: string): { apps: EventApp[]; nivel: Nivel | null; error: string | null }[] | { error: string } {
  const out: { apps: EventApp[]; nivel: Nivel | null; error: string | null }[] = [];
  for (const parte of texto.split(/[,;/\n]+/).map((x) => x.trim()).filter(Boolean)) {
    const [nombre, nivelTxt] = parte.split(":").map((x) => x.trim());
    const n = norm(nombre);
    const nivel = nivelTxt ? norm(nivelTxt) : "";
    const nivelOk = nivel === "" ? null : isNivel(nivel === "administrar" || nivel === "administrador" ? "admin" : nivel) ? ((nivel === "administrar" || nivel === "administrador" ? "admin" : nivel) as Nivel) : undefined;
    if (nivelOk === undefined) return { error: `Nivel desconocido «${nivelTxt}» (usa ver, editar o admin)` };
    const apps = TODAS.has(n) ? HUB_APPS.map((a) => a.id) : ALIAS_APPS[n] ? [ALIAS_APPS[n]] : [];
    if (apps.length === 0) return { error: `App desconocida «${nombre}»` };
    out.push({ apps, nivel: nivelOk, error: null });
  }
  return out;
}

const uniq = <T,>(a: T[]) => [...new Set(a)];

// =============== VEHÍCULOS ===============
export type VehiculoImport = {
  targa: string; marca: string | null; modelo: string | null; anio: number | null; tipo: string | null; choferHabitual: string | null;
  gps: "velocity" | "onetrack" | "mock" | null | undefined; // undefined = no se toca; null = automático
  activo: boolean | null; ver: EventApp[]; editar: EventApp[]; // activo null = celda vacía: al crear es sí, al actualizar no se toca
};
export type FilaVehiculo = { fila: number; estado: EstadoFila; motivo: string | null; targa: string; datos: VehiculoImport | null };
export type ResultadoParseo<T> = { ok: true; filas: T[]; totalFilas: number } | { ok: false; error: string };

const GPS_VALIDOS = new Set(["velocity", "onetrack", "mock"]);

export function parseVehiculos(matriz: Matriz, existentes: Set<string>, anioMax = new Date().getFullYear() + 1): ResultadoParseo<FilaVehiculo> {
  const m = mapear(matriz, COLS_VEHICULOS, "targa");
  if (!m) return { ok: false, error: "No encuentro la columna de la placa (Placa, Matrícula, Targa o Patente) en las primeras filas." };
  const datos = matriz.slice(m.cabecera + 1).map((f, i) => ({ f, n: m.cabecera + 2 + i })).filter(({ f }) => f.some((c) => String(c ?? "").trim() !== ""));
  if (datos.length > MAX_FILAS) return { ok: false, error: `El archivo tiene ${datos.length} filas con datos; el máximo es ${MAX_FILAS}.` };
  const vistas = new Map<string, number>();
  const filas: FilaVehiculo[] = datos.map(({ f, n }) => {
    const err = (motivo: string, targa = ""): FilaVehiculo => ({ fila: n, estado: "error", motivo, targa, datos: null });
    const targa = canon(celda(f, m.cols.targa));
    if (!targa) return err("Falta la placa.");
    if (targa.length < 5 || targa.length > 10) return err(`La placa «${celda(f, m.cols.targa)}» no es válida (5 a 10 letras y números).`, targa);
    if (vistas.has(targa)) return err(`La placa ${targa} ya está en la fila ${vistas.get(targa)} de este archivo.`, targa);
    vistas.set(targa, n);
    const txt = (campo: string, max: number): string | null | undefined => {
      const v = celda(f, m.cols[campo]);
      return v.length > max ? undefined : v || null;
    };
    const marca = txt("marca", 60); const modelo = txt("modelo", 60); const tipo = txt("tipo", 40); const chofer = txt("chofer", 80);
    if (marca === undefined || modelo === undefined || tipo === undefined || chofer === undefined) return err("Algún texto es demasiado largo.", targa);
    let anio: number | null = null;
    const anioTxt = celda(f, m.cols.anio).replace(/\.0+$/, "");
    if (anioTxt) {
      if (!/^\d{4}$/.test(anioTxt) || Number(anioTxt) < 1950 || Number(anioTxt) > anioMax) return err(`El año «${anioTxt}» no es válido.`, targa);
      anio = Number(anioTxt);
    }
    let gps: VehiculoImport["gps"] = undefined;
    const gpsTxt = norm(celda(f, m.cols.gps));
    if (gpsTxt) {
      if (gpsTxt === "automatico" || gpsTxt === "auto") gps = null;
      else if (GPS_VALIDOS.has(gpsTxt)) gps = gpsTxt as "velocity" | "onetrack" | "mock";
      else return err(`GPS «${celda(f, m.cols.gps)}» desconocido (usa velocity, onetrack, mock o automático).`, targa);
    }
    const activoTxt = celda(f, m.cols.activo);
    const activo = activoTxt ? parseSiNo(activoTxt, true) : null;
    if (activo === undefined) return err(`Activo «${activoTxt}» no se entiende (usa sí o no).`, targa);
    const leerApps = (campo: string) => {
      const t = celda(f, m.cols[campo]);
      if (!t) return [] as EventApp[];
      const r = parseApps(t);
      if ("error" in r) return r.error;
      return uniq(r.flatMap((x) => x.apps));
    };
    const ver = leerApps("apps"); const editar = leerApps("appsEditar");
    if (typeof ver === "string") return err(ver, targa);
    if (typeof editar === "string") return err(editar, targa);
    return {
      fila: n, estado: existentes.has(targa) ? "existe" : "nuevo", motivo: null, targa,
      datos: { targa, marca, modelo, anio, tipo, choferHabitual: chofer, gps, activo, ver: uniq([...ver, ...editar]), editar },
    };
  });
  return { ok: true, filas, totalFilas: datos.length };
}

// =============== TRABAJADORES ===============
export type TrabajadorImport = {
  nombre: string; apellidos: string | null; puesto: Puesto; telefono: string | null; email: string | null; activo: boolean | null;
  vehiculoHabitual: string | null; notas: string | null; apps: Partial<Record<EventApp, Nivel>>; crearAcceso: boolean;
  rol: "admin" | "oficina" | "lectura" | null;
};
export type FilaTrabajador = {
  fila: number; estado: EstadoFila; motivo: string | null; nombre: string; datos: TrabajadorImport | null; existenteId: number | null;
};
export type TrabajadorExistente = { id: number; email: string | null; nombre: string; apellidos: string | null };

const PUESTO_ALIAS: Record<string, Puesto> = {
  chofer: "chofer", conductor: "chofer", autista: "chofer", oficina: "oficina", ufficio: "oficina",
  almacen: "almacen", magazzino: "almacen", administrador: "administrador", admin: "administrador", amministratore: "administrador",
};
const ROL_ALIAS: Record<string, TrabajadorImport["rol"]> = {
  admin: "admin", administrador: "admin", oficina: "oficina", lectura: "lectura", "solo lectura": "lectura",
};

export function parseTrabajadores(matriz: Matriz, existentes: TrabajadorExistente[]): ResultadoParseo<FilaTrabajador> {
  const m = mapear(matriz, COLS_TRABAJADORES, "nombre");
  if (!m) return { ok: false, error: "No encuentro la columna Nombre en las primeras filas." };
  const datos = matriz.slice(m.cabecera + 1).map((f, i) => ({ f, n: m.cabecera + 2 + i })).filter(({ f }) => f.some((c) => String(c ?? "").trim() !== ""));
  if (datos.length > MAX_FILAS) return { ok: false, error: `El archivo tiene ${datos.length} filas con datos; el máximo es ${MAX_FILAS}.` };
  const porEmail = new Map(existentes.filter((e) => e.email).map((e) => [e.email!.toLowerCase(), e]));
  const porNombre = new Map(existentes.map((e) => [norm(nombreCompleto(e)), e]));
  const emailsVistos = new Map<string, number>();
  const nombresVistos = new Map<string, number>();

  const filas = datos.map(({ f, n }): FilaTrabajador => {
    const err = (motivo: string, nombre = ""): FilaTrabajador => ({ fila: n, estado: "error", motivo, nombre, datos: null, existenteId: null });
    const nombre = celda(f, m.cols.nombre);
    if (!nombre) return err("Falta el nombre.");
    const apellidos = celda(f, m.cols.apellidos) || null;
    const completo = nombreCompleto({ nombre, apellidos });
    if (nombre.length > 80 || (apellidos ?? "").length > 80) return err("El nombre o los apellidos son demasiado largos.", completo);
    const puestoTxt = norm(celda(f, m.cols.puesto));
    const puesto = PUESTO_ALIAS[puestoTxt] ?? (isPuesto(puestoTxt) ? puestoTxt : null);
    if (!puesto) return err(puestoTxt ? `Puesto «${celda(f, m.cols.puesto)}» desconocido (chofer, oficina, almacén o administrador).` : "Falta el puesto.", completo);
    const emailTxt = celda(f, m.cols.email).toLowerCase();
    if (emailTxt && !emailValido(emailTxt)) return err(`El correo «${emailTxt}» no es válido.`, completo);
    const email = emailTxt || null;
    const telefono = celda(f, m.cols.telefono).replace(/\.0+$/, "") || null;
    if ((telefono ?? "").length > 40) return err("El teléfono es demasiado largo.", completo);
    const estadoTxt = celda(f, m.cols.estado);
    const activo = estadoTxt ? parseSiNo(estadoTxt, true) : null;
    if (activo === undefined) return err(`Estado «${estadoTxt}» no se entiende (activo o inactivo).`, completo);
    const vehTxt = celda(f, m.cols.vehiculo);
    const vehiculoHabitual = vehTxt ? canon(vehTxt) : null;
    if (vehTxt && (vehiculoHabitual!.length < 5 || vehiculoHabitual!.length > 10)) return err(`El vehículo habitual «${vehTxt}» no es una placa válida.`, completo);
    const notas = celda(f, m.cols.notas).slice(0, 1000) || null;
    const apps: TrabajadorImport["apps"] = {};
    const appsTxt = celda(f, m.cols.apps);
    if (appsTxt) {
      const r = parseApps(appsTxt);
      if ("error" in r) return err(r.error, completo);
      for (const x of r) for (const a of x.apps) apps[a] = x.nivel ?? "ver";
    }
    const crear = parseSiNo(celda(f, m.cols.crearAcceso), false);
    if (crear === undefined) return err(`«Crear acceso» no se entiende (sí o no).`, completo);
    const rolTxt = norm(celda(f, m.cols.rol));
    const rol = rolTxt ? ROL_ALIAS[rolTxt] ?? undefined : null;
    if (rol === undefined) return err(`Rol «${celda(f, m.cols.rol)}» desconocido (admin, oficina o solo lectura).`, completo);
    if (crear && !email) return err("Para crear el acceso hace falta el correo.", completo);

    if (email) {
      if (emailsVistos.has(email)) return err(`El correo ${email} ya está en la fila ${emailsVistos.get(email)} de este archivo.`, completo);
      emailsVistos.set(email, n);
    } else {
      const k = norm(completo);
      if (nombresVistos.has(k)) return err(`${completo} ya está en la fila ${nombresVistos.get(k)} de este archivo.`, completo);
      nombresVistos.set(k, n);
    }
    const ex = (email ? porEmail.get(email) : undefined) ?? (email ? undefined : porNombre.get(norm(completo)));
    return {
      fila: n, estado: ex ? "existe" : "nuevo", motivo: null, nombre: completo, existenteId: ex?.id ?? null,
      datos: { nombre, apellidos, puesto, telefono, email, activo, vehiculoHabitual, notas, apps, crearAcceso: crear, rol },
    };
  });
  return { ok: true, filas, totalFilas: datos.length };
}

export function resumen<T extends { estado: EstadoFila }>(filas: T[]) {
  return {
    nuevos: filas.filter((f) => f.estado === "nuevo").length,
    existentes: filas.filter((f) => f.estado === "existe").length,
    errores: filas.filter((f) => f.estado === "error").length,
  };
}

// CSV sencillo (coma o punto y coma, comillas dobles).
export function parseCsv(texto: string): Matriz {
  const t = texto.replace(/^﻿/, "");
  const sep = (t.split("\n")[0].match(/;/g) ?? []).length > (t.split("\n")[0].match(/,/g) ?? []).length ? ";" : ",";
  const filas: Matriz = [];
  let fila: string[] = [];
  let cur = "";
  let q = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i];
    if (q) {
      if (c === '"' && t[i + 1] === '"') { cur += '"'; i++; } else if (c === '"') q = false; else cur += c;
    } else if (c === '"') q = true;
    else if (c === sep) { fila.push(cur); cur = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && t[i + 1] === "\n") i++;
      fila.push(cur); cur = ""; filas.push(fila); fila = [];
    } else cur += c;
  }
  if (cur !== "" || fila.length) { fila.push(cur); filas.push(fila); }
  return filas;
}
