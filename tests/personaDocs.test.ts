import test from "node:test";
import assert from "node:assert/strict";
import { chipsPersona } from "../lib/personaDocs";
import { normalizarPersona } from "../lib/docLecturaPersona";
import { compararPersona, mismoNombre } from "../lib/docCompararPersona";
import { verificar, type Entrada } from "../lib/verification";

const hoy = new Date("2026-11-30T12:00:00Z");
const persona = { nombre: "Mario", apellidos: "Rossi", documento: null, fechaNacimiento: null, lugarNacimiento: null, nacionalidad: null, direccion: null };

test("chips: faltan los básicos (rojo), vigente verde, por vencer/vencido ámbar, codice fiscale sin vencimiento verde", () => {
  const vacio = chipsPersona([], hoy);
  assert.deepEqual(vacio.map((c) => c.tipo), ["carta_identita", "codice_fiscale", "tessera_sanitaria", "permesso_soggiorno", "patente"]);
  assert.ok(vacio.every((c) => c.clase === "veh-mal"));
  const c = Object.fromEntries(chipsPersona([
    { tipo: "carta_identita", vence: "2030-01-01" }, { tipo: "codice_fiscale", vence: null }, { tipo: "permesso_soggiorno", vence: "2026-12-15" },
    { tipo: "patente", vence: "2026-10-01" }, { tipo: "pasaporte", vence: "2031-05-05" },
  ], hoy).map((x) => [x.tipo, x]));
  assert.equal(c.carta_identita.clase, "veh-ok");
  assert.equal(c.codice_fiscale.clase, "veh-ok");
  assert.equal(c.permesso_soggiorno.clase, "veh-aviso");
  assert.match(c.permesso_soggiorno.texto, /15 d/);
  assert.equal(c.patente.clase, "veh-aviso");
  assert.match(c.patente.texto, /vencido/);
  assert.ok(c.pasaporte); // solo sale si existe
});

test("lectura: fechas italianas, codice fiscale de 16 caracteres, sexo y datos inválidos a null", () => {
  const l = normalizarPersona('Respuesta: {"tipoDetectado":"carta_identita","nombre":"MARIO","apellidos":"ROSSI","sexo":"m","fechaNacimiento":"01.02.1985","lugarNacimiento":"Lima","codiceFiscale":"rssmra85b01z611x","numero":"CA12345BB","emision":"10/03/2020","vence":"10/03/2030","extranjera":null}')!;
  assert.equal(l.fechaNacimiento, "1985-02-01");
  assert.equal(l.vence, "2030-03-10");
  assert.equal(l.codiceFiscale, "RSSMRA85B01Z611X");
  assert.equal(l.sexo, "M");
  assert.equal(normalizarPersona('{"codiceFiscale":"corto"}')!.codiceFiscale, null);
  assert.equal(normalizarPersona("nada"), null);
});

test("misma persona aunque el orden cambie; otra persona bloquea", () => {
  assert.ok(mismoNombre("ROSSI MARIO", "Mario Rossi"));
  assert.ok(!mismoNombre("Luca Bianchi", "Mario Rossi"));
  const l = normalizarPersona('{"nombre":"Mario","apellidos":"Rossi","codiceFiscale":"RSSMRA85B01Z611X","fechaNacimiento":"1985-02-01","lugarNacimiento":"Lima"}')!;
  const ok = compararPersona(l, persona, null, hoy);
  assert.equal(ok.bloquear, false);
  assert.deepEqual(ok.diferencias.map((d) => d.campo).sort(), ["documento", "fechaNacimiento", "lugarNacimiento"]);
  assert.ok(ok.diferencias.every((d) => d.vacio));
  assert.equal(compararPersona(l, { ...persona, nombre: "Luca", apellidos: "Bianchi" }, null, hoy).bloquear, true);
  assert.equal(compararPersona(l, { ...persona, documento: "BNCLCU90A01H501X" }, null, hoy).coincideCF, false);
  assert.equal(compararPersona(l, { ...persona, fechaNacimiento: "1990-01-01" }, null, hoy).bloquear, true);
});

test("reemplazo: vencido se reemplaza; el nuevo más antiguo que uno vigente pide confirmación", () => {
  const l = normalizarPersona('{"nombre":"Mario","apellidos":"Rossi","vence":"2027-01-01"}')!;
  assert.equal(compararPersona(l, persona, { vence: "2026-01-01", tieneDatos: true }, hoy).reemplazo.requiereConfirmar, false);
  assert.equal(compararPersona(l, persona, { vence: "2030-01-01", tieneDatos: true }, hoy).reemplazo.requiereConfirmar, true);
});

test("verificación: documentos personales vencidos o por vencer, sin exponer números", () => {
  const e: Entrada = { ahora: hoy, gps: [], flota: [], trasporti: null, trabajadores: [
    { id: 1, nombre: "Mario", apellidos: "Rossi", telefono: null, email: null, trasportiId: null, activo: true, vehiculoHabitual: null, docs: [{ tipo: "permesso_soggiorno", vence: "2026-12-10" }, { tipo: "patente", vence: "2026-11-01" }, { tipo: "pasaporte", vence: "2032-01-01" }] },
  ] };
  const h = verificar(e).filter((x) => x.tipo.startsWith("pdoc_"));
  assert.equal(h.length, 2);
  assert.ok(h.every((x) => !/\d{6,}/.test(x.detalle)));
});
