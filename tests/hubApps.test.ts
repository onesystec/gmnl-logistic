import test from "node:test";
import assert from "node:assert/strict";
import { appForKey, keysEnvName, matrizDeForm, matrizResumen, normalizarPermiso } from "../lib/hubApps";

const K1 = "a".repeat(30);
const K2 = "b".repeat(30);
const GEN = "g".repeat(30);
const env = { GMNL_API_KEYS_FARMACIA: `${K1},${K2}`, GMNL_API_KEYS_TRASPORTI: "t".repeat(30), GMNL_API_KEYS: GEN };

test("cada clave pertenece a su app; la clave general antigua no tiene app", () => {
  assert.deepEqual(appForKey(K1, env), { app: "farmacia" });
  assert.deepEqual(appForKey(K2, env), { app: "farmacia" });
  assert.deepEqual(appForKey("t".repeat(30), env), { app: "trasporti" });
  assert.deepEqual(appForKey(GEN, env), { app: null });
});

test("una clave desconocida, corta o vacía no vale", () => {
  assert.equal(appForKey("z".repeat(30), env), null);
  assert.equal(appForKey(null, env), null);
  assert.equal(appForKey("corta", { GMNL_API_KEYS_FARMACIA: "corta" }), null);
});

test("el nombre de la variable de cada app", () => {
  assert.equal(keysEnvName("onetrack"), "GMNL_API_KEYS_ONETRACK");
});

test("editar implica ver", () => {
  assert.deepEqual(normalizarPermiso({ ver: false, editar: true }), { ver: true, editar: true });
  assert.deepEqual(normalizarPermiso({ ver: false, editar: false }), { ver: false, editar: false });
});

test("la matriz sale del formulario y se resume para la actividad", () => {
  const f: Record<string, string> = { ver_farmacia: "on", editar_trasporti: "on" };
  const m = matrizDeForm((n) => f[n] ?? null);
  assert.deepEqual(m.farmacia, { ver: true, editar: false });
  assert.deepEqual(m.trasporti, { ver: true, editar: true });
  assert.deepEqual(m.onetrack, { ver: false, editar: false });
  assert.deepEqual(matrizResumen(m), { farmacia: "ver", trasporti: "ver y editar" });
});
