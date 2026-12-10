import test from "node:test";
import assert from "node:assert/strict";
import { contar, diasDelMes, estadoExpress, estadoSalute, feriadosItalia, resumenSalute } from "../lib/asistencia";

test("feriados de Italia con Pasquetta", () => {
  const f = feriadosItalia(2026); // Pascua 2026: 5 de abril
  assert.ok(f.has("2026-04-06"));
  assert.ok(f.has("2026-12-25") && f.has("2026-12-08") && f.has("2026-06-02"));
  assert.equal(feriadosItalia(2027).has("2027-03-29"), true); // Pascua 2027: 28 de marzo
});

test("estado del día en Express y en Salute", () => {
  assert.equal(estadoExpress([{ tipo: "VACACIONES" }, { tipo: "SERVICIO" }]), "trabajo");
  assert.equal(estadoExpress([{ tipo: "ENFERMEDAD" }]), "justificada");
  assert.equal(estadoExpress([{ tipo: "PERMISO", pendiente: true }]), "pendiente");
  assert.equal(estadoExpress(undefined), null);
  const dia = { fecha: "2026-12-06", minutos: 0, minutos_carga: 0, giros: 0, bultos: 0, permiso: "vacaciones", detalle: [] };
  assert.equal(estadoSalute(dia), "vacaciones");
  assert.equal(estadoSalute({ ...dia, giros: 1 }), "trabajo");
  assert.equal(diasDelMes("2026-02").length, 28);
  assert.deepEqual(contar({ a: "trabajo", b: "trabajo", c: null, d: "descanso" }), { trabajo: 2, falta: 0, vacaciones: 0, justificada: 0, descanso: 1, pendiente: 0 });
});

test("resumen de Salute: días, intermedios, domingos y feriados", () => {
  const g = (codigo: string) => ({ codigo, nombre: null, minutos: 60, bultos: 10 });
  const r = resumenSalute({
    chofer_id: 1, chofer: "Ana", minutos: 600, minutos_carga: 60, giros: 4, bultos: 40, neto: 120, bruto: 150,
    dias: [
      { fecha: "2026-12-06", minutos: 300, minutos_carga: 0, giros: 2, bultos: 20, permiso: null, detalle: [g("G1"), g("INTERMEDIO 2")] }, // domingo
      { fecha: "2026-12-08", minutos: 300, minutos_carga: 0, giros: 2, bultos: 20, permiso: null, detalle: [g("G1"), g("G2")] }, // feriado
      { fecha: "2026-12-09", minutos: 0, minutos_carga: 0, giros: 0, bultos: 0, permiso: "personal", detalle: [] },
    ],
  }, feriadosItalia(2026));
  assert.deepEqual([r.dias, r.giros, r.intermedios, r.domingos, r.festivos, r.horas], [2, 4, 1, 1, 1, 11]);
});
