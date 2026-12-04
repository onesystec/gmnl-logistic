import ExcelJS from "exceljs";
import { fechaDeDate } from "./fechas";
import { MAX_BYTES, MAX_FILAS, parseCsv, type Matriz } from "./importar";

const MAX_DESCOMPRIMIDO = 40 * 1024 * 1024; // un .xlsx es un zip: se rechaza si dice que ocupa muchísimo al abrirse
const MAX_COLUMNAS = 40;

// Suma lo que ocuparía el zip descomprimido leyendo su índice (sin abrirlo). Protege de archivos "bomba".
export function tamanoDescomprimido(b: Buffer): number {
  let total = 0;
  for (let i = 0; i + 46 <= b.length; i++) {
    if (b.readUInt32LE(i) === 0x02014b50) total += b.readUInt32LE(i + 24);
  }
  return total;
}

export type Hoja = { nombre: string; filas: number };
export type Lectura = { ok: true; matriz: Matriz; hojas: Hoja[]; hoja: string } | { ok: false; error: string };

// Texto de una celda. Las fechas reales de Excel llegan como AAAA-MM-DD (en UTC, sin correr un día), también cuando son el resultado de una fórmula.
const textoCelda = (c: ExcelJS.Cell): string => {
  let v: unknown = c.value;
  if (v && typeof v === "object" && !(v instanceof Date)) {
    const o = v as { result?: unknown; richText?: { text: string }[]; text?: unknown; hyperlink?: unknown };
    if ("result" in o && o.result !== undefined && o.result !== null) v = o.result; // fórmula: vale su resultado
    else if (Array.isArray(o.richText)) v = o.richText.map((r) => r.text).join("");
    else if (typeof o.text === "string") v = o.text;
  }
  if (v instanceof Date) return fechaDeDate(v) ?? "";
  // Un número con formato de fecha (p. ej. resultado de una fórmula) es una fecha: serie de Excel -> AAAA-MM-DD.
  if (typeof v === "number" && v > 20000 && v < 80000 && typeof c.numFmt === "string" && /[dy]/i.test(c.numFmt) && !/[#0]/.test(c.numFmt)) return fechaDeDate(new Date(Date.UTC(1899, 11, 30) + Math.floor(v) * 86_400_000)) ?? String(v);
  if (typeof v === "number" && Number.isFinite(v)) return Number.isInteger(v) ? String(v) : String(Math.round(v * 1e6) / 1e6);
  if (typeof v === "string") return v.trim();
  if (v === null || v === undefined) return "";
  return String(c.text ?? "").trim();
};

// Hoja por defecto: la llamada "TOTAL…" si existe; si no, la que tiene más filas con datos.
export function hojaPorDefecto(hojas: Hoja[]): string | null {
  return (hojas.find((h) => /total/i.test(h.nombre) && h.filas > 0) ?? [...hojas].sort((a, b) => b.filas - a.filas)[0])?.nombre ?? null;
}

// Lee el archivo subido en memoria (no se guarda en ningún sitio). Acepta .xlsx y .csv. `hoja`: nombre de la hoja a leer.
export async function leerMatriz(nombre: string, datos: Buffer, hoja?: string): Promise<Lectura> {
  if (datos.length === 0) return { ok: false, error: "El archivo está vacío." };
  if (datos.length > MAX_BYTES) return { ok: false, error: "El archivo pesa más de 2 MB." };
  const n = nombre.toLowerCase();
  if (n.endsWith(".csv")) return { ok: true, matriz: parseCsv(datos.toString("utf8")).slice(0, MAX_FILAS + 10), hojas: [{ nombre: "CSV", filas: 0 }], hoja: "CSV" };
  if (!n.endsWith(".xlsx")) return { ok: false, error: "Sube un archivo Excel (.xlsx) o un CSV." };
  if (datos.length < 4 || datos.readUInt32LE(0) !== 0x04034b50) return { ok: false, error: "El archivo no parece un Excel .xlsx válido." };
  if (tamanoDescomprimido(datos) > MAX_DESCOMPRIMIDO) return { ok: false, error: "El archivo es demasiado grande al abrirse." };
  try {
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(datos as unknown as Parameters<typeof wb.xlsx.load>[0]);
    if (wb.worksheets.length === 0) return { ok: false, error: "El Excel no tiene hojas." };
    const hojas: Hoja[] = wb.worksheets.map((w) => ({ nombre: w.name, filas: w.actualRowCount }));
    const elegida = hoja && hojas.some((h) => h.nombre === hoja) ? hoja : hojaPorDefecto(hojas)!;
    const ws = wb.getWorksheet(elegida)!;
    const filas = Math.min(ws.rowCount, MAX_FILAS + 30);
    const cols = Math.min(ws.columnCount, MAX_COLUMNAS);
    const matriz: Matriz = [];
    for (let r = 1; r <= filas; r++) {
      const row = ws.getRow(r);
      const fila: string[] = [];
      for (let c = 1; c <= cols; c++) fila.push(textoCelda(row.getCell(c)));
      matriz.push(fila);
    }
    return { ok: true, matriz, hojas, hoja: elegida };
  } catch {
    return { ok: false, error: "No se pudo leer el Excel. Comprueba que no esté protegido con contraseña ni dañado." };
  }
}

const estiloCabecera = (ws: ExcelJS.Worksheet) => {
  const fila = ws.getRow(1);
  fila.font = { bold: true, color: { argb: "FFFFFFFF" } };
  fila.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B2A4A" } }; });
  ws.views = [{ state: "frozen", ySplit: 1 }];
};

async function aBuffer(wb: ExcelJS.Workbook): Promise<Buffer> {
  return Buffer.from(await wb.xlsx.writeBuffer());
}

export async function plantillaFlota(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Vehículos");
  ws.columns = [
    { header: "Placa", width: 14 }, { header: "Marca", width: 14 }, { header: "Modelo", width: 16 }, { header: "Año", width: 8 },
    { header: "Tipo", width: 14 }, { header: "Chofer habitual", width: 20 }, { header: "GPS", width: 14 }, { header: "Apps", width: 28 },
    { header: "Apps editar", width: 20 }, { header: "Activo", width: 8 },
  ];
  estiloCabecera(ws);
  ws.addRow(["AB123CD", "Fiat", "Ducato", 2021, "Furgón", "Ana Pérez", "onetrack", "farmacia, trasporti", "trasporti", "sí"]);
  ws.addRow(["EF456GH", "Iveco", "Daily", 2019, "Furgón", "", "automático", "todas", "", "sí"]);
  const ayuda = wb.addWorksheet("Instrucciones");
  ayuda.columns = [{ header: "Columna", width: 18 }, { header: "Qué poner", width: 90 }];
  estiloCabecera(ayuda);
  [
    ["Placa", "Obligatoria. Se limpian espacios y guiones: «ab-123 cd» y «AB123CD» son la misma."],
    ["Marca / Modelo / Tipo", "Texto libre (hasta 60 / 60 / 40 caracteres)."],
    ["Año", "Opcional. Cuatro cifras, por ejemplo 2021."],
    ["Chofer habitual", "Opcional. Nombre de la persona."],
    ["GPS", "Opcional. velocity, onetrack, mock o automático. Vacío = no cambiar."],
    ["Apps", "Opcional. En qué apps aparece (Ver): farmacia, trasporti, onetrack, finanzas, secretary, o «todas». Varias separadas por coma."],
    ["Apps editar", "Opcional. Apps que además pueden editarlo (incluye Ver)."],
    ["Activo", "Opcional. sí o no. Vacío = sí."],
    ["Importante", "Si la placa ya existe, puedes elegir omitirla o actualizarla al importar. Las celdas vacías no borran datos."],
  ].forEach((f) => ayuda.addRow(f));
  return aBuffer(wb);
}

export async function plantillaTrabajadores(): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Trabajadores");
  ws.columns = [
    { header: "Nombre completo", width: 24 }, { header: "Cargo", width: 16 }, { header: "Área", width: 16 }, { header: "Teléfono", width: 16 },
    { header: "Email", width: 28 }, { header: "Codice fiscale", width: 20 }, { header: "Fecha de nacimiento", width: 18 }, { header: "Nacionalidad", width: 14 },
    { header: "Estado", width: 10 }, { header: "Vehículo habitual", width: 18 }, { header: "Apps", width: 30 }, { header: "Crear acceso", width: 14 }, { header: "Rol", width: 12 }, { header: "Notas", width: 24 },
  ];
  estiloCabecera(ws);
  ws.addRow(["Ana Pérez", "Chofer", "Reparto Norte", "333 111 2222", "ana@ejemplo.com", "PRZNAA85A41F205X", "01/01/1985", "Peruana", "activo", "AB123CD", "farmacia:ver, trasporti:editar", "no", "", ""]);
  ws.addRow(["Luis Gómez", "Administrativo", "Oficina", "", "luis@ejemplo.com", "", "", "", "activo", "", "todas:ver", "sí", "oficina", "Administración"]);
  const ayuda = wb.addWorksheet("Instrucciones");
  ayuda.columns = [{ header: "Columna", width: 22 }, { header: "Qué poner", width: 90 }];
  estiloCabecera(ayuda);
  [
    ["Nombre completo", "Obligatorio. Nombre y apellidos juntos («Trabajador», «Dipendente», «Nominativo»…) o en dos columnas «Nombre» y «Apellidos». Se guarda tal cual."],
    ["Cargo", "chofer / autista, oficina / administrativo, almacén / magazzino, administrador / gerente. Si no se reconoce se guarda como Oficina y el texto queda en el perfil."],
    ["Área", "Departamento, reparto, sede o zona (texto libre)."],
    ["Teléfono / Email", "Opcionales. El correo sirve también para reconocer a quien ya existe."],
    ["Codice fiscale / documento", "Opcional. Identifica a la persona: no puede repetirse."],
    ["Fecha de nacimiento / Nacionalidad", "Opcionales. Fecha como dd/mm/aaaa."],
    ["Estado", "activo o inactivo. Vacío = activo."],
    ["Vehículo habitual", "Opcional. La placa."],
    ["Apps", "Opcional. app o app:nivel, separadas por coma. Niveles: ver, editar, admin (sin nivel = ver). «todas:ver» pone el mismo nivel en las cinco."],
    ["Crear acceso", "sí o no. Solo se crea si quien importa marca la casilla «Crear accesos» en la pantalla y la fila tiene correo. La contraseña temporal se muestra UNA vez al terminar."],
    ["Rol", "Opcional: admin, oficina o solo lectura."],
    ["Columnas con otros nombres", "No hace falta renombrar: el importador reconoce español, italiano e inglés («N°» se ignora) y en la vista previa puedes asignar cualquier columna a mano."],
    ["Importante", "Si la persona ya existe (mismo correo, codice fiscale o nombre), puedes omitirla o actualizarla al importar."],
  ].forEach((f) => ayuda.addRow(f));
  return aBuffer(wb);
}
