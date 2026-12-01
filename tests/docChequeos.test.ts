import test from "node:test";
import assert from "node:assert/strict";
import { lecturaVaciaPersona, lecturaVaciaVehiculo, MENSAJE_SIN_DATOS_PERSONA, tipoNoCoincide } from "../lib/docChequeos";
import { normalizarPersona } from "../lib/docLecturaPersona";
import { normalizarLectura } from "../lib/docLectura";
import { cabecerasArchivo } from "../lib/accesoDocs";

test("persona: sin nombre, codice fiscale, número ni fechas la lectura está vacía; con cualquiera de ellos no", () => {
  assert.equal(lecturaVaciaPersona(normalizarPersona('{"tipoDetectado":"carta_identita","nombre":null,"apellidos":null}')!), true);
  assert.equal(lecturaVaciaPersona(normalizarPersona('{"nombre":"Mario"}')!), false);
  assert.equal(lecturaVaciaPersona(normalizarPersona('{"numero":"CA12345BB"}')!), false);
  assert.equal(lecturaVaciaPersona(normalizarPersona('{"vence":"2030-01-01"}')!), false);
  assert.match(MENSAJE_SIN_DATOS_PERSONA, /no parece un documento de este trabajador/);
});

test("persona: si la IA dice que no es legible y no hay codice fiscale ni número, cuenta como vacía aunque haya un nombre dudoso", () => {
  assert.equal(lecturaVaciaPersona(normalizarPersona('{"nombre":"M","legible":false}')!), true);
  assert.equal(lecturaVaciaPersona(normalizarPersona('{"nombre":"Mario","numero":"CA1","legible":false}')!), false);
});

test("vehículo: sin placa, telaio, marca, modelo ni fechas está vacía", () => {
  assert.equal(lecturaVaciaVehiculo(normalizarLectura('{"tipoDetectado":"seguro"}')!), true);
  assert.equal(lecturaVaciaVehiculo(normalizarLectura('{"targa":"AB123CD"}')!), false);
  assert.equal(lecturaVaciaVehiculo(normalizarLectura('{"vence":"2027-01-01"}')!), false);
  assert.equal(lecturaVaciaVehiculo(normalizarLectura('{"marca":"FIAT","legible":false}')!), true);
});

test("tipo detectado distinto del elegido avisa; patente y su traducción no se consideran distintas", () => {
  const n = { carta_identita: "Carta d'identità", patente: "Patente", patente_traduccion: "Traducción", otro: "Otro" };
  assert.match(tipoNoCoincide("patente", "carta_identita", n)!, /Parece «Patente», no «Carta d'identità»/);
  assert.equal(tipoNoCoincide("carta_identita", "carta_identita", n), null);
  assert.equal(tipoNoCoincide("patente", "patente_traduccion", n), null);
  assert.equal(tipoNoCoincide(null, "carta_identita", n), null);
  assert.equal(tipoNoCoincide("patente", "otro", n), null);
});

test("cabeceras: el PDF no lleva sandbox (si no el visor no lo abre); la imagen sí; descargar fuerza attachment", () => {
  assert.equal(cabecerasArchivo("application/pdf", false, "x.pdf")["Content-Security-Policy"], undefined);
  assert.equal(cabecerasArchivo("image/jpeg", false, "x.jpg")["Content-Security-Policy"], "sandbox");
  assert.match(cabecerasArchivo("image/jpeg", true, "Mi archivo ñ.jpg")["Content-Disposition"], /^attachment; filename="Mi_archivo__\.jpg"$/);
  assert.equal(cabecerasArchivo("image/jpeg", false, "x")["Cache-Control"], "private, no-store");
});
