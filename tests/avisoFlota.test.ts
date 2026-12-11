import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import { avisarFlota, cuerpoAviso } from "../lib/avisoFlota";
import { sign } from "../lib/events";
import { ESTADOS_VEHICULO, normalizarEstado } from "../lib/importar";

const realFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = realFetch; });

const ENV = { HUB_PROPAGAR_TRASPORTI: "1", HUB_WEBHOOK_URL_TRASPORTI: "https://express.example/api/hub/webhook", HUB_WEBHOOK_KEY_TRASPORTI: "k".repeat(32) };

test("Fuera de servicio es un estado propio, distinto de En mecánica", () => {
  assert.equal(ESTADOS_VEHICULO.fuera_servicio, "Fuera de servicio");
  assert.equal(normalizarEstado("FUERA DE SERVICIO"), "fuera_servicio");
  assert.equal(normalizarEstado("fuori servizio"), "fuera_servicio");
  assert.equal(normalizarEstado("EN MECANICA MOTOR MALOGRADO"), "en_mecanica");
});

test("el aviso de flota lleva el formato del webhook de propagación", () => {
  const c = cuerpoAviso("trasporti", "FM342HY", "editar", "ana@x.it", new Date("2026-12-11T10:00:00Z"));
  assert.equal(c.destino, "trasporti");
  assert.equal(c.evento.entidad, "vehiculo");
  assert.equal(c.evento.entidadId, "FM342HY");
  assert.equal(c.evento.fecha, "2026-12-11T10:00:00.000Z");
});

test("con el interruptor y el webhook configurados, avisa firmado a Express", async () => {
  const llamadas: { url: string; init: RequestInit }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => { llamadas.push({ url, init }); return new Response("{}"); }) as typeof fetch;
  await avisarFlota("FM342HY", "editar", "ana@x.it", ENV);
  assert.equal(llamadas.length, 1);
  const h = llamadas[0].init.headers as Record<string, string>;
  assert.equal(llamadas[0].url, ENV.HUB_WEBHOOK_URL_TRASPORTI);
  assert.equal(h["X-GMNL-Signature"], sign(ENV.HUB_WEBHOOK_KEY_TRASPORTI, h["X-GMNL-Timestamp"], String(llamadas[0].init.body)));
});

test("sin el interruptor no sale nada, y un fallo de red no rompe el guardado", async () => {
  let n = 0;
  globalThis.fetch = (async () => { n++; throw new Error("caído"); }) as typeof fetch;
  await avisarFlota("X", "editar", null, { ...ENV, HUB_PROPAGAR_TRASPORTI: "0" });
  assert.equal(n, 0);
  await avisarFlota("X", "editar", null, ENV); // no lanza
  assert.equal(n, 1);
});

test("también avisa a Salute cuando tiene su interruptor y su webhook", async () => {
  const urls: string[] = [];
  globalThis.fetch = (async (url: string) => { urls.push(url); return new Response("{}"); }) as typeof fetch;
  const salute = { HUB_PROPAGAR_FARMACIA: "1", HUB_WEBHOOK_URL_FARMACIA: "https://salute.example/integraciones/hub/webhook", HUB_WEBHOOK_KEY_FARMACIA: "s".repeat(32) };
  await avisarFlota("FM342HY", "editar", null, { ...ENV, ...salute });
  assert.deepEqual(urls.sort(), [ENV.HUB_WEBHOOK_URL_TRASPORTI, salute.HUB_WEBHOOK_URL_FARMACIA].sort());
  urls.length = 0;
  await avisarFlota("FM342HY", "editar", null, salute);
  assert.deepEqual(urls, [salute.HUB_WEBHOOK_URL_FARMACIA]);
});
