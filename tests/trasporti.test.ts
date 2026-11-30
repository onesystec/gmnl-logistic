import test from "node:test";
import assert from "node:assert/strict";
import { baseUrl, choferesUrl, defaultRange, joinServicios, usosUrl, type Chofer, type Uso } from "../lib/trasporti";

test("la URL base se limpia y solo acepta http o https", () => {
  assert.equal(baseUrl("https://api.ejemplo.it/"), "https://api.ejemplo.it");
  assert.equal(baseUrl("  https://api.ejemplo.it///  "), "https://api.ejemplo.it");
  assert.equal(baseUrl("ftp://x"), null);
  assert.equal(baseUrl("no es una url"), null);
  assert.equal(baseUrl(undefined), null);
});

test("las rutas apuntan a las de integración de solo lectura", () => {
  assert.equal(choferesUrl("https://a.it"), "https://a.it/api/integraciones/onesystec/choferes");
  const u = usosUrl("https://a.it", new Date("2026-01-01T00:00:00Z"), new Date("2026-01-03T00:00:00Z"));
  assert.ok(u.startsWith("https://a.it/api/integraciones/onesystec/usos?"));
  assert.ok(u.includes("desde=2026-01-01T00%3A00%3A00.000Z"));
});

test("el rango por defecto va de unos días atrás a unos días adelante", () => {
  const now = new Date("2026-06-10T12:00:00Z");
  const r = defaultRange(now);
  assert.ok(r.desde < now && now < r.hasta);
  assert.ok(r.hasta.getTime() - r.desde.getTime() <= 93 * 24 * 3600 * 1000); // el máximo que admite Trasporti
});

test("cada servicio lleva el nombre del chofer y salen primero los más recientes", () => {
  const choferes: Chofer[] = [{ id: 1, nombre: "Ana Pérez", telefono: "333", activo: true, vehiculoHabitual: "AB123CD" }];
  const base = { placaFinal: null, hasta: null, declarada: false, estado: "EN_CURSO" };
  const usos: Uso[] = [
    { servicioId: 10, choferId: 1, placa: "AB123CD", desde: "2026-06-09T08:00:00Z", ...base },
    { servicioId: 11, choferId: 2, placa: "EF456GH", desde: "2026-06-10T08:00:00Z", ...base },
  ];
  const r = joinServicios(usos, choferes);
  assert.deepEqual(r.map((s) => s.servicioId), [11, 10]);
  assert.equal(r[1].chofer, "Ana Pérez");
  assert.equal(r[0].chofer, null);
});
