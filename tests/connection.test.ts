import test from "node:test";
import assert from "node:assert/strict";
import { conexionDe, hace } from "../lib/connection";

const K = "k".repeat(30);

test("sin nada configurado la app figura sin configurar", () => {
  assert.equal(conexionDe("farmacia", null, {}).estado, "sin_configurar");
});

test("con clave de lectura pero sin comunicación, configurada", () => {
  const c = conexionDe("farmacia", null, { GMNL_API_KEYS_FARMACIA: K });
  assert.equal(c.estado, "configurada");
  assert.equal(c.lectura, true);
  assert.equal(c.eventos, false);
});

test("con configuración y una comunicación, conectada", () => {
  assert.equal(conexionDe("trasporti", "2026-06-10T10:00:00Z", { HUB_EVENTS_KEY_TRASPORTI: K }).estado, "conectada");
});

test("una clave corta no cuenta", () => {
  assert.equal(conexionDe("onetrack", "2026-06-10T10:00:00Z", { GMNL_API_KEYS_ONETRACK: "corta", HUB_EVENTS_KEY_ONETRACK: "corta" }).estado, "sin_configurar");
});

test("el webhook cuenta solo con interruptor, dirección y clave", () => {
  const base = { HUB_WEBHOOK_URL_FINANZAS: "https://x.it/h", HUB_WEBHOOK_KEY_FINANZAS: K };
  assert.equal(conexionDe("finanzas", null, base).webhook, false);
  assert.equal(conexionDe("finanzas", null, { ...base, HUB_PROPAGAR_FINANZAS: "1" }).webhook, true);
});

test("el tiempo desde la última comunicación se dice en palabras", () => {
  const now = Date.parse("2026-06-10T12:00:00Z");
  assert.equal(hace("2026-06-10T11:59:50Z", now), "ahora mismo");
  assert.equal(hace("2026-06-10T11:55:00Z", now), "hace 5 min");
  assert.equal(hace("2026-06-10T09:00:00Z", now), "hace 3 h");
  assert.equal(hace("2026-06-05T12:00:00Z", now), "hace 5 días");
});
