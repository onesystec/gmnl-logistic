import test from "node:test";
import assert from "node:assert/strict";
import { agruparPorVencimiento, claseVence, comparar, grupoDe, isVista, proximoVencimiento } from "../lib/vistas";

const hoy = new Date("2026-12-04T12:00:00Z");

test("vencimiento más próximo: el menor número de días entre los documentos con fecha", () => {
  assert.equal(proximoVencimiento([{ vence: "2027-06-01" }, { vence: "2026-12-14" }, { vence: null }], hoy), 10);
  assert.equal(proximoVencimiento([{ vence: "2026-11-30" }, { vence: "2027-01-01" }], hoy), -4);
  assert.equal(proximoVencimiento([{ vence: null }], hoy), null);
  assert.equal(proximoVencimiento([], hoy), null);
});

test("grupos: vencido, 30, 60, vigente y sin documentos; agrupado y ordenado del más urgente al menos", () => {
  assert.deepEqual([-1, 0, 30, 31, 60, 61, null].map(grupoDe), ["vencido", "30", "30", "60", "60", "vigente", "sin"]);
  const g = agruparPorVencimiento([{ id: "a", proximo: 90 }, { id: "b", proximo: -3 }, { id: "c", proximo: 12 }, { id: "d", proximo: null }, { id: "e", proximo: 5 }, { id: "f", proximo: -20 }]);
  assert.deepEqual(g.map((x) => [x.id, x.items.map((i) => i.id)]), [["vencido", ["f", "b"]], ["30", ["e", "c"]], ["vigente", ["a"]], ["sin", ["d"]]]);
});

test("orden: texto sin acentos ni mayúsculas, números naturales y lo vacío al final", () => {
  assert.deepEqual(["Zeta", "álvaro", null, "Beta"].sort(comparar), ["álvaro", "Beta", "Zeta", null]);
  assert.deepEqual(["AB10", "AB9"].sort(comparar), ["AB9", "AB10"]);
  assert.deepEqual([5, null, 1].sort(comparar), [1, 5, null]);
});

test("color del vencimiento y vistas válidas", () => {
  assert.equal(claseVence("2026-11-01", hoy), "veh-mal");
  assert.equal(claseVence("2026-12-20", hoy), "veh-aviso");
  assert.equal(claseVence("2027-12-20", hoy), "veh-ok");
  assert.equal(claseVence(null, hoy), "veh-gris");
  assert.ok(isVista("lista") && !isVista("mapa"));
});

test("grupos de lista: GMNL arriba; luego las dos apps, Express, Salute y sin app", async () => {
  const { grupoLista, agruparPorTexto } = await import("../lib/vistas");
  assert.equal(grupoLista(["trasporti"], true), "gmnl");
  assert.equal(grupoLista(["trasporti", "farmacia"]), "ambas");
  assert.equal(grupoLista(["farmacia"]), "farmacia");
  assert.equal(grupoLista([]), "ninguna");
  const g = agruparPorTexto([{ a: "Oficina" }, { a: null }, { a: "Almacén" }, { a: "Oficina" }], (x) => x.a, "Sin área");
  assert.deepEqual(g.map((x) => [x.titulo, x.items.length]), [["Almacén", 1], ["Oficina", 2], ["Sin área", 1]]);
});

test("grupos según el área cuando aún no está activado en las apps", async () => {
  const { appsConArea, enGmnl, grupoLista } = await import("../lib/vistas");
  assert.deepEqual(appsConArea([], "EXPRESS"), ["trasporti"]);
  assert.deepEqual(appsConArea([], "FARMACIA"), ["farmacia"]);
  assert.equal(enGmnl(false, "Chofer", "ADMIN"), true);
  assert.equal(enGmnl(false, "Administrador", "EXPRESS"), false);
  assert.equal(grupoLista(appsConArea([], "EXPRESS"), enGmnl(false, "Chofer", "EXPRESS")), "trasporti");
});
