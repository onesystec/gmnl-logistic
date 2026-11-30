import test from "node:test";
import assert from "node:assert/strict";
import { OneTrackProvider } from "../lib/gps/onetrack";

const vehicles = [
  { id: "1", name: "Camión 1", plate: "ab 123 cd", lastPosition: { ts: "2026-11-30T10:00:00Z", lat: 45.5, lng: 9.3, speed: 62, angle: 90, ignition: true } },
  { id: "2", name: "Sin placa", plate: null, lastPosition: { ts: "2026-11-30T10:00:00Z", lat: 1, lng: 1, speed: 0, angle: 0, ignition: false } },
  { id: "3", name: "Sin posición", plate: "ZZ999ZZ", lastPosition: null },
  { id: "4", name: "Ignición desconocida", plate: "EF456GH", lastPosition: { ts: "2026-11-30T10:00:00Z", lat: 45.6, lng: 9.4, speed: 0, angle: 0, ignition: null } },
];

test("convierte la API pública de OneTrack al formato del hub", async () => {
  let seen: { url: string; auth: string | null } | null = null;
  const fake = (async (url: string, init?: RequestInit) => {
    seen = { url, auth: new Headers(init?.headers).get("authorization") };
    return new Response(JSON.stringify(vehicles), { status: 200 });
  }) as unknown as typeof fetch;
  const r = await new OneTrackProvider("https://onetrack.example/", "osk_live_x", fake).listPositions();
  assert.equal(seen!.url, "https://onetrack.example/v1/vehicles");
  assert.equal(seen!.auth, "Bearer osk_live_x");
  assert.deepEqual(r.map((p) => p.targa), ["AB123CD", "EF456GH"]);
  assert.equal(r[0].speed, 62);
  assert.equal(r[0].ignition, true);
  assert.equal(r[1].ignition, false);
  assert.equal(r[0].provider, "onetrack");
});

test("un error de OneTrack se informa con su código", async () => {
  const fake = (async () => new Response("no", { status: 401 })) as unknown as typeof fetch;
  await assert.rejects(() => new OneTrackProvider("https://x", "k", fake).listPositions(), /401/);
});
