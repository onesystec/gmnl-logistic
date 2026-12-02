import test from "node:test";
import assert from "node:assert/strict";
import { planificarDestino, resumenPlanD, appsDeDestino, isDestino, type ItemActivacion } from "../lib/activacion";
import { emparejarPersonas, emparejarVehiculos, parseExternosPersonas, parseExternosVehiculos } from "../lib/enlazar";

const items: ItemActivacion[] = [
  { id: 1, nombre: "Libre", apps: [] }, { id: 2, nombre: "En Trasporti", apps: ["trasporti"] }, { id: 3, nombre: "En Farmacia", apps: ["farmacia"] }, { id: 4, nombre: "En las dos", apps: ["trasporti", "farmacia"] },
];

test("destinos: «En las dos apps» es normal (sin excepción ni conflicto); «Solo X» mueve lo que estaba en la otra", () => {
  const ambas = planificarDestino(items, "ambas");
  assert.deepEqual(ambas.cambios.map((c) => c.id), [1, 2, 3]);
  assert.equal(ambas.sinCambio.length, 1);
  assert.equal(ambas.mueven, 0);
  assert.deepEqual(appsDeDestino("ambas"), ["trasporti", "farmacia"]);
  const soloT = planificarDestino(items, "solo_trasporti");
  assert.deepEqual(soloT.cambios.map((c) => [c.id, c.mueve, c.quita]), [[1, false, []], [3, true, ["farmacia"]], [4, false, ["farmacia"]]]);
  assert.equal(soloT.mueven, 1); // solo el que estaba en Farmacia «pasa de una app a otra»
  assert.match(resumenPlanD(soloT, "solo_trasporti"), /1 pasan de una app a otra/);
  const quitar = planificarDestino(items, "quitar");
  assert.equal(quitar.cambios.length, 3);
  assert.equal(quitar.mueven, 0);
  assert.ok(isDestino("ambas") && !isDestino("activar_trasporti"));
});

const locales = [
  { id: 1, nombre: "Marco Rossi", email: "marco@x.it", documento: "RSSMRC85B01Z611X" },
  { id: 2, nombre: "Mario Rossi", email: null, documento: null },
  { id: 3, nombre: "Juan Pérez", email: "juan@x.it", documento: null },
];

test("personas: se enlazan solas por correo o codice fiscale normalizados; el resto va a Por revisar con candidatos", () => {
  const r = emparejarPersonas([
    { id: "a", nombre: "Juan Pérez R.", email: " JUAN@x.it " },
    { id: "b", nombre: "Marco R.", documento: "rssmrc85b01z611x" },
    { id: "c", nombre: "M. Rossi" },
    { id: "d", nombre: "Marco Rossi", email: "otro@x.it" },
    { id: "e", nombre: "Ya enlazado" },
  ], locales, new Map([["e", 9]]), new Set());
  assert.deepEqual(r.enlazados.map((e) => [e.externo.id, e.localId, e.motivo]), [["a", 3, "mismo correo"], ["b", 1, "mismo codice fiscale"]]);
  assert.equal(r.yaVinculados, 1);
  assert.deepEqual(r.revisar.map((x) => x.externo.id), ["c", "d"]);
  assert.match(r.revisar[0].motivo, /Sin correo ni codice fiscale/);
  assert.deepEqual(r.revisar[1].candidatos.map((c) => c.id), [1]); // «Marco Rossi» ≈ ficha 1, aunque el correo no coincide
  assert.match(r.revisar[1].motivo, /No hay ninguna ficha con ese correo/);
});

test("personas: no se enlaza dos veces la misma ficha y un correo/CF que apuntan a fichas distintas va a revisar", () => {
  const r = emparejarPersonas([{ id: "x", nombre: "A", email: "marco@x.it" }, { id: "y", nombre: "B", email: "marco@x.it" }, { id: "z", nombre: "C", email: "juan@x.it", documento: "RSSMRC85B01Z611X" }], locales, new Map(), new Set());
  assert.deepEqual(r.enlazados.map((e) => e.externo.id), ["x"]);
  assert.match(r.revisar.find((v) => v.externo.id === "y")!.motivo, /ya está enlazada con otro id/);
  assert.match(r.revisar.find((v) => v.externo.id === "z")!.motivo, /fichas distintas/);
});

test("vehículos: por placa normalizada; sin ficha, a revisar", () => {
  const r = emparejarVehiculos([{ id: "1", placa: "ab-123 cd" }, { id: "2", placa: "ZZ999ZZ" }, { id: "3", placa: "" }], [{ id: 7, targa: "AB123CD" }], new Map(), new Set());
  assert.deepEqual(r.enlazados.map((e) => [e.externo.id, e.localId]), [["1", 7]]);
  assert.deepEqual(r.revisar.map((x) => [x.externo.id, x.motivo]), [["2", "No hay ninguna ficha con esa placa"], ["3", "Sin placa"]]);
});

test("archivo de una app: columnas en español/italiano; sin columna de id se usa el correo", () => {
  const p = parseExternosPersonas([["Dipendente", "E-mail", "Codice fiscale"], ["Marco Rossi", "marco@x.it", "RSSMRC85B01Z611X"], ["", "", ""]]);
  assert.ok(p.ok && p.items.length === 1 && p.items[0].id === "marco@x.it");
  const p2 = parseExternosPersonas([["ID", "Nombre"], ["77", "Ana"]]);
  assert.ok(p2.ok && p2.items[0].id === "77");
  assert.ok(!parseExternosPersonas([["A", "B"], ["1", "2"]]).ok);
  const v = parseExternosVehiculos([["Targa", "Mezzo"], ["ab123cd", "Fiat"]]);
  assert.ok(v.ok && v.items[0].placa === "ab123cd" && v.items[0].id === "AB123CD");
});
