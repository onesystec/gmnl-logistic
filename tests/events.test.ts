import test from "node:test";
import assert from "node:assert/strict";
import { diff, envKeyName, resumenEvento, secretFor, sign, validateEvent, verifySignature } from "../lib/events";

const SECRET = "s".repeat(32);
const NOW = Date.UTC(2026, 5, 10, 12, 0, 0);
const ts = String(Math.floor(NOW / 1000));
const body = JSON.stringify({ id: "e1", entidad: "chofer", entidadId: "7", accion: "editar" });

test("una firma correcta se acepta", () => {
  assert.deepEqual(verifySignature(SECRET, ts, sign(SECRET, ts, body), body, NOW), { ok: true });
});

test("una firma con otra clave, otro cuerpo o sin cabeceras se rechaza", () => {
  assert.equal(verifySignature(SECRET, ts, sign("x".repeat(32), ts, body), body, NOW).ok, false);
  assert.equal(verifySignature(SECRET, ts, sign(SECRET, ts, body), body + " ", NOW).ok, false);
  const r = verifySignature(SECRET, null, null, body, NOW);
  assert.equal(r.ok === false && r.motivo, "sin_cabeceras");
});

test("un evento firmado hace más de 5 minutos se rechaza", () => {
  const viejo = String(Math.floor(NOW / 1000) - 6 * 60);
  const r = verifySignature(SECRET, viejo, sign(SECRET, viejo, body), body, NOW);
  assert.equal(r.ok === false && r.motivo, "fecha_fuera");
});

test("la clave de cada app sale de su variable y exige longitud", () => {
  assert.equal(envKeyName("trasporti"), "HUB_EVENTS_KEY_TRASPORTI");
  assert.equal(secretFor("trasporti", { HUB_EVENTS_KEY_TRASPORTI: SECRET }), SECRET);
  assert.equal(secretFor("trasporti", { HUB_EVENTS_KEY_TRASPORTI: "corta" }), null);
  assert.equal(secretFor("farmacia", {}), null);
});

test("un evento válido se normaliza", () => {
  const v = validateEvent(
    { id: "ev-1", entidad: "Chofer", entidadId: 7, accion: "update", usuario: " ana@x.it ", antes: { telefono: "1" }, despues: { telefono: "2" } },
    "trasporti", new Date("2026-06-10T12:00:00Z"),
  );
  assert.ok(v.ok);
  if (v.ok) {
    assert.equal(v.event.entidad, "chofer");
    assert.equal(v.event.entidadId, "7");
    assert.equal(v.event.accion, "editar");
    assert.equal(v.event.usuario, "ana@x.it");
    assert.equal(v.event.fecha, "2026-06-10T12:00:00.000Z");
  }
});

test("los eventos mal formados se rechazan con un motivo", () => {
  const base = { id: "e1", entidad: "chofer", entidadId: "1", accion: "crear" };
  assert.equal(validateEvent("x", "trasporti").ok, false);
  assert.equal(validateEvent({ ...base, id: "a b" }, "trasporti").ok, false);
  assert.equal(validateEvent({ ...base, app: "farmacia" }, "trasporti").ok, false);
  assert.equal(validateEvent({ ...base, accion: "volar" }, "trasporti").ok, false);
  assert.equal(validateEvent({ ...base, entidadId: "" }, "trasporti").ok, false);
  assert.equal(validateEvent({ ...base, fecha: "ayer" }, "trasporti").ok, false);
  assert.equal(validateEvent({ ...base, antes: [1] }, "trasporti").ok, false);
  assert.equal(validateEvent({ ...base, entidad: "Mal Nombre" }, "trasporti").ok, false);
});

test("el diff muestra solo los campos que cambian", () => {
  assert.deepEqual(diff({ a: 1, b: 2, c: 3 }, { a: 1, b: 5, d: 4 }), [
    { campo: "b", antes: 2, despues: 5 },
    { campo: "c", antes: 3, despues: undefined },
    { campo: "d", antes: undefined, despues: 4 },
  ]);
  assert.deepEqual(diff(null, { x: 1 }), [{ campo: "x", antes: undefined, despues: 1 }]);
});

test("el resumen dice quién hizo qué", () => {
  assert.equal(
    resumenEvento({ app: "trasporti", entidad: "chofer", entidadId: "7", accion: "editar", usuario: "ana@x.it" }),
    "ana@x.it editó chofer 7 en trasporti",
  );
  assert.equal(resumenEvento({ app: "farmacia", entidad: "giro", entidadId: "9", accion: "borrar", usuario: null }), "Alguien borró giro 9 en farmacia");
});
