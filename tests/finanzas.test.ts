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

import { clavesFarmacia, paseConFirmas, vistaFarmaciaUrl } from "../lib/finanzas";

test("Farmacia: usa la clave propia y las del hub, sin repetir ni claves cortas", () => {
  const a = "a".repeat(30), b = "b".repeat(30);
  assert.deepEqual(clavesFarmacia({ FARMACIA_VISTA_KEY: a, GMNL_API_KEYS_FARMACIA: ` ${b} , corta, ${a}` }), [a, b]);
  assert.deepEqual(clavesFarmacia({}), []);
});

test("Farmacia: el pase lleva una firma por cada clave y la vista abre /gmnl", () => {
  const a = "a".repeat(30), b = "b".repeat(30);
  const partes = paseConFirmas("y@x.it", "Y", [a, b], Date.UTC(2026, 11, 7)).split(".");
  assert.equal(partes.length, 3);
  assert.equal(partes[2], createHmac("sha256", `gmnl-vista:${b}`).update(partes[0]).digest("base64url"));
  const u = vistaFarmaciaUrl({ FARMACIA_WEB_URL: "https://farmacia.vercel.app/", GMNL_API_KEYS_FARMACIA: a }, "y@x.it", "Y");
  assert.ok(u && u.startsWith("https://farmacia.vercel.app/gmnl#t="));
  assert.equal(vistaFarmaciaUrl({ FARMACIA_WEB_URL: "https://farmacia.vercel.app" }, "y@x.it", "Y"), null);
});

import { clavesExpress, vistaExpressUrl } from "../lib/finanzas";

test("Express: firma con su clave propia y las que GMNL comparte con Trasporti", () => {
  const a = "a".repeat(30), b = "b".repeat(30), c = "c".repeat(30);
  assert.deepEqual(clavesExpress({ EXPRESS_VISTA_KEY: a, HUB_WEBHOOK_KEY_TRASPORTI: b, HUB_EVENTS_KEY_TRASPORTI: "corta", GMNL_API_KEYS_TRASPORTI: `${c}, ${a}` }), [a, b, c]);
  const u = vistaExpressUrl({ EXPRESS_WEB_URL: "https://express.vercel.app", HUB_WEBHOOK_KEY_TRASPORTI: b }, "y@x.it", "Y");
  assert.ok(u && u.startsWith("https://express.vercel.app/gmnl#t="));
  assert.equal(vistaExpressUrl({ EXPRESS_WEB_URL: "https://express.vercel.app" }, "y@x.it", "Y"), null);
});

import { vistaOnetrackUrl } from "../lib/finanzas";

test("OneTrack: abre /gmnl con su propia clave; sin clave válida no hay vista", () => {
  const k = "k".repeat(30);
  const u = vistaOnetrackUrl({ ONETRACK_WEB_URL: "https://onetrack.vercel.app/", ONETRACK_VISTA_KEY: k }, "y@x.it", "Y");
  assert.ok(u && u.startsWith("https://onetrack.vercel.app/gmnl#t="));
  assert.equal(vistaOnetrackUrl({ ONETRACK_WEB_URL: "https://onetrack.vercel.app", ONETRACK_VISTA_KEY: "corta" }, "y@x.it", "Y"), null);
});
