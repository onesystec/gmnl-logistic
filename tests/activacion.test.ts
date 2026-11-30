import test from "node:test";
import assert from "node:assert/strict";
import { claveUnica, isAccion, planificar, resumenPlan, type ItemActivacion } from "../lib/activacion";

// 20 elementos: 9 libres, 6 ya en Trasporti, 5 ya en Farmacia.
const items: ItemActivacion[] = [
  ...Array.from({ length: 9 }, (_, i) => ({ id: i + 1, nombre: `Libre ${i + 1}`, apps: [] })),
  ...Array.from({ length: 6 }, (_, i) => ({ id: 100 + i, nombre: `Tras ${i}`, apps: ["trasporti" as const] })),
  ...Array.from({ length: 5 }, (_, i) => ({ id: 200 + i, nombre: `Farm ${i}`, apps: ["farmacia" as const] })),
];

test("activar para Trasporti: 9 libres cambian, 5 de Farmacia son conflicto, 6 ya estaban", () => {
  const p = planificar(items, "activar_trasporti", false);
  assert.equal(p.total, 20);
  assert.equal(p.cambios.length, 9);
  assert.equal(p.conflictos.length, 5);
  assert.equal(p.sinCambio.length, 6);
  assert.ok(p.conflictos.every((c) => c.enApp === "farmacia"));
  assert.match(resumenPlan(p, "activar_trasporti"), /De 20: 9 se activan para Trasporti, 5 no se tocan/);
});

test("decisión explícita: los conflictos pasan a activos en las dos y se marcan como excepción", () => {
  const p = planificar(items, "activar_trasporti", true);
  assert.equal(p.conflictos.length, 0);
  assert.equal(p.cambios.length, 14);
  const ex = p.cambios.filter((c) => c.excepcion);
  assert.equal(ex.length, 5);
  assert.deepEqual(ex[0].despues.sort(), ["farmacia", "trasporti"]);
});

test("desactivar quita de las dos apps; lo que no estaba activo no cambia", () => {
  const p = planificar(items, "desactivar", false);
  assert.equal(p.cambios.length, 11);
  assert.equal(p.sinCambio.length, 9);
  assert.ok(p.cambios.every((c) => c.despues.length === 0));
});

test("no se muta la entrada y las acciones desconocidas se rechazan", () => {
  const copia = JSON.stringify(items);
  planificar(items, "activar_farmacia", false);
  assert.equal(JSON.stringify(items), copia);
  assert.ok(isAccion("desactivar") && !isAccion("borrar_todo"));
});

test("identificadores únicos: sin mayúsculas ni signos", () => {
  assert.equal(claveUnica("ab-123 cd"), "AB123CD");
  assert.equal(claveUnica(" rssmra80a01h501u "), "RSSMRA80A01H501U");
  assert.equal(claveUnica(null), "");
});
