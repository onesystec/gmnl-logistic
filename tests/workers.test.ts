import test from "node:test";
import assert from "node:assert/strict";
import { emailValido, escapeHtml, isPuesto, nombreCompleto, passwordTemporal, rolSugerido } from "../lib/workers";

test("la contraseña temporal tiene 12 caracteres sin los confusos", () => {
  for (let i = 0; i < 50; i++) {
    const p = passwordTemporal();
    assert.equal(p.length, 12);
    assert.match(p, /^[A-HJ-NP-Za-km-z2-9]+$/);
  }
});

test("dos contraseñas temporales no se repiten", () => {
  assert.notEqual(passwordTemporal(), passwordTemporal());
});

test("el puesto sugiere un rol", () => {
  assert.equal(rolSugerido("administrador"), "admin");
  assert.equal(rolSugerido("oficina"), "oficina");
  assert.equal(rolSugerido("chofer"), "lectura");
  assert.equal(isPuesto("chofer"), true);
  assert.equal(isPuesto("jefe"), false);
});

test("nombre completo y correo", () => {
  assert.equal(nombreCompleto({ nombre: "Ana", apellidos: "Pérez" }), "Ana Pérez");
  assert.equal(nombreCompleto({ nombre: "Ana", apellidos: null }), "Ana");
  assert.equal(emailValido("a@b.it"), true);
  assert.equal(emailValido("a@b"), false);
});

test("el HTML se escapa", () => {
  assert.equal(escapeHtml(`<b>"x"&'`), "&lt;b&gt;&quot;x&quot;&amp;&#39;");
});
