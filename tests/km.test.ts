import test from "node:test";
import assert from "node:assert/strict";
import { diasRango, inicioDiaRoma, kmPrueba, odometroEstimado, parseOneTrackKm, resumenKm, sumarDias } from "../lib/km";
import { pedirKmDia } from "../lib/kmOnetrack";
import { verificar, type Entrada } from "../lib/verification";

test("días: sumar y rango", () => {
  assert.equal(sumarDias("2026-02-28", 1), "2026-03-01");
  assert.deepEqual(diasRango("2026-11-29", "2026-12-01"), ["2026-11-29", "2026-11-30", "2026-12-01"]);
});

test("el día de Roma empieza a las 23:00 UTC en invierno y 22:00 en verano", () => {
  assert.equal(inicioDiaRoma("2026-11-30").toISOString(), "2026-11-29T23:00:00.000Z");
  assert.equal(inicioDiaRoma("2026-07-15").toISOString(), "2026-07-14T22:00:00.000Z");
});

test("parseOneTrackKm normaliza placas, suma repetidas e ignora inválidas", () => {
  const r = parseOneTrackKm({ vehicles: [
    { plate: "ab 123-cd", distanceKm: 10.5, drivingHours: 1, trips: 2 },
    { plate: "AB123CD", distanceKm: 4.5, drivingHours: 0.5, trips: 1 },
    { plate: null, distanceKm: 9 }, { plate: "ZZ1", distanceKm: -3 },
  ] });
  assert.deepEqual(r, [{ targa: "AB123CD", km: 15, horas: 1.5, viajes: 3 }]);
  assert.throws(() => parseOneTrackKm({}));
});

test("pedirKmDia pide un día exacto con la clave", async () => {
  let url = "", auth: string | null = null;
  const f = (async (u: string, i?: RequestInit) => { url = u; auth = new Headers(i?.headers).get("authorization"); return new Response(JSON.stringify({ vehicles: [{ plate: "AA1", distanceKm: 5 }] })); }) as unknown as typeof fetch;
  const r = await pedirKmDia({ url: "https://o.example", key: "k" }, "2026-11-30", f);
  assert.match(url, /from=2026-11-29T23%3A00%3A00.000Z&to=2026-11-30T23%3A00%3A00.000Z/);
  assert.equal(auth, "Bearer k");
  assert.equal(r[0].km, 5);
});

test("resumen y odómetro estimado", () => {
  const f = [{ dia: "2026-11-30", km: 10 }, { dia: "2026-11-29", km: 20 }, { dia: "2026-11-20", km: 30 }, { dia: "2026-10-31", km: 40 }];
  const r = resumenKm(f, "2026-11-30");
  assert.deepEqual([r.hoy, r.ayer, r.sieteDias, r.mes, r.total], [10, 20, 30, 60, 100]);
  assert.equal(odometroEstimado(1000, "2026-11-20", f), 1060);
  assert.equal(odometroEstimado(null, null, f), null);
});

test("km de prueba son estables", () => {
  assert.equal(kmPrueba("ab-123", "2026-11-30"), kmPrueba("AB123", "2026-11-30"));
});

test("verificación marca km absurdos y placas sin ficha, no los de prueba", () => {
  const e: Entrada = { ahora: new Date(), gps: [], flota: [{ targa: "AA111AA", activo: true, apps: [], gpsProvider: null }], trasporti: null, trabajadores: [],
    km: [{ targa: "AA111AA", dia: "2026-11-29", km: 2000, prueba: false }, { targa: "BB222BB", dia: "2026-11-29", km: 50, prueba: false }, { targa: "CC333CC", dia: "2026-11-29", km: 9999, prueba: true }] };
  const t = verificar(e).map((h) => h.tipo);
  assert.ok(t.includes("km_absurdo") && t.includes("km_sin_ficha"));
  assert.equal(verificar(e).filter((h) => h.titulo.includes("CC333CC")).length, 0);
});
