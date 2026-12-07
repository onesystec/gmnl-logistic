import test from "node:test";
import assert from "node:assert/strict";
import { findModule, moduleStatus, MODULES, puedeVerModulo } from "../lib/modules";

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

test("Almacén figura como pendiente, no como conectado", () => {
  assert.equal(moduleStatus(findModule("almacen")!, {}).estado, "pendiente");
});

test("Finanzas pide su URL y su clave, y con ellas queda conectado", () => {
  const fin = findModule("facturacion")!;
  const s = moduleStatus(fin, {});
  assert.deepEqual(s.estado === "sin_conexion" && s.faltan, ["FINANZAS_API_URL", "FINANZAS_API_KEY"]);
  assert.equal(moduleStatus(fin, { FINANZAS_API_URL: "https://x", FINANZAS_API_KEY: "k" }).estado, "conectado");
});

test("Finanzas solo lo ven los administradores", () => {
  const fin = findModule("facturacion")!;
  assert.equal(puedeVerModulo(fin, "admin"), true);
  assert.equal(puedeVerModulo(fin, "oficina"), false);
  assert.equal(puedeVerModulo(fin, "lectura"), false);
  assert.equal(puedeVerModulo(findModule("envios")!, "lectura"), true);
});

test("los módulos no se repiten", () => {
  assert.equal(new Set(MODULES.map((m) => m.id)).size, MODULES.length);
});
