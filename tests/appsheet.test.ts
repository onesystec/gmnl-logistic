import test from "node:test";
import assert from "node:assert/strict";
import { buscarArchivo, coincideNombre, emparejar, fechaAppsheet, leerPersonas, leerVehiculos, parseCsv } from "../lib/appsheet";

test("appsheet: CSV con comillas y fechas dd/mm/aaaa", () => {
  assert.deepEqual(parseCsv('a,"b, c",d\n1,"x ""y""",3\n'), [["a", "b, c", "d"], ["1", 'x "y"', "3"]]);
  assert.equal(fechaAppsheet("28/04/2029"), "2029-04-28");
  assert.equal(fechaAppsheet("31/13/2029"), null);
  assert.equal(fechaAppsheet(""), null);
});

test("appsheet: nombres parecidos coinciden, distintos no", () => {
  assert.ok(coincideNombre("César Plúa", "CESAR PLUA"));
  assert.ok(coincideNombre("Mauro Agostinelli", "MAURO AGOSTINELLLI"));
  assert.ok(coincideNombre("Angelo Villareal", "ANGELO VILLAREAL"));
  assert.ok(!coincideNombre("Luis Poma", "LUIS ARROYO"));
  assert.ok(!coincideNombre("Alberto", "ALBERTO GOMEZ")); // una sola palabra no basta
  const m = emparejar([{ id: 1, nombre: "Luis Poma" }, { id: 2, nombre: "Jean Paul Sosa" }], [
    { fila: 3, nombre: "LUIS POMA" }, { fila: 4, nombre: "JEAN PAUL SOSA" }, { fila: 5, nombre: "JEAN ALVARADO" },
  ] as never);
  assert.equal(m.get(1), 3);
  assert.equal(m.get(2), 4);
});

test("appsheet: lee personas (Hoja 1) y vehículos (Hoja 2) con sus documentos", () => {
  const p = leerPersonas(parseCsv(",\nNOMBRE,CARGO,ESTADO,CUMPLEAÑOS,IMAGEN,PATENTE,SCADENZA PATENTE,TELEFONO\nMARVIN CASTILLO,CHOFER,ACTIVO,09/09/1990,Hoja 1_Images/G008.png,Hoja 1_Files_/G008.PATENTE.pdf,28/04/2036,+39 333\n"))!;
  assert.equal(p.length, 1);
  assert.equal(p[0].nacimiento, "1990-09-09");
  assert.deepEqual(p[0].docs, [{ tipo: "patente", archivo: "Hoja 1_Files_/G008.PATENTE.pdf", vence: "2036-04-28" }]);
  const v = leerVehiculos(parseCsv("TARGA,MODELO,IMAGEN,LIBRETO ,ASEGURAZIONE,AÑO,ASEGURAZIONE,R.TECNICA\ner 643 vy,FIAT DOBLO,Hoja 2_Images/F001.png,Hoja 2_Files_/F001.LIBRETO.pdf,Hoja 2_Files_/F001.ASEG.pdf,2015,17/10/2026,31/03/2026\n"))!;
  assert.equal(v[0].targa, "ER643VY");
  assert.equal(v[0].anio, 2015);
  assert.deepEqual(v[0].docs.map((d) => [d.tipo, d.vence]), [["libretto", null], ["seguro", "2026-10-17"], ["revision", "2026-03-31"]]);
  assert.equal(buscarArchivo([{ ruta: "appsheet/Hoja 1_Files_/G008.PATENTE.pdf" }], "Hoja 1_Files_/G008.PATENTE.pdf")?.ruta, "appsheet/Hoja 1_Files_/G008.PATENTE.pdf");
});
