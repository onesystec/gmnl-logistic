import test from "node:test";
import assert from "node:assert/strict";
import { normalizarEmpresa, normalizarEstado, parseFechaImport, parseTrabajadores, parseVehiculos, separarMezzo, resumen } from "../lib/importar";
import { hojaPorDefecto } from "../lib/importarXlsx";

// Forma real del Excel de GMNL: fila 1 vacía, encabezados en la fila 2, columna A vacía, títulos en italiano/español con espacios sobrantes.
const CAB = ["", "COD", "TARGA", "TIPO ", "MEZZO", "AZIENDA", "DATA AQUISTO/REGISTRO", "INIZIO ASSICURAZIONE", "PRIMO SEMESTRE", "SECONDO SEMESTRE", "REVISIONE", "STATUS", "RESPONSABILE"];
const fila = (cod: string, targa: string, tipo: string, mezzo: string, azienda: string, status = "ACTIVO", extra: string[] = ["", "", "", "", ""]) => ["", cod, targa, tipo, mezzo, azienda, ...extra.slice(0, 5), status, ""];

const placas = Array.from({ length: 28 }, (_, i) => `AB${String(100 + i)}CD`);
const MATRIZ = [
  [],
  CAB,
  ...placas.map((p, i) => fila(`GA${String(i + 1).padStart(3, "0")}`, p, i % 2 ? "FURGONE" : "MACCHINA", i % 3 ? "Peugeot" : "LANCIA YPSILON", i % 5 ? "GAMONAL SRL" : "GAMONAL RSL")),
  fila("GI017", "EL49520", "MOTO", "YAMAHA", "individual"),
  fila("GA006", "???", "FURGONE", "???", "GAMONAL SRL", "EN MECANICA MOTOR MALOGRADO, LUGAR VENEZIA"),
  fila("PI002", "???", "H2 L2", "FIAT DUCATO", "piazza", "FURGON EN PRESTITO PER SERVIZIOS"),
];

test("el Excel real: encabezado en la fila 2, 31 vehículos (29 con placa + 2 pendientes), sin errores", () => {
  const r = parseVehiculos(MATRIZ, new Set());
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.filas.length, 31);
  assert.deepEqual(resumen(r.filas), { nuevos: 31, existentes: 0, errores: 0 });
  assert.equal(r.filas.filter((f) => f.datos?.pendiente).length, 2);
  assert.equal(new Set(r.filas.map((f) => f.targa)).size, 31); // sin duplicados
  assert.ok(r.columnas.every((c) => c.campo || c.titulo === "")); // todas las columnas con título se reconocen
  const moto = r.filas.find((f) => f.targa === "EL49520")!.datos!;
  assert.equal(moto.marca, "YAMAHA");
  assert.equal(moto.tipo, "MOTO");
  assert.equal(moto.empresa, "INDIVIDUAL");
  const pend = r.filas.find((f) => f.datos?.codigo === "GA006")!;
  assert.equal(pend.targa, "PEND-GA006");
  assert.equal(pend.datos!.estado, "en_mecanica");
  assert.match(pend.datos!.estadoNota!, /VENEZIA/);
  assert.ok(pend.aviso);
  assert.equal(r.filas.find((f) => f.datos?.codigo === "PI002")!.datos!.estado, "prestamo");
  assert.equal(r.filas.find((f) => f.datos?.codigo === "GA001")!.datos!.empresa, "GAMONAL SRL"); // RSL -> SRL
});

test("fila totalmente vacía se ignora; '???' sin código es error que dice qué columna", () => {
  const r = parseVehiculos([[], CAB, new Array(13).fill(""), fila("", "???", "FURGONE", "FIAT", "x")], new Set());
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.filas.length, 1);
  assert.equal(r.filas[0].estado, "error");
  assert.match(r.filas[0].motivo!, /TARGA/);
});

test("seguro y revisión: fechas de Excel (serial, dd/mm/aaaa)", () => {
  const m = [[], CAB, ["", "GA001", "AB123CD", "MACCHINA", "FIAT PUNTO", "GAMONAL SRL", "15/03/2020", "01/01/2026", "30/06/2026", "31/12/2026", "45657", "ACTIVO", "Ana"]];
  const r = parseVehiculos(m, new Set());
  assert.ok(r.ok);
  if (!r.ok) return;
  const d = r.filas[0].datos!;
  assert.equal(d.fechaCompra, "2020-03-15");
  assert.equal(d.seguroVence, "2026-12-31");
  assert.match(d.seguroNota!, /Inicio 2026-01-01/);
  assert.equal(d.revisionVence, "2024-12-31");
  assert.equal(d.choferHabitual, "Ana");
});

test("asignación manual de columnas", () => {
  const m = [["X", "Matrícula del coche", "Notas raras"], ["", "ab123cd", "hola"]];
  const r = parseVehiculos(m, new Set(), undefined, { "0": "targa", "1": "" });
  assert.ok(r.ok);
  const sin = parseVehiculos([["X", "Y"], ["a", "b"]], new Set());
  assert.ok(!sin.ok && sin.columnas!.length === 2);
});

test("trabajadores: encabezados en italiano", () => {
  const r = parseTrabajadores([[], ["Nome", "Cognome", "Ruolo", "Cellulare", "Mail"], ["Luca", "Rossi", "autista", "333 1", "luca@x.it"]], []);
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.filas[0].datos?.puesto, "chofer");
});

test("auxiliares", () => {
  assert.deepEqual(separarMezzo("LANCIA YPSILON"), { marca: "LANCIA", modelo: "YPSILON" });
  assert.deepEqual(separarMezzo("Peugeot"), { marca: "PEUGEOT", modelo: null });
  assert.deepEqual(separarMezzo("WV Crafter"), { marca: "VOLKSWAGEN", modelo: "Crafter" });
  assert.deepEqual(separarMezzo("Zorro 3000"), { marca: null, modelo: "Zorro 3000" });
  assert.deepEqual(separarMezzo("???"), { marca: null, modelo: null });
  assert.equal(normalizarEstado("CONTRATO DE LEASING FIRMADO POR GAMONAL SRL"), "leasing");
  assert.equal(normalizarEstado("ACTIVA"), "activo");
  assert.equal(normalizarEstado("lo que sea"), "otro");
  assert.equal(normalizarEmpresa("gamonal rsl"), "GAMONAL SRL");
  assert.equal(parseFechaImport("31/02/2026"), undefined);
  assert.equal(parseFechaImport(""), null);
  assert.equal(hojaPorDefecto([{ nombre: "GAMONAL SRL", filas: 9 }, { nombre: "TOTAL GMNL", filas: 31 }, { nombre: "PIAZZA", filas: 2 }]), "TOTAL GMNL");
  assert.equal(hojaPorDefecto([{ nombre: "A", filas: 3 }, { nombre: "B", filas: 9 }]), "B");
});
