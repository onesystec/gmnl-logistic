import test from "node:test";
import assert from "node:assert/strict";
import { checkPassword } from "../lib/auth";
import { hashPassword, MIN_PASSWORD_LENGTH, passwordProblem } from "../lib/users";

test("la contraseña guardada se puede comprobar y no es el texto original", () => {
  const stored = hashPassword("clave-larga-123");
  assert.ok(!stored.includes("clave-larga-123"));
  assert.equal(checkPassword("clave-larga-123", stored), true);
  assert.equal(checkPassword("otra-clave-456", stored), false);
});

test("dos hashes de la misma contraseña son distintos", () => {
  assert.notEqual(hashPassword("clave-larga-123"), hashPassword("clave-larga-123"));
});

test("la contraseña debe tener la longitud mínima", () => {
  assert.ok(passwordProblem("a".repeat(MIN_PASSWORD_LENGTH - 1)));
  assert.equal(passwordProblem("a".repeat(MIN_PASSWORD_LENGTH)), null);
});
