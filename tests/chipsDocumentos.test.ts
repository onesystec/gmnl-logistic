import test from "node:test";
import assert from "node:assert/strict";
import { chipsDocumentos } from "../lib/vehicles";

const hoy = new Date("2026-11-30T12:00:00Z");

test("sin documentos: cuatro chips rojos «falta» y sin «Otro»", () => {
  const c = chipsDocumentos([], hoy);
  assert.deepEqual(c.map((x) => x.tipo), ["seguro", "revision", "bollo", "libretto"]);
  assert.ok(c.every((x) => x.clase === "veh-mal" && x.texto.endsWith("falta")));
});

test("verde vigente, ámbar por vencer y vencido, libretto sin vencimiento verde, con símbolo y texto", () => {
  const c = chipsDocumentos([
    { tipo: "seguro", vence: "2027-06-01" }, { tipo: "revision", vence: "2026-12-10" }, { tipo: "bollo", vence: "2026-11-01" },
    { tipo: "libretto", vence: null }, { tipo: "otro", vence: "2027-01-01" },
  ], hoy);
  const por = Object.fromEntries(c.map((x) => [x.tipo, x]));
  assert.equal(por.seguro.clase, "veh-ok");
  assert.equal(por.revision.clase, "veh-aviso");
  assert.match(por.revision.texto, /10 d/);
  assert.equal(por.bollo.clase, "veh-aviso");
  assert.match(por.bollo.texto, /vencido/);
  assert.equal(por.libretto.clase, "veh-ok");
  assert.equal(c.length, 5);
  assert.ok(c.every((x) => x.titulo.length > 5));
});
