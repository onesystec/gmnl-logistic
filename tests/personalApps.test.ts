import { test } from "node:test";
import assert from "node:assert/strict";
import { completarVacios, documentosPersona, elegirCoincidencia, nivelDeCargo, nombreClave, puestoDeCargo, validarPersonaApp, type Candidato, type PersonaApp } from "../lib/personalApps";

const p = (x: Partial<PersonaApp> = {}): PersonaApp => ({ externoId: "u1", nombre: "Fredy Eduard", apellido: "Trinidad Jara", email: "fredy@x.it", telefono: "333", fechaNacimiento: "1990-02-03", direccion: "Via 1", cargo: "CHOFER", ...x });
const c = (x: Partial<Candidato>): Candidato => ({ id: 1, nombre: "X", apellidos: null, email: null, trasportiId: null, vinculoExterno: null, ...x });

test("validarPersonaApp: exige externoId y nombre, limpia correo y quita la fecha de relleno 2000-01-01", () => {
  assert.equal(validarPersonaApp({ nombre: "A" }), null);
  assert.equal(validarPersonaApp({ externoId: "1" }), null);
  const v = validarPersonaApp({ externoId: "1", nombre: " Ana ", email: "MAL", fechaNacimiento: "2000-01-01" })!;
  assert.equal(v.nombre, "Ana");
  assert.equal(v.email, null);
  assert.equal(v.fechaNacimiento, null);
  assert.equal(validarPersonaApp({ externoId: "1", nombre: "A", email: "A@B.IT", fechaNacimiento: "1985-12-31" })!.email, "a@b.it");
  assert.equal(validarPersonaApp({ externoId: "1", nombre: "A", fechaNacimiento: "1985-02-31" })!.fechaNacimiento, null);
});

test("elegirCoincidencia: enlace previo, id de Express, correo y nombre exacto, en ese orden", () => {
  assert.deepEqual(elegirCoincidencia(p(), [c({ id: 5, vinculoExterno: "u1" }), c({ id: 6, trasportiId: "u1" })], "trasporti"), { id: 5, por: "vinculo" });
  assert.deepEqual(elegirCoincidencia(p(), [c({ id: 6, trasportiId: "u1", nombre: "Eduard" })], "trasporti"), { id: 6, por: "id_express" });
  assert.deepEqual(elegirCoincidencia(p(), [c({ id: 7, email: "FREDY@x.it" })], "trasporti"), { id: 7, por: "correo" });
  assert.deepEqual(elegirCoincidencia(p(), [c({ id: 8, nombre: "Fredy Eduard", apellidos: "Trinidad jara" })], "trasporti"), { id: 8, por: "nombre" });
  assert.deepEqual(elegirCoincidencia(p({ nombre: "José", apellido: "Guizado" }), [c({ id: 9, nombre: "Jose", apellidos: "Guizado" })], "trasporti"), { id: 9, por: "nombre" });
});

test("elegirCoincidencia: no usa fichas ya enlazadas con otra persona ni nombres repetidos o incompletos", () => {
  assert.equal(elegirCoincidencia(p(), [c({ id: 5, vinculoExterno: "otro", email: "fredy@x.it" })], "trasporti"), null);
  assert.equal(elegirCoincidencia(p(), [c({ id: 1, nombre: "Fredy Eduard", apellidos: "Trinidad Jara" }), c({ id: 2, nombre: "Fredy Eduard", apellidos: "Trinidad Jara" })], "trasporti"), null);
  assert.equal(elegirCoincidencia(p(), [c({ id: 1, nombre: "Eduard" })], "trasporti"), null);
});

test("completarVacios: solo rellena lo vacío; sin apellidos se toma el nombre completo de la app", () => {
  assert.deepEqual(completarVacios({ nombre: "Eduard", apellidos: null, telefono: null, email: null, fechaNacimiento: null, direccion: null }, p()),
    { nombre: "Fredy Eduard", apellidos: "Trinidad Jara", telefono: "333", email: "fredy@x.it", fechaNacimiento: "1990-02-03", direccion: "Via 1" });
  assert.deepEqual(completarVacios({ nombre: "Fredy", apellidos: "Trinidad", telefono: "1", email: "a@b.it", fechaNacimiento: "1991-01-01", direccion: "Otra" }, p()), {});
});

test("cargo de Express -> puesto y nivel en GMNL", () => {
  assert.equal(puestoDeCargo("CHOFER"), "chofer");
  assert.equal(puestoDeCargo("OWNER"), "administrador");
  assert.equal(puestoDeCargo("RRHH"), "oficina");
  assert.equal(nivelDeCargo("ADMIN"), "editar");
  assert.equal(nivelDeCargo(null), "ver");
});

test("nombreClave ignora acentos, mayúsculas y orden", () => {
  assert.equal(nombreClave("Zuñiga", "Jesus"), nombreClave("jesús", "ZUNIGA"));
});

test("documentosPersona agrupa por tipo y recorta la fecha", () => {
  const d = documentosPersona([{ worker_id: 3, tipo: "patente", firma: "a".repeat(32), mime: "application/pdf", bytes: 10, nombre_original: "p.pdf", vence: "2030-01-01" }, { worker_id: 4, tipo: "patente", firma: "b".repeat(32), mime: "image/webp", bytes: 1, nombre_original: null, vence: null }], 3);
  assert.deepEqual(d, { patente: { firma: "a".repeat(32), mime: "application/pdf", bytes: 10, nombre: "p.pdf", vence: "2030-01-01" } });
});
