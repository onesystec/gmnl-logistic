import test from "node:test";
import assert from "node:assert/strict";
import ExcelJS from "exceljs";
import { fechaDeDate, parseFechaFlexible } from "../lib/fechas";
import { parseVehiculos } from "../lib/importar";
import { diffVehiculo, textoCambios, type VehiculoActual } from "../lib/importarDiff";
import { leerMatriz } from "../lib/importarXlsx";

test("fechas: todos los formatos que llegan de Excel y de texto", () => {
  const ok: [string, string][] = [
    ["01/12/2026", "2026-12-01"], ["1-12-2026", "2026-12-01"], ["01.12.2026", "2026-12-01"], ["1/12/26", "2026-12-01"], ["2026-12-01", "2026-12-01"],
    ["2026-12-01T00:00:00.000Z", "2026-12-01"], ["46357", "2026-12-01"], ["46357.0", "2026-12-01"],
    ["Tue Dec 01 2026 00:00:00 GMT+0000 (Coordinated Universal Time)", "2026-12-01"],
    ["1 dicembre 2026", "2026-12-01"], ["01-dic-26", "2026-12-01"], ["1 de diciembre de 2026", "2026-12-01"], ["15 mar 2027", "2027-03-15"], ["3 ottobre 2026", "2026-10-03"],
  ];
  for (const [t, esperado] of ok) assert.equal(parseFechaFlexible(t), esperado, t);
  for (const v of ["", "  ", "-", "—", "n/d", "N/A", "???"]) assert.equal(parseFechaFlexible(v), null, `vacío: ${v}`);
  for (const v of ["31/02/2026", "pronto", "13/13/2026", "1 foo 2026"]) assert.equal(parseFechaFlexible(v), undefined, `no válida: ${v}`);
});

test("una fecha real de Excel se toma en UTC, sin correr un día", () => {
  assert.equal(fechaDeDate(new Date(Date.UTC(2026, 11, 1))), "2026-12-01");
  assert.equal(fechaDeDate(new Date("invalid")), null);
});

test("celdas de un .xlsx: Date, resultado de fórmula y número llegan como fecha; nada de «Tue Dec 01…»", async () => {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet("Flota");
  ws.addRow(["TARGA", "SCADENZA RCA", "SCADENZA REVISIONE", "SCADENZA BOLLO"]);
  const serial = Math.round((Date.UTC(2026, 11, 1) - Date.UTC(1899, 11, 30)) / 86_400_000);
  ws.addRow(["AB123CD", new Date(Date.UTC(2026, 11, 1)), { formula: "B2+30", result: new Date(Date.UTC(2026, 11, 31)) }, serial]);
  ws.addRow(["EF456GH", "01/01/2027", null, "-"]);
  const buf = Buffer.from(await wb.xlsx.writeBuffer());
  const l = await leerMatriz("flota.xlsx", buf);
  assert.ok(l.ok);
  if (!l.ok) return;
  assert.equal(l.matriz[1][1], "2026-12-01");
  assert.ok(["2026-12-31", String(serial + 30)].includes(l.matriz[1][2]), l.matriz[1][2]); // fórmula: fecha o su número de serie (ambos se entienden)
  assert.equal(l.matriz[1][3], String(serial));
  assert.ok(l.matriz.flat().every((c) => !/GMT/.test(c)));
  const r = parseVehiculos(l.matriz, new Set(["AB123CD"]));
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.filas[0].estado, "existe");
  assert.deepEqual([r.filas[0].datos!.seguroVence, r.filas[0].datos!.revisionVence, r.filas[0].datos!.bolloVence], ["2026-12-01", "2026-12-31", "2026-12-01"]);
  assert.equal(r.filas[1].datos!.seguroVence, "2027-01-01");
  assert.equal(r.filas[1].datos!.bolloVence, null);
});

const CAB = ["", "COD", "TARGA", "MEZZO", "DATA AQUISTO/REGISTRO", "SCADENZA RCA", "SCADENZA REVISIONE", "SCADENZA BOLLO", "COMPAGNIA", "IMMATRICOLAZIONE"];
const fila = (i: number, rca: string, rev = "15/05/2027", bollo = "30/09/2027") => ["", `GA${String(i).padStart(3, "0")}`, `AB${100 + i}CD`, "FIAT DOBLO", "01/01/2020", rca, rev, bollo, "Generali", "05/05/2013"];

test("31 filas: se asigna cada fecha a SU vencimiento por el nombre de la cabecera; compra e immatricolazione no son vencimientos", () => {
  const filas = Array.from({ length: 31 }, (_, i) => fila(i + 1, i % 2 ? "Tue Dec 01 2026 00:00:00 GMT+0000 (UTC)" : "01/12/2026"));
  const r = parseVehiculos([[], CAB, ...filas], new Set(filas.map((f) => f[2])));
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.filas.length, 31);
  assert.ok(r.filas.every((f) => f.estado === "existe" && !f.motivo));
  assert.deepEqual(r.columnas.filter((c) => c.titulo).map((c) => [c.titulo, c.campo]), [
    ["COD", "codigo"], ["TARGA", "targa"], ["MEZZO", "mezzo"], ["DATA AQUISTO/REGISTRO", "fechaCompra"], ["SCADENZA RCA", "seguroVence"],
    ["SCADENZA REVISIONE", "revision"], ["SCADENZA BOLLO", "bolloVence"], ["COMPAGNIA", "compania"], ["IMMATRICOLAZIONE", null],
  ]);
  const d = r.filas[0].datos!;
  assert.equal(d.seguroVence, "2026-12-01");
  assert.equal(d.revisionVence, "2027-05-15");
  assert.equal(d.bolloVence, "2027-09-30");
  assert.equal(d.fechaCompra, "2020-01-01"); // la compra no se confunde con un vencimiento
  assert.equal(d.compania, "Generali");
  assert.equal(r.filas[1].datos!.seguroVence, "2026-12-01");
});

test("aviso ámbar si un vencimiento parece incoherente; la fecha ilegible dice en qué columna", () => {
  const r = parseVehiculos([CAB, fila(1, "01/12/2015"), fila(2, "01/12/2040"), fila(3, "mañana")], new Set());
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.match(r.filas[0].aviso ?? "", /Seguro\/RCA .* incoherente \(pasada hace más de 5 años\)/);
  assert.match(r.filas[1].aviso ?? "", /a más de 10 años/);
  assert.equal(r.filas[2].estado, "error");
  assert.match(r.filas[2].motivo ?? "", /columna «SCADENZA RCA»/);
});

const actual: VehiculoActual = { marca: "FIAT", modelo: "DOBLO", anio: 2013, tipo: "FURGONE", choferHabitual: "Ana", codigo: "GA001", empresa: "GAMONAL SRL", estado: "activo", fechaCompra: "2020-01-01", companiaSeguro: "Axa", activo: true, docs: [{ tipo: "seguro", vence: "2025-12-01" }, { tipo: "revision", vence: "2026-05-15" }] };

test("actualizar: «antes → después» solo de lo que cambia; lo vacío no pisa lo que hay salvo que se marque", () => {
  const r = parseVehiculos([CAB.slice(0, 2).concat(["TARGA", "SCADENZA RCA", "SCADENZA REVISIONE", "SCADENZA BOLLO", "COMPAGNIA"]), ["", "GA001", "AB101CD", "01/12/2026", "15/05/2026", "", ""]], new Set(["AB101CD"]));
  assert.ok(r.ok);
  if (!r.ok) return;
  const d = r.filas[0].datos!;
  const sin = diffVehiculo(d, actual, false);
  assert.equal(textoCambios(sin), "Seguro / RCA vence: 01/12/2025 → 01/12/2026");
  const con = diffVehiculo(d, actual, true);
  assert.match(textoCambios(con), /Compañía de seguros: Axa → —/);
  assert.equal(con.find((c) => c.campo === "bolloVence"), undefined); // no había bollo: nada que borrar
  assert.equal(textoCambios(diffVehiculo({ ...d, seguroVence: "2025-12-01" }, actual, false)), "Sin cambios");
});

// Cabeceras tal como las escribe Emerson (mayúsculas, espacios, puntos y acentos variados): todas deben reconocerse.
const caso = (titulo: string) => {
  const r = parseVehiculos([["TARGA", titulo], ["AB123CD", "x"]], new Set());
  assert.ok(r.ok);
  return r.ok ? r.columnas.find((c) => c.titulo === titulo)?.campo ?? null : null;
};

test("cabeceras del seguro: SCADENZA RCA, Compagnia RCA, Stato copertura RCA y todas sus variantes", () => {
  for (const t of ["SCADENZA RCA", "scadenza rca", "Scadenza  R.C.A.", "SCADENZA   RCA ", "Scadenza Assicurazione", "DATA SCADENZA RCA", "Scad. RCA", "Fine copertura", "Vencimiento seguro", "VENCIMIENTO RCA"]) assert.equal(caso(t), "seguroVence", t);
  for (const t of ["Compagnia RCA", "COMPAGNIA RCA", "compagnia  rca", "Compagnia assicurazione", "Compagnia Assicurativa", "Compagnia", "Aseguradora"]) assert.equal(caso(t), "compania", t);
  for (const t of ["Stato copertura RCA", "STATO COPERTURA RCA", "Stato RCA", "Copertura", "Estado cobertura", "Estado RCA"]) assert.equal(caso(t), "coberturaEstado", t);
  assert.equal(caso("SCADENZA REVISIONE"), "revision");
  assert.equal(caso("Scadenza Bollo"), "bolloVence");
});

test("las tres columnas del seguro se importan: vencimiento, compañía y estado de la cobertura", () => {
  const r = parseVehiculos([["TARGA", "SCADENZA RCA", "Compagnia RCA", "Stato copertura RCA"], ["AB123CD", "01/12/2026", "Generali", "ATTIVA"], ["EF456GH", "", "-", ""]], new Set(["AB123CD"]));
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.columnas.map((c) => c.campo), ["targa", "seguroVence", "compania", "coberturaEstado"]);
  assert.deepEqual([r.filas[0].datos!.seguroVence, r.filas[0].datos!.compania, r.filas[0].datos!.coberturaEstado], ["2026-12-01", "Generali", "ATTIVA"]);
  assert.equal(r.filas.every((f) => f.estado !== "error"), true); // vacío o «-» no es error
  const base: VehiculoActual = { marca: null, modelo: null, anio: null, tipo: null, choferHabitual: null, codigo: null, empresa: null, estado: null, fechaCompra: null, companiaSeguro: "Axa", estadoCobertura: "SCADUTA", activo: true, docs: [] };
  assert.match(textoCambios(diffVehiculo(r.filas[0].datos!, base, false)), /Estado de la cobertura RCA: SCADUTA → ATTIVA/);
});
