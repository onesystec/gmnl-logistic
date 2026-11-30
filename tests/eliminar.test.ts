import test from "node:test";
import assert from "node:assert/strict";
import { bloqueoPorApps, coincideConfirmacion, comparable, isAccionEliminar } from "../lib/eliminar";

test("la confirmación escrita ignora mayúsculas, espacios, signos y acentos, pero no acepta vacío ni textos cortos", () => {
  assert.ok(coincideConfirmacion("ab-123 cd", ["AB123CD", "GA001"]));
  assert.ok(coincideConfirmacion("ga001", ["AB123CD", "GA001"]));
  assert.ok(coincideConfirmacion("ana pérez", ["Ana Perez"]));
  assert.ok(!coincideConfirmacion("", ["AB123CD"]));
  assert.ok(!coincideConfirmacion("AB", ["AB"]));
  assert.ok(!coincideConfirmacion("otra", ["AB123CD", null]));
  assert.equal(comparable(null), "");
});

test("bloqueo: activo en una app impide el borrado definitivo y lo explica", () => {
  assert.equal(bloqueoPorApps([], "vehículo"), null);
  assert.match(bloqueoPorApps(["trasporti"], "vehículo")!, /activo en Trasporti/);
  assert.match(bloqueoPorApps(["trasporti", "farmacia"], "trabajador")!, /Trasporti y Farmacia/);
});

test("solo se aceptan las acciones conocidas", () => {
  assert.ok(isAccionEliminar("vehiculo_eliminar") && isAccionEliminar("foto"));
  assert.ok(!isAccionEliminar("borrar_todo"));
});
