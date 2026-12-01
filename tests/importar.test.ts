import test from "node:test";
import assert from "node:assert/strict";
import { MAX_FILAS, norm, parseApps, parseCsv, parseSiNo, parseTrabajadores, parseVehiculos, resumen } from "../lib/importar";

const V = (...filas: string[][]) => [["Placa", "Marca", "Modelo", "Año", "Tipo", "Chofer habitual", "GPS", "Apps", "Apps editar", "Activo"], ...filas];

test("los títulos se reconocen sin acentos ni mayúsculas", () => {
  assert.equal(norm("  Matrícula "), "matricula");
  assert.equal(norm("Año"), "ano");
});

test("vehículos: placa limpia, marca, modelo, año, GPS y apps", () => {
  const r = parseVehiculos(V(["ab-123 cd", "Fiat", "Ducato", "2021", "Furgón", "Ana", "OneTrack", "farmacia, trasporti", "trasporti", "sí"]), new Set());
  assert.ok(r.ok);
  if (!r.ok) return;
  const f = r.filas[0];
  assert.equal(f.estado, "nuevo");
  assert.equal(f.datos?.targa, "AB123CD");
  assert.equal(f.datos?.anio, 2021);
  assert.equal(f.datos?.gps, "onetrack");
  assert.deepEqual(f.datos?.ver.sort(), ["farmacia", "trasporti"]);
  assert.deepEqual(f.datos?.editar, ["trasporti"]);
  assert.equal(f.datos?.activo, true);
});

test("vehículos: la placa de un vehículo que ya existe sale como 'existe', aunque venga escrita distinto", () => {
  const r = parseVehiculos(V(["AB 123 CD", "", "", "", "", "", "", "", "", ""]), new Set(["AB123CD"]));
  assert.ok(r.ok);
  if (r.ok) { assert.equal(r.filas[0].estado, "existe"); assert.equal(r.filas[0].datos?.activo, null); }
});

test("vehículos: errores con número de fila y motivo", () => {
  const r = parseVehiculos(V(["", "Fiat", "", "", "", "", "", "", "", ""], ["AB1", "", "", "", "", "", "", "", "", ""], ["XY123ZW", "", "", "1800", "", "", "", "", "", ""],
    ["QQ111QQ", "", "", "", "", "", "satelite", "", "", ""], ["WW222WW", "", "", "", "", "", "", "marte", "", ""]), new Set());
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.filas.map((f) => [f.fila, f.estado]), [[2, "error"], [3, "error"], [4, "error"], [5, "error"], [6, "error"]]);
  assert.match(r.filas[0].motivo ?? "", /placa/i);
  assert.match(r.filas[2].motivo ?? "", /año/i);
  assert.match(r.filas[3].motivo ?? "", /GPS/);
  assert.match(r.filas[4].motivo ?? "", /App desconocida/);
});

test("vehículos: una placa repetida en el archivo da error en la segunda", () => {
  const r = parseVehiculos(V(["AB123CD"], ["ab 123 cd"]), new Set());
  assert.ok(r.ok);
  if (r.ok) { assert.equal(r.filas[1].estado, "error"); assert.match(r.filas[1].motivo ?? "", /fila 2/); }
});

test("sin columna de placa se explica qué falta", () => {
  const r = parseVehiculos([["Marca", "Modelo"], ["Fiat", "Ducato"]], new Set());
  assert.equal(r.ok, false);
});

test("se acepta que la cabecera no esté en la primera fila, y se ignoran las filas vacías", () => {
  const r = parseVehiculos([["Listado de flota"], [""], ["Placa", "Marca"], ["AB123CD", "Fiat"], ["", ""], ["EF456GH", "Iveco"]], new Set());
  assert.ok(r.ok);
  if (r.ok) assert.deepEqual(r.filas.map((f) => f.fila), [4, 6]);
});

test("el límite de filas", () => {
  const filas = Array.from({ length: MAX_FILAS + 1 }, (_, i) => [`AB${String(100000 + i)}`]);
  const r = parseVehiculos([["Placa"], ...filas], new Set());
  assert.equal(r.ok, false);
});

test("apps: nombres, alias, niveles y 'todas'", () => {
  const r = parseApps("farmacia:ver, One Driver Express:editar, todas");
  assert.ok(Array.isArray(r));
  if (Array.isArray(r)) {
    assert.deepEqual(r[0], { apps: ["farmacia"], nivel: "ver", error: null });
    assert.deepEqual(r[1].apps, ["trasporti"]);
    assert.equal(r[1].nivel, "editar");
    assert.equal(r[2].apps.length, 5);
  }
  assert.ok("error" in (parseApps("farmacia:jefe") as object));
});

test("sí y no", () => {
  assert.equal(parseSiNo("Sí", false), true);
  assert.equal(parseSiNo("NO", true), false);
  assert.equal(parseSiNo("", true), true);
  assert.equal(parseSiNo("quizá", true), undefined);
});

const T = (...filas: string[][]) => [["Nombre", "Apellidos", "Puesto", "Teléfono", "Email", "Estado", "Vehículo habitual", "Apps", "Crear acceso", "Rol", "Notas"], ...filas];

test("trabajadores: fila completa", () => {
  const r = parseTrabajadores(T(["Ana", "Pérez", "Chofer", "333 111", "ANA@X.IT", "activo", "ab-123-cd", "farmacia:ver, trasporti:editar", "sí", "", "nota"]), []);
  assert.ok(r.ok);
  if (!r.ok) return;
  const d = r.filas[0].datos!;
  assert.equal(r.filas[0].estado, "nuevo");
  assert.equal(d.email, "ana@x.it");
  assert.equal(d.puesto, "chofer");
  assert.equal(d.vehiculoHabitual, "AB123CD");
  assert.deepEqual(d.apps, { farmacia: "ver", trasporti: "editar" });
  assert.equal(d.crearAcceso, true);
});

test("trabajadores: reconoce a quien ya existe por correo, o por nombre si no hay correo", () => {
  const ex = [{ id: 7, email: "ana@x.it", nombre: "Ana", apellidos: "Pérez" }, { id: 8, email: null, nombre: "Luis", apellidos: "Gómez" }];
  const r = parseTrabajadores(T(["Ana María", "P", "oficina", "", "ana@x.it"], ["luis", "gomez", "almacén"], ["Nuevo", "", "chofer"]), ex);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.filas.map((f) => [f.estado, f.existenteId]), [["existe", 7], ["existe", 8], ["nuevo", null]]);
  assert.deepEqual(resumen(r.filas), { nuevos: 1, existentes: 2, errores: 0 });
});

test("trabajadores: errores claros", () => {
  const r = parseTrabajadores(T(["", "", "chofer"], ["Ana", "", "jefe"], ["Luis", "", "chofer", "", "no-es-correo"], ["Eva", "", "chofer", "", "", "", "", "", "sí"],
    ["Pedro", "", "chofer", "", "p@x.it"], ["Pedro2", "", "chofer", "", "p@x.it"]), []);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.filas.map((f) => f.estado), ["error", "nuevo", "error", "error", "nuevo", "error"]);
  assert.match(r.filas[0].motivo ?? "", /nombre/i);
  assert.equal(r.filas[1].datos?.puesto, "administrador"); // «jefe» se reconoce como administrador
  assert.match(r.filas[2].motivo ?? "", /correo/i);
  assert.match(r.filas[3].motivo ?? "", /hace falta el correo/i);
  assert.match(r.filas[5].motivo ?? "", /fila 6|fila 5/);
});

test("CSV con punto y coma, comillas y BOM", () => {
  const m = parseCsv('﻿Placa;Marca\r\n"AB;123CD";"Fiat ""X"""\n');
  assert.deepEqual(m, [["Placa", "Marca"], ["AB;123CD", 'Fiat "X"']]);
});
