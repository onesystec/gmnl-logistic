import test from "node:test";
import assert from "node:assert/strict";
import { sign } from "../lib/events";
import { clasificar, construirEntrega, destinosDe, parseRegla, proximoIntento, switchName, switchOn, webhookConfig, type Regla } from "../lib/propagation";

const SECRET = "w".repeat(30);
const evento = { id: "e1", app: "trasporti" as const, entidad: "chofer", entidadId: "7", accion: "editar" as const, usuario: "ana", fecha: "2026-06-10T10:00:00.000Z", antes: null, despues: { tel: "2" }, detalles: null };
const r = (id: number, entidad: string, origen: Regla["origen"], destino: Regla["destino"], activa = true): Regla => ({ id, entidad, origen, destino, activa });

test("el interruptor de cada app está apagado salvo que valga exactamente 1", () => {
  assert.equal(switchName("farmacia"), "HUB_PROPAGAR_FARMACIA");
  assert.equal(switchOn("farmacia", {}), false);
  assert.equal(switchOn("farmacia", { HUB_PROPAGAR_FARMACIA: "true" }), false);
  assert.equal(switchOn("farmacia", { HUB_PROPAGAR_FARMACIA: "1" }), true);
});

test("el webhook exige dirección válida y clave de 24 caracteres", () => {
  assert.equal(webhookConfig("farmacia", {}), null);
  assert.equal(webhookConfig("farmacia", { HUB_WEBHOOK_URL_FARMACIA: "https://x.it/hook", HUB_WEBHOOK_KEY_FARMACIA: "corta" }), null);
  assert.equal(webhookConfig("farmacia", { HUB_WEBHOOK_URL_FARMACIA: "ftp://x", HUB_WEBHOOK_KEY_FARMACIA: SECRET }), null);
  assert.deepEqual(webhookConfig("farmacia", { HUB_WEBHOOK_URL_FARMACIA: "https://x.it/hook", HUB_WEBHOOK_KEY_FARMACIA: SECRET }), { url: "https://x.it/hook", secret: SECRET });
});

test("solo se reenvía a las reglas activas de esa entidad y origen, sin repetir destino", () => {
  const reglas = [r(1, "chofer", "trasporti", "farmacia"), r(2, "chofer", "trasporti", "farmacia"), r(3, "chofer", "trasporti", "onetrack", false),
    r(4, "vehiculo", "trasporti", "onetrack"), r(5, "chofer", "farmacia", "trasporti"), r(6, "chofer", "trasporti", "finanzas")];
  assert.deepEqual(destinosDe(reglas, evento).map((d) => [d.regla.id, d.destino]), [[1, "farmacia"], [6, "finanzas"]]);
});

test("la respuesta de la app destino se clasifica", () => {
  assert.equal(clasificar(200), "ok");
  assert.equal(clasificar(204), "ok");
  assert.equal(clasificar(409), "conflicto");
  assert.equal(clasificar(500), "fallo");
  assert.equal(clasificar(401), "fallo");
});

test("los reintentos esperan cada vez más", () => {
  const t0 = new Date("2026-06-10T10:00:00Z");
  assert.equal(proximoIntento(1, t0).getTime() - t0.getTime(), 60_000);
  assert.equal(proximoIntento(3, t0).getTime() - t0.getTime(), 30 * 60_000);
  assert.equal(proximoIntento(9, t0).getTime() - t0.getTime(), 720 * 60_000);
});

test("la entrega va firmada con la clave del destino", () => {
  const e = construirEntrega({ url: "https://x.it/hook", secret: SECRET }, evento, "farmacia", 1, 99, 1_780_000_000_000);
  assert.equal(e.headers["X-GMNL-Destino"], "farmacia");
  assert.equal(e.headers["X-GMNL-Signature"], sign(SECRET, e.headers["X-GMNL-Timestamp"], e.body));
  assert.equal(JSON.parse(e.body).evento.entidadId, "7");
});

test("una regla necesita entidad válida, apps conocidas y distintas", () => {
  assert.deepEqual(parseRegla("Chofer", "trasporti", "farmacia"), { entidad: "chofer", origen: "trasporti", destino: "farmacia" });
  assert.equal(parseRegla("chofer", "trasporti", "trasporti"), null);
  assert.equal(parseRegla("chofer", "x", "farmacia"), null);
  assert.equal(parseRegla("Mal nombre", "trasporti", "farmacia"), null);
});
