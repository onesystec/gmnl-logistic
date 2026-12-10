import test from "node:test";
import assert from "node:assert/strict";
import { cumpleanosDelMes, leerMes, moverMes, proximosCumpleanos, semanasDelMes } from "../lib/cumpleanos";

const gente = [
  { id: 1, nombre: "Ana", fechaNacimiento: "1990-12-24" },
  { id: 2, nombre: "Luis", fechaNacimiento: "1985-12-03" },
  { id: 3, nombre: "Eva", fechaNacimiento: "2000-02-29" },
  { id: 4, nombre: "Sin fecha", fechaNacimiento: null },
];

test("cumpleaños del mes, ordenados por día y con la edad que cumplen", () => {
  assert.deepEqual(cumpleanosDelMes(gente, 2026, 12).map((c) => [c.nombre, c.dia, c.edad]), [["Luis", 3, 41], ["Ana", 24, 36]]);
  assert.equal(cumpleanosDelMes(gente, 2027, 2)[0].dia, 28); // 29 de febrero en año no bisiesto
  assert.equal(cumpleanosDelMes(gente, 2028, 2)[0].dia, 29);
});

test("próximos cumpleaños y cambio de año", () => {
  const p = proximosCumpleanos(gente, new Date(2026, 11, 20), 30);
  assert.deepEqual(p.map((c) => [c.nombre, c.faltan]), [["Ana", 4]]);
  assert.deepEqual(proximosCumpleanos(gente, new Date(2026, 11, 28), 10).map((c) => c.nombre), []);
});

test("meses y calendario", () => {
  assert.deepEqual(leerMes("2026-01"), { anio: 2026, mes: 1 });
  assert.deepEqual(leerMes("basura", new Date(2026, 4, 3)), { anio: 2026, mes: 5 });
  assert.deepEqual(moverMes(2026, 1, -1), { anio: 2025, mes: 12 });
  assert.deepEqual(moverMes(2026, 12, 1), { anio: 2027, mes: 1 });
  const s = semanasDelMes(2026, 12); // 1 dic 2026 = martes
  assert.deepEqual(s[0].slice(0, 2), [null, 1]);
  assert.equal(s.flat().filter((x) => x !== null).length, 31);
});
