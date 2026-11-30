import test from "node:test";
import assert from "node:assert/strict";
import { speedLimit, summarizeFleet } from "../lib/alerts";

const p = (targa: string, speed: number | null, stale = false) => ({ targa, speed, speedUnit: "km/h", stale });

test("cuenta en marcha, parados y sin señal", () => {
  const r = summarizeFleet([p("A", 40), p("B", 0), p("C", null), p("D", 50, true)], 90);
  assert.equal(r.total, 4);
  assert.equal(r.enMarcha, 1);
  assert.equal(r.parados, 2);
  assert.equal(r.sinSenal, 1);
});

test("avisa de camiones sin señal", () => {
  const r = summarizeFleet([p("D", 50, true)], 90);
  assert.deepEqual(r.alertas.map((a) => [a.tipo, a.targa]), [["sin_senal", "D"]]);
});

test("avisa de exceso de velocidad solo por encima del límite", () => {
  const r = summarizeFleet([p("A", 90), p("B", 91), p("C", 120)], 90);
  assert.deepEqual(r.alertas.map((a) => a.targa), ["B", "C"]);
  assert.ok(r.alertas.every((a) => a.tipo === "exceso_velocidad"));
});

test("un camión sin señal no genera alerta de velocidad", () => {
  const r = summarizeFleet([p("A", 150, true)], 90);
  assert.equal(r.alertas.length, 1);
  assert.equal(r.alertas[0].tipo, "sin_senal");
});

test("el límite sale del entorno y usa 90 si no es válido", () => {
  assert.equal(speedLimit("100"), 100);
  assert.equal(speedLimit(undefined), 90);
  assert.equal(speedLimit("abc"), 90);
  assert.equal(speedLimit("-5"), 90);
});
