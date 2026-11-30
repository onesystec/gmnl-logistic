import test from "node:test";
import assert from "node:assert/strict";
import { findModule, moduleStatus, MODULES } from "../lib/modules";

const envios = findModule("envios")!;

test("sin variables, Envíos pide conectar y dice cuáles faltan", () => {
  const s = moduleStatus(envios, {});
  assert.equal(s.estado, "sin_conexion");
  assert.deepEqual(s.estado === "sin_conexion" && s.faltan, ["TRASPORTI_API_URL", "TRASPORTI_INTEGRATION_KEY"]);
});

test("con las dos variables, Envíos está conectado", () => {
  const s = moduleStatus(envios, { TRASPORTI_API_URL: "https://x", TRASPORTI_INTEGRATION_KEY: "k" });
  assert.equal(s.estado, "conectado");
});

test("una variable vacía cuenta como no puesta", () => {
  const s = moduleStatus(envios, { TRASPORTI_API_URL: "https://x", TRASPORTI_INTEGRATION_KEY: "  " });
  assert.equal(s.estado, "sin_conexion");
});

test("Almacén y Facturación figuran como pendientes, no como conectados", () => {
  assert.equal(moduleStatus(findModule("almacen")!, {}).estado, "pendiente");
  assert.equal(moduleStatus(findModule("facturacion")!, {}).estado, "pendiente");
});

test("los módulos no se repiten", () => {
  assert.equal(new Set(MODULES.map((m) => m.id)).size, MODULES.length);
});
