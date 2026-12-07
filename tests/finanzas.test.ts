import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { PASE_HORAS, paseFinanzas, vistaFinanzasUrl } from "../lib/finanzas";

const KEY = "k".repeat(48);

test("el pase lleva correo, nombre y caducidad, y su firma es la que comprueba Finanzas", () => {
  const now = Date.UTC(2026, 11, 7, 12);
  const [body, mac] = paseFinanzas("yan@x.it", "Yan", KEY, now).split(".");
  const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
  assert.deepEqual(p, { e: "yan@x.it", n: "Yan", exp: now / 1000 + PASE_HORAS * 3600 });
  assert.equal(mac, createHmac("sha256", `gmnl-vista:${KEY}`).update(body).digest("base64url"));
});

test("la vista abre /gmnl con el pase después de #, y sin URL o clave no hay vista", () => {
  const u = vistaFinanzasUrl({ FINANZAS_API_URL: "https://gamonal-finanzas.vercel.app/", FINANZAS_API_KEY: KEY }, "a@b.it", "A");
  assert.ok(u && u.startsWith("https://gamonal-finanzas.vercel.app/gmnl#t="));
  assert.equal(vistaFinanzasUrl({ FINANZAS_API_URL: "https://x.it" }, "a@b.it", "A"), null);
  assert.equal(vistaFinanzasUrl({ FINANZAS_API_URL: "https://x.it", FINANZAS_API_KEY: "corta" }, "a@b.it", "A"), null);
  assert.equal(vistaFinanzasUrl({ FINANZAS_API_KEY: KEY }, "a@b.it", "A"), null);
});
