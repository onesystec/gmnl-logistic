import type { EventApp } from "./events";
import { HUB_APPS } from "./hubApps";
import { isNivel, type Nivel } from "./permisos";
import { canon } from "./verification";
import { parseFechaFlexible } from "./fechas";
import { emailValido, isPuesto, nombreCompleto, type Puesto } from "./workers";

// Lectura y validación de las hojas de Excel de Flota y Trabajadores. Parte pura (sin archivos ni base de datos): se prueba sola.

export const MAX_BYTES = 2 * 1024 * 1024;
export const MAX_FILAS = 2000;

export type Matriz = string[][];
export type EstadoFila = "nuevo" | "existe" | "error";

const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
export const norm = (s: unknown) => sinAcentos(String(s ?? "")).toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
const celda = (fila: string[], i: number | undefined) => (i === undefined ? "" : String(fila[i] ?? "").trim());

// ---- Columnas: nombre del título (normalizado: sin mayúsculas, acentos, guiones ni espacios sobrantes) -> campo ----
// Se aceptan sinónimos en español, italiano e inglés.
type Spec = Record<string, string[]>;
const COLS_VEHICULOS: Spec = {
  codigo: ["cod", "codigo", "codice", "code", "cod interno", "codigo interno"],
  targa: ["placa", "matricula", "targa", "patente", "plate", "license plate"],
  marca: ["marca", "make", "brand"],
  modelo: ["modelo", "modello", "model"],
  mezzo: ["mezzo", "veicolo", "vehiculo", "vehicle", "marca y modelo", "marca modelo"],
  anio: ["ano", "anio", "anno", "year"],
  tipo: ["tipo", "tipologia", "type"],
  empresa: ["azienda", "empresa", "grupo", "societa", "propietario", "company"],
  estado: ["status", "estado", "stato"],
  activo: ["activo", "attivo", "active", "activa"],
  fechaCompra: ["data aquisto registro", "data acquisto registro", "data acquisto", "data aquisto", "fecha compra", "fecha de compra", "fecha de registro"],
  inicioSeguro: ["inizio assicurazione", "inicio seguro", "inicio de seguro", "inicio assicurazione"],
  semestre1: ["primo semestre", "primer semestre", "1 semestre", "1er semestre"],
  semestre2: ["secondo semestre", "segundo semestre", "2 semestre", "2do semestre"],
  revision: ["revisione", "revision", "vencimiento revision", "vencimiento de revision", "scadenza revisione", "scadenza revision", "prossima revisione", "revisione scadenza", "vence revision"],
  seguroVence: ["scadenza rca", "scadenza assicurazione", "scadenza polizza", "scadenza copertura", "scadenza rc auto", "scadenza r c a", "data scadenza rca", "data scadenza assicurazione", "scad rca", "scad assicurazione", "scadenza copertura rca", "fine copertura", "fine copertura rca", "vigenza rca", "rca fino al", "vencimiento seguro", "vencimiento rca", "vencimiento de seguro", "fine assicurazione", "fin seguro", "vence seguro", "rca scadenza"],
  assicurazione: ["assicurazione", "rca", "seguro"],
  bolloVence: ["scadenza bollo", "scadenza bollo auto", "scadenza tassa", "vencimiento bollo", "bollo scadenza", "fine bollo", "vence bollo"],
  coberturaEstado: ["stato copertura rca", "stato rca", "stato copertura", "copertura", "copertura rca", "stato assicurazione", "stato polizza", "estado cobertura", "estado rca", "estado seguro", "estado de cobertura"],
  compania: ["compagnia rca", "compagnia assicurazione", "societa assicurativa", "compania rca", "aseguradora rca", "assicurazione compagnia", "compagnia", "compagnia assicurativa", "compania", "compania de seguros", "aseguradora", "assicuratore", "compagnia di assicurazione"],
  chofer: ["chofer habitual", "chofer", "conductor", "responsabile", "autista", "conducente", "driver"],
  gps: ["gps", "proveedor gps", "proveedor de gps", "proveedor"],
  apps: ["apps", "aplicaciones", "visible en", "apps ver", "apps donde se activa"],
  appsEditar: ["apps editar", "editar en", "aplicaciones editar"],
};
export const CAMPOS_VEHICULOS: { id: string; nombre: string }[] = [
  { id: "codigo", nombre: "Código interno" }, { id: "targa", nombre: "Placa" }, { id: "marca", nombre: "Marca" }, { id: "modelo", nombre: "Modelo" },
  { id: "mezzo", nombre: "Marca y modelo juntos" }, { id: "anio", nombre: "Año" }, { id: "tipo", nombre: "Tipo" }, { id: "empresa", nombre: "Empresa / grupo" },
  { id: "estado", nombre: "Estado (texto libre)" }, { id: "activo", nombre: "Activo (sí/no)" }, { id: "fechaCompra", nombre: "Fecha de compra" },
  { id: "inicioSeguro", nombre: "Inicio del seguro" }, { id: "semestre1", nombre: "Seguro: 1.er semestre" }, { id: "semestre2", nombre: "Seguro: 2.º semestre" },
  { id: "revision", nombre: "Revisión (vencimiento)" }, { id: "seguroVence", nombre: "Seguro / RCA (vencimiento)" }, { id: "assicurazione", nombre: "Assicurazione (fecha = vencimiento del seguro; texto = compañía)" },
  { id: "bolloVence", nombre: "Bollo (vencimiento)" }, { id: "compania", nombre: "Compañía de seguros" }, { id: "coberturaEstado", nombre: "Estado de la cobertura RCA" }, { id: "chofer", nombre: "Chofer habitual" }, { id: "gps", nombre: "GPS" },
  { id: "apps", nombre: "Apps (ver)" }, { id: "appsEditar", nombre: "Apps (editar)" },
];
const COLS_TRABAJADORES: Spec = {
  nombre: ["nombre", "nome", "name", "first name"],
  completo: ["trabajador", "trabajadora", "empleado", "empleada", "dipendente", "nombre completo", "nombre y apellidos", "apellidos y nombre", "nominativo", "autista", "chofer", "conductor", "persona", "personal", "operario", "nome e cognome", "cognome e nome", "full name", "employee", "worker"],
  apellidos: ["apellidos", "apellido", "cognome", "surname", "last name"],
  puesto: ["puesto", "cargo", "ruolo", "mansione", "role", "position", "posicion", "funcion", "qualifica", "categoria"],
  area: ["area", "departamento", "reparto", "sede", "zona", "settore", "ufficio", "department", "seccion"],
  empresa: ["empresa", "azienda", "societa", "company"],
  telefono: ["telefono", "tel", "movil", "celular", "cellulare", "phone", "mobile"],
  email: ["email", "correo", "correo electronico", "e mail", "mail", "posta elettronica"],
  documento: ["codice fiscale", "cf", "codigo fiscal", "documento", "dni", "nie", "cedula", "identificacion", "documento identidad"],
  fechaNacimiento: ["fecha de nacimiento", "fecha nacimiento", "nacimiento", "data di nascita", "nascita"],
  lugarNacimiento: ["lugar de nacimiento", "lugar nacimiento", "luogo di nascita", "luogo nascita"],
  nacionalidad: ["nacionalidad", "cittadinanza", "nazionalita", "nationality"],
  direccion: ["direccion", "indirizzo", "residencia", "residenza", "domicilio", "address"],
  estado: ["estado", "activo", "stato", "attivo", "status"],
  vehiculo: ["vehiculo habitual", "vehiculo", "placa", "matricula", "targa", "veicolo"],
  notas: ["notas", "observaciones", "note", "osservazioni"],
  apps: ["apps", "aplicaciones", "acceso a", "acceso a apps"],
  crearAcceso: ["crear acceso", "acceso", "crear usuario"],
  rol: ["rol", "rol de acceso"],
  ignorar: ["n", "num", "numero", "nro", "no", "item", "orden", "id", "indice", "progressivo"], // números de fila: no son datos
};
export const CAMPOS_TRABAJADORES: { id: string; nombre: string }[] = [
  { id: "completo", nombre: "Nombre completo (nombre y apellidos juntos)" }, { id: "nombre", nombre: "Nombre" }, { id: "apellidos", nombre: "Apellidos" },
  { id: "puesto", nombre: "Cargo / puesto" }, { id: "area", nombre: "Área / departamento" }, { id: "empresa", nombre: "Empresa" }, { id: "telefono", nombre: "Teléfono" },
  { id: "email", nombre: "Correo" }, { id: "documento", nombre: "Codice fiscale / documento" }, { id: "fechaNacimiento", nombre: "Fecha de nacimiento" },
  { id: "lugarNacimiento", nombre: "Lugar de nacimiento" }, { id: "nacionalidad", nombre: "Nacionalidad" }, { id: "direccion", nombre: "Dirección" },
  { id: "estado", nombre: "Estado (activo/inactivo)" }, { id: "vehiculo", nombre: "Vehículo habitual" }, { id: "notas", nombre: "Notas" },
  { id: "apps", nombre: "Apps" }, { id: "crearAcceso", nombre: "Crear acceso" }, { id: "rol", nombre: "Rol" }, { id: "ignorar", nombre: "Número de fila (ignorar)" },
];

export type ColumnaInfo = { indice: number; titulo: string; campo: string | null };
export type Mapeo = Record<string, string>; // índice de columna -> campo ("" = ignorar)

// Busca la fila de encabezados (la que reconoce más columnas, aunque haya títulos encima o columnas vacías a la izquierda)
// y aplica la asignación manual encima de lo reconocido. Devuelve también la lista de columnas para mostrarla.
function mapear(matriz: Matriz, spec: Spec, obligatorios: string[], manual?: Mapeo): { cols: Record<string, number>; cabecera: number; columnas: ColumnaInfo[]; falta: boolean } {
  const lector = (i: number) => {
    const cols: Record<string, number> = {};
    (matriz[i] ?? []).forEach((t, j) => {
      const n = norm(t);
      if (!n) return;
      for (const [campo, nombres] of Object.entries(spec)) if (!(campo in cols) && nombres.includes(n)) { cols[campo] = j; break; }
    });
    return cols;
  };
  let cabecera = 0, cols = lector(0), mejor = Object.keys(cols).length;
  for (let i = 1; i < Math.min(matriz.length, 25); i++) {
    const c = lector(i);
    if (Object.keys(c).length > mejor) { cabecera = i; cols = c; mejor = Object.keys(c).length; }
  }
  for (const [idx, campo] of Object.entries(manual ?? {})) {
    const j = Number(idx);
    if (!Number.isInteger(j) || j < 0) continue;
    for (const k of Object.keys(cols)) if (cols[k] === j) delete cols[k];
    if (campo && campo in spec) cols[campo] = j;
  }
  const inverso = new Map(Object.entries(cols).map(([k, j]) => [j, k]));
  const columnas: ColumnaInfo[] = (matriz[cabecera] ?? []).map((t, j) => ({ indice: j, titulo: String(t ?? "").trim(), campo: inverso.get(j) ?? null })).filter((c) => c.titulo || c.campo);
  return { cols, cabecera, columnas, falta: !obligatorios.some((o) => o in cols) };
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
export type EstadoVehiculo = "activo" | "en_mecanica" | "fuera_servicio" | "prestamo" | "leasing" | "baja" | "otro";
export const ESTADOS_VEHICULO: Record<EstadoVehiculo, string> = { activo: "Activo", en_mecanica: "En mecánica", fuera_servicio: "Fuera de servicio", prestamo: "En préstamo", leasing: "Leasing", baja: "De baja", otro: "Otro" };

// Texto libre ("EN MECANICA MOTOR MALOGRADO, LUGAR VENEZIA", "FURGON EN PRESTITO PER SERVIZIOS"...) -> estado normalizado.
export function normalizarEstado(texto: string): EstadoVehiculo | null {
  const n = norm(texto);
  if (!n || n.replace(/ /g, "").match(/^\?+$/)) return null;
  if (/(fuera (de )?servizio|fuera de servicio|fuori servizio)/.test(n)) return "fuera_servicio";
  if (/(mecanic|officina|taller|malogrado|guasto|averia)/.test(n)) return "en_mecanica";
  if (/(prestit|prestamo|prestado|in prestito)/.test(n)) return "prestamo";
  if (/leasing/.test(n)) return "leasing";
  if (/^(baja|de baja|venduto|vendido|inactiv)/.test(n)) return "baja";
  if (/^activ/.test(n) || /^attiv/.test(n)) return "activo";
  return "otro";
}

// "GAMONAL RSL" -> "GAMONAL SRL"; el resto se guarda en mayúsculas.
export function normalizarEmpresa(texto: string): string | null {
  const t = texto.trim().replace(/\s+/g, " ");
  if (!t || /^\?+$/.test(t)) return null;
  const u = t.toUpperCase();
  return u === "GAMONAL RSL" || u === "GAMONAL S.R.L." || u === "GAMONAL S.R.L" ? "GAMONAL SRL" : u;
}

const MARCAS = ["MERCEDES BENZ", "ALFA ROMEO", "LAND ROVER", "VOLKSWAGEN", "CITROEN", "HYUNDAI", "RENAULT", "PEUGEOT", "MERCEDES", "TOYOTA", "SUZUKI", "NISSAN", "SUBARU", "YAMAHA", "HONDA", "LANCIA", "IVECO", "OPEL", "FORD", "FIAT", "AUDI", "SEAT", "SKODA", "KIA", "BMW", "DACIA", "ISUZU", "IZUSU", "PIAGGIO", "VW", "WV"];
const MARCA_ALIAS: Record<string, string> = { VW: "VOLKSWAGEN", WV: "VOLKSWAGEN", IZUSU: "ISUZU", "MERCEDES BENZ": "MERCEDES" };

// "LANCIA YPSILON" -> marca LANCIA, modelo YPSILON. Si la primera palabra no es una marca conocida, todo va a "Modelo". "???" = vacío.
export function separarMezzo(texto: string): { marca: string | null; modelo: string | null } {
  const t = texto.trim().replace(/\s+/g, " ");
  if (!t || /^\?+$/.test(t)) return { marca: null, modelo: null };
  const u = t.toUpperCase();
  for (const m of MARCAS) {
    if (u === m || u.startsWith(m + " ")) {
      const resto = t.slice(m.length).trim();
      return { marca: MARCA_ALIAS[m] ?? m, modelo: resto || null };
    }
  }
  return { marca: null, modelo: t };
}

// Fechas de Excel (Date, serie, texto dd/mm/aaaa, con nombres de mes…): ver lib/fechas.ts.
export const parseFechaImport = parseFechaFlexible;

export type VehiculoImport = {
  targa: string; marca: string | null; modelo: string | null; anio: number | null; tipo: string | null; choferHabitual: string | null;
  gps: "velocity" | "onetrack" | "mock" | null | undefined; // undefined = no se toca; null = automático
  activo: boolean | null; ver: EventApp[]; editar: EventApp[]; // activo null = celda vacía: al crear es sí, al actualizar no se toca
  codigo: string | null; empresa: string | null; estado: EstadoVehiculo | null; estadoNota: string | null; fechaCompra: string | null;
  seguroVence: string | null; seguroNota: string | null; revisionVence: string | null; pendiente: boolean;
  bolloVence: string | null; compania: string | null; coberturaEstado: string | null;
  vacios: string[]; // campos cuya columna existe en el Excel pero la celda viene vacía (solo se borran si el admin lo marca)
};
export type FilaVehiculo = { fila: number; estado: EstadoFila; motivo: string | null; aviso: string | null; targa: string; datos: VehiculoImport | null };
export type ResultadoParseo<T> = { ok: true; filas: T[]; totalFilas: number; columnas: ColumnaInfo[] } | { ok: false; error: string; columnas?: ColumnaInfo[] };

const GPS_VALIDOS = new Set(["velocity", "onetrack", "mock"]);

export function parseVehiculos(matriz: Matriz, existentes: Set<string>, anioMax = new Date().getFullYear() + 1, manual?: Mapeo): ResultadoParseo<FilaVehiculo> {
  const m = mapear(matriz, COLS_VEHICULOS, ["targa", "codigo"], manual);
  if (m.falta) return { ok: false, error: "No encuentro la columna de la placa ni del código (Placa, Matrícula, Targa, Patente, Cod…). Asígnala a mano abajo.", columnas: m.columnas };
  const datos = matriz.slice(m.cabecera + 1).map((f, i) => ({ f, n: m.cabecera + 2 + i })).filter(({ f }) => f.some((c) => String(c ?? "").trim() !== ""));
  if (datos.length > MAX_FILAS) return { ok: false, error: `El archivo tiene ${datos.length} filas con datos; el máximo es ${MAX_FILAS}.`, columnas: m.columnas };
  const vistas = new Map<string, number>();
  const filas: FilaVehiculo[] = datos.map(({ f, n }) => {
    const err = (motivo: string, targa = ""): FilaVehiculo => ({ fila: n, estado: "error", motivo, aviso: null, targa, datos: null });
    const codigoTxt = celda(f, m.cols.codigo);
    const codigo = codigoTxt && !/^\?+$/.test(codigoTxt) ? codigoTxt.toUpperCase().slice(0, 30) : null;
    let targa = canon(celda(f, m.cols.targa));
    let pendiente = false;
    if (!targa) {
      if (!codigo) return err("Falta la placa" + (m.cols.targa === undefined ? " (no hay columna de placa asignada)." : ` (columna «${(matriz[m.cabecera]?.[m.cols.targa] ?? "").trim() || "Placa"}» vacía o con «???»).`));
      targa = `PEND-${canon(codigo)}`;
      pendiente = true;
    }
    if (!pendiente && (targa.length < 5 || targa.length > 10)) return err(`La placa «${celda(f, m.cols.targa)}» no es válida (5 a 10 letras y números).`, targa);
    const clave = canon(targa);
    if (vistas.has(clave)) return err(`${pendiente ? `El código ${codigo}` : `La placa ${targa}`} ya está en la fila ${vistas.get(clave)} de este archivo.`, targa);
    vistas.set(clave, n);
    const txt = (campo: string, max: number): string | null | undefined => {
      const v = celda(f, m.cols[campo]);
      return v.length > max ? undefined : v && !/^\?+$/.test(v) ? v : null;
    };
    let marca = txt("marca", 60); let modelo = txt("modelo", 60); const tipo = txt("tipo", 40); const chofer = txt("chofer", 80);
    if (marca === undefined || modelo === undefined || tipo === undefined || chofer === undefined) return err("Algún texto es demasiado largo.", targa);
    const mezzo = celda(f, m.cols.mezzo);
    if (mezzo) { const sep = separarMezzo(mezzo); marca = marca ?? sep.marca; modelo = modelo ?? sep.modelo; }
    let anio: number | null = null;
    const anioTxt = celda(f, m.cols.anio).replace(/\.0+$/, "");
    if (anioTxt && !/^\?+$/.test(anioTxt)) {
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
    const estadoTxt = celda(f, m.cols.estado);
    const estado = normalizarEstado(estadoTxt);
    const activoTxt = celda(f, m.cols.activo);
    const activo: boolean | null | undefined = activoTxt ? parseSiNo(activoTxt, true) : estado === "baja" ? false : null;
    if (activo === undefined) return err(`Activo «${activoTxt}» no se entiende (usa sí o no).`, targa);
    const fecha = (campo: string): string | null | undefined => parseFechaImport(celda(f, m.cols[campo]));
    const asicTxt = celda(f, m.cols.assicurazione);
    const asicFecha = asicTxt ? parseFechaImport(asicTxt) : null; // «ASSICURAZIONE»: si es una fecha es el vencimiento; si es texto, la compañía
    const fechas = { fechaCompra: fecha("fechaCompra"), inicio: fecha("inicioSeguro"), s1: fecha("semestre1"), s2: fecha("semestre2"), revision: fecha("revision"), seguro: fecha("seguroVence"), bollo: fecha("bolloVence") };
    const titulo = (campo: string) => String(matriz[m.cabecera]?.[m.cols[campo]] ?? "").trim() || campo;
    for (const [campo, v] of Object.entries({ fechaCompra: fechas.fechaCompra, inicioSeguro: fechas.inicio, semestre1: fechas.s1, semestre2: fechas.s2, revision: fechas.revision, seguroVence: fechas.seguro, bolloVence: fechas.bollo })) {
      if (v === undefined) return err(`La fecha «${celda(f, m.cols[campo])}» de la columna «${titulo(campo)}» no se entiende (usa dd/mm/aaaa).`, targa);
    }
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
    const semestres = [fechas.s1, fechas.s2].filter((x): x is string => !!x).sort();
    const seguroVence = fechas.seguro ?? (typeof asicFecha === "string" ? asicFecha : null) ?? semestres.at(-1) ?? null; // manda el vencimiento con nombre propio; el semestral es el último recurso
    const compania = (m.cols.compania !== undefined ? celda(f, m.cols.compania) : asicTxt && asicFecha === undefined ? asicTxt : "").slice(0, 80) || null;
    const avisos: string[] = [];
    // Un vencimiento muy pasado o muy lejano suele ser una columna o una fecha mal puesta.
    const hoy = new Date();
    const coherencia = (nombre: string, v: string | null | undefined) => {
      if (!v) return;
      const anios = (Date.parse(`${v}T00:00:00Z`) - hoy.getTime()) / (365.25 * 86_400_000);
      if (anios < -5 || anios > 10) avisos.push(`${nombre} ${v.split("-").reverse().join("/")} parece incoherente (${anios < 0 ? "pasada hace más de 5 años" : "a más de 10 años"}): revisa la columna.`);
    };
    coherencia("Seguro/RCA", seguroVence); coherencia("Revisión", fechas.revision); coherencia("Bollo", fechas.bollo);
    const sinValor = (campo: string) => campo in m.cols && parseFechaImport(celda(f, m.cols[campo])) === null && celda(f, m.cols[campo]) !== undefined;
    const vacioTxt = (campo: string) => campo in m.cols && (celda(f, m.cols[campo]) === "" || /^[-–—?]+$/.test(celda(f, m.cols[campo])));
    const vacios = [
      ...(["marca", "modelo", "tipo", "anio", "empresa", "codigo"] as const).filter((c) => vacioTxt(c)),
      ...(vacioTxt("chofer") ? ["choferHabitual"] : []), ...(vacioTxt("compania") ? ["compania"] : []), ...(vacioTxt("coberturaEstado") ? ["coberturaEstado"] : []),
      ...(sinValor("seguroVence") ? ["seguroVence"] : []), ...(sinValor("revision") ? ["revisionVence"] : []), ...(sinValor("bolloVence") ? ["bolloVence"] : []), ...(sinValor("fechaCompra") ? ["fechaCompra"] : []),
    ];
    if (pendiente) avisos.push(`Placa pendiente: se guarda con el código ${codigo}; edítala cuando la tengas.`);
    const nota = estadoTxt && !/^\?+$/.test(estadoTxt) && estado !== "activo" ? estadoTxt.slice(0, 300) : null;
    return {
      fila: n, estado: existentes.has(clave) ? "existe" : "nuevo", motivo: null, aviso: avisos.join(" ") || null, targa,
      datos: {
        targa, marca, modelo, anio, tipo, choferHabitual: chofer, gps, activo, ver: uniq([...ver, ...editar]), editar,
        codigo, empresa: normalizarEmpresa(celda(f, m.cols.empresa)), estado, estadoNota: nota, fechaCompra: fechas.fechaCompra ?? null,
        seguroVence, bolloVence: fechas.bollo ?? null, compania, coberturaEstado: celda(f, m.cols.coberturaEstado).slice(0, 80) || null, vacios, seguroNota: fechas.inicio ? `Inicio ${fechas.inicio}${semestres.length ? ` · semestres ${semestres.join(" / ")}` : ""}` : null,
        revisionVence: fechas.revision ?? null, pendiente,
      },
    };
  });
  return { ok: true, filas, totalFilas: datos.length, columnas: m.columnas };
}

// =============== TRABAJADORES ===============
export type TrabajadorImport = {
  nombre: string; apellidos: string | null; puesto: Puesto; telefono: string | null; email: string | null; activo: boolean | null;
  vehiculoHabitual: string | null; notas: string | null; apps: Partial<Record<EventApp, Nivel>>; crearAcceso: boolean;
  rol: "admin" | "oficina" | "lectura" | null;
  area: string | null; cargo: string | null; empresa: string | null; documento: string | null;
  fechaNacimiento: string | null; lugarNacimiento: string | null; nacionalidad: string | null; direccion: string | null;
};
export type FilaTrabajador = {
  fila: number; estado: EstadoFila; motivo: string | null; aviso: string | null; nombre: string; datos: TrabajadorImport | null; existenteId: number | null;
};
export type TrabajadorExistente = { id: number; email: string | null; nombre: string; apellidos: string | null; documento?: string | null };

const PUESTO_ALIAS: Record<string, Puesto> = {
  chofer: "chofer", conductor: "chofer", autista: "chofer", oficina: "oficina", ufficio: "oficina",
  almacen: "almacen", magazzino: "almacen", administrador: "administrador", admin: "administrador", amministratore: "administrador",
};
const ROL_ALIAS: Record<string, TrabajadorImport["rol"]> = {
  admin: "admin", administrador: "admin", oficina: "oficina", lectura: "lectura", "solo lectura": "lectura",
};

// Cargo libre ("Administrativa", "Autista", "Operario de almacén"…) -> puesto del hub. null = no se reconoce.
export function puestoDesdeCargo(texto: string): Puesto | null {
  const n = norm(texto);
  if (!n) return null;
  if (PUESTO_ALIAS[n]) return PUESTO_ALIAS[n];
  if (/administrativ|oficina|ufficio|secretar|contab|recepci|segreter|impiegat|ventas|commercial/.test(n)) return "oficina";
  if (/chofer|conductor|autista|driver|repartidor|transportista|fattorino|camionero/.test(n)) return "chofer";
  if (/almacen|magazzin|bodega|operari|logistic|carretill|mozo/.test(n)) return "almacen";
  if (/admin|gerente|direct|titolare|due[nñ]o|propiet|amministr|ceo|jefe|responsable/.test(n)) return "administrador";
  return null;
}

// Columna que parece contener nombres de personas (2 a 4 palabras con letras) entre las que no se han reconocido.
function columnaDeNombres(matriz: Matriz, cabecera: number, columnas: ColumnaInfo[]): ColumnaInfo | null {
  let mejor: { c: ColumnaInfo; n: number } | null = null;
  for (const c of columnas.filter((x) => !x.campo)) {
    let n = 0;
    for (const f of matriz.slice(cabecera + 1, cabecera + 40)) {
      const v = String(f[c.indice] ?? "").trim();
      if (/^[A-Za-zÀ-ÿ'’.\- ]{4,60}$/.test(v) && v.split(/\s+/).length >= 2 && v.split(/\s+/).length <= 5) n++;
    }
    if (n >= 2 && (!mejor || n > mejor.n)) mejor = { c, n };
  }
  return mejor?.c ?? null;
}

export function parseTrabajadores(matriz: Matriz, existentes: TrabajadorExistente[], manual?: Mapeo): ResultadoParseo<FilaTrabajador> {
  const m = mapear(matriz, COLS_TRABAJADORES, ["nombre", "completo"], manual);
  if (m.falta) {
    const hallazgo = columnaDeNombres(matriz, m.cabecera, m.columnas);
    const encontradas = m.columnas.map((c) => `«${c.titulo || `columna ${c.indice + 1}`}»`).join(", ") || "ninguna";
    return {
      ok: false, columnas: m.columnas,
      error: `No encuentro la columna del nombre. Columnas del archivo: ${encontradas}. ` +
        (hallazgo ? `Parece que «${hallazgo.titulo || `columna ${hallazgo.indice + 1}`}» tiene los nombres: asígnala a «Nombre completo» abajo.` : "Asigna a mano la columna que tiene los nombres (opción «Nombre completo») abajo."),
    };
  }
  const datos = matriz.slice(m.cabecera + 1).map((f, i) => ({ f, n: m.cabecera + 2 + i })).filter(({ f }) => f.some((c) => String(c ?? "").trim() !== ""));
  if (datos.length > MAX_FILAS) return { ok: false, error: `El archivo tiene ${datos.length} filas con datos; el máximo es ${MAX_FILAS}.`, columnas: m.columnas };
  const porEmail = new Map(existentes.filter((e) => e.email).map((e) => [e.email!.toLowerCase(), e]));
  const porDocumento = new Map(existentes.filter((e) => e.documento).map((e) => [canon(e.documento), e]));
  const porNombre = new Map(existentes.map((e) => [norm(nombreCompleto(e)), e]));
  const emailsVistos = new Map<string, number>();
  const docsVistos = new Map<string, number>();
  const nombresVistos = new Map<string, number>();

  const filas = datos.map(({ f, n }): FilaTrabajador => {
    const err = (motivo: string, nombre = ""): FilaTrabajador => ({ fila: n, estado: "error", motivo, aviso: null, nombre, datos: null, existenteId: null });
    const avisos: string[] = [];
    // Nombre: columna «Nombre» (y «Apellidos»), o «Trabajador»/«Nombre completo» con todo junto (se guarda tal cual en Nombre).
    const nombre = celda(f, m.cols.nombre) || celda(f, m.cols.completo);
    if (!nombre) return err(`Falta el nombre (columna «${(matriz[m.cabecera]?.[m.cols.completo ?? m.cols.nombre] ?? "Nombre").trim() || "Nombre"}» vacía).`);
    const apellidos = celda(f, m.cols.apellidos) || null;
    const completo = nombreCompleto({ nombre, apellidos });
    if (nombre.length > 80 || (apellidos ?? "").length > 80) return err("El nombre o los apellidos son demasiado largos.", completo);
    const cargoTxt = celda(f, m.cols.puesto);
    let puesto = puestoDesdeCargo(cargoTxt);
    if (!puesto) {
      puesto = "oficina";
      avisos.push(cargoTxt ? `Cargo «${cargoTxt}» sin equivalente: se guarda como Oficina (el texto queda en Cargo).` : "Sin cargo: se guarda como Oficina.");
    }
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
    const docTxt = celda(f, m.cols.documento);
    const documento = docTxt ? canon(docTxt) : null;
    if (documento && (documento.length < 5 || documento.length > 20)) return err(`El documento «${docTxt}» no es válido (5 a 20 letras y números).`, completo);
    const fn = parseFechaImport(celda(f, m.cols.fechaNacimiento));
    if (fn === undefined) return err(`La fecha de nacimiento «${celda(f, m.cols.fechaNacimiento)}» no se entiende (usa dd/mm/aaaa).`, completo);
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
    const texto = (campo: string, max: number) => celda(f, m.cols[campo]).slice(0, max) || null;

    if (email) {
      if (emailsVistos.has(email)) return err(`El correo ${email} ya está en la fila ${emailsVistos.get(email)} de este archivo.`, completo);
      emailsVistos.set(email, n);
    }
    if (documento) {
      if (docsVistos.has(documento)) return err(`El documento ${documento} ya está en la fila ${docsVistos.get(documento)} de este archivo.`, completo);
      docsVistos.set(documento, n);
    }
    const k = norm(completo);
    if (!email && !documento) {
      if (nombresVistos.has(k)) return err(`${completo} ya está en la fila ${nombresVistos.get(k)} de este archivo.`, completo);
    } else if (nombresVistos.has(k)) avisos.push(`El nombre ${completo} también está en la fila ${nombresVistos.get(k)}: comprueba que no sea la misma persona.`);
    nombresVistos.set(k, n);
    const ex = (email ? porEmail.get(email) : undefined) ?? (documento ? porDocumento.get(documento) : undefined) ?? porNombre.get(k);
    return {
      fila: n, estado: ex ? "existe" : "nuevo", motivo: null, aviso: avisos.join(" ") || null, nombre: completo, existenteId: ex?.id ?? null,
      datos: {
        nombre, apellidos, puesto, telefono, email, activo, vehiculoHabitual, notas, apps, crearAcceso: crear, rol,
        area: texto("area", 80), cargo: cargoTxt ? cargoTxt.slice(0, 80) : null, empresa: texto("empresa", 80), documento,
        fechaNacimiento: fn, lugarNacimiento: texto("lugarNacimiento", 80), nacionalidad: texto("nacionalidad", 60), direccion: texto("direccion", 160),
      },
    };
  });
  return { ok: true, filas, totalFilas: datos.length, columnas: m.columnas };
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
