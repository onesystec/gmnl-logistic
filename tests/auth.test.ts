import test from "node:test";
import assert from "node:assert/strict";
import { scryptSync } from "node:crypto";

import { createToken, verifyToken, checkPassword, validIntegrationKey } from "../lib/auth";

// El secreto se lee al firmar, no al importar.
process.env.SESSION_SECRET = "x".repeat(40);

test("el token firmado se verifica y caduca", () => {
  const t = createToken("a@b.it", "admin", 1_000_000);
  assert.equal(verifyToken(t, 1_000_000)?.role, "admin");
  assert.equal(verifyToken(t, 1_000_000 + 13 * 3600 * 1000), null);
});

test("un token manipulado se rechaza", () => {
  const t = createToken("a@b.it", "lectura");
  const [body, sig] = t.split(".");
  const forged = Buffer.from(JSON.stringify({ email: "a@b.it", role: "admin", exp: 9e9 })).toString("base64url");
  assert.equal(verifyToken(`${forged}.${sig}`), null);
  assert.notEqual(body, forged);
});

test("la contraseña se compara contra el hash", () => {
  const salt = "ab".repeat(8);
  const stored = `${salt}:${scryptSync("clave-larga-123", salt, 64).toString("hex")}`;
  assert.equal(checkPassword("clave-larga-123", stored), true);
  assert.equal(checkPassword("otra", stored), false);
});

test("la clave de integración exige longitud mínima y coincidencia", () => {
  const k = "k".repeat(32);
  assert.equal(validIntegrationKey(k, k), true);
  assert.equal(validIntegrationKey("corta", "corta"), false);
  assert.equal(validIntegrationKey(null, k), false);
});
