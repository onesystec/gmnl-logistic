import test from "node:test";
import assert from "node:assert/strict";
import { isModo, isTema, SCRIPT_TEMA, temaPorFecha } from "../lib/tema";

const f = (y: number, m: number, d: number) => new Date(y, m - 1, d, 12);

test("el tema automático sigue las épocas del año", () => {
  assert.equal(temaPorFecha(f(2026, 1, 6)), "navidad");
  assert.equal(temaPorFecha(f(2026, 1, 7)), "invierno");
  assert.equal(temaPorFecha(f(2026, 3, 19)), "invierno");
  assert.equal(temaPorFecha(f(2026, 3, 20)), "primavera");
  assert.equal(temaPorFecha(f(2026, 6, 20)), "primavera");
  assert.equal(temaPorFecha(f(2026, 6, 21)), "verano");
  assert.equal(temaPorFecha(f(2026, 9, 22)), "verano");
  assert.equal(temaPorFecha(f(2026, 9, 23)), "otono");
  assert.equal(temaPorFecha(f(2026, 11, 30)), "otono");
  assert.equal(temaPorFecha(f(2026, 12, 1)), "navidad");
  assert.equal(temaPorFecha(f(2026, 12, 31)), "navidad");
});

test("los valores válidos de modo y tema", () => {
  assert.equal(isModo("oscuro"), true);
  assert.equal(isModo("morado"), false);
  assert.equal(isTema("navidad"), true);
  assert.equal(isTema(null), false);
});

// Ejecuta el script de <head> con un documento y un localStorage falsos y devuelve los atributos que pone.
function correr(guardado: Record<string, string>, hoy: Date) {
  const attrs: Record<string, string> = {};
  const RealDate = Date;
  class FakeDate extends RealDate {
    constructor() { super(hoy.getTime()); }
  }
  const doc = { documentElement: { setAttribute: (k: string, v: string) => { attrs[k] = v; } } };
  const ls = { getItem: (k: string) => guardado[k] ?? null };
  new Function("document", "localStorage", "Date", SCRIPT_TEMA)(doc, ls, FakeDate);
  return attrs;
}

test("el script de arranque elige la misma época que temaPorFecha", () => {
  for (const [m, d] of [[1, 3], [2, 10], [4, 1], [7, 15], [10, 5], [12, 25]] as const) {
    const fecha = f(2026, m, d);
    assert.equal(correr({ "gmnl-tema": "auto" }, fecha)["data-tema"], temaPorFecha(fecha), `${m}/${d}`);
    assert.equal(correr({}, fecha)["data-tema"], "gmnl", `sin nada guardado: azul GMNL (${m}/${d})`);
  }
});

test("el script respeta el tema y el modo guardados", () => {
  const a = correr({ "gmnl-tema": "verano", "gmnl-modo": "oscuro" }, f(2026, 12, 25));
  assert.equal(a["data-tema"], "verano");
  assert.equal(a["data-modo"], "oscuro");
});

test("los cuatro temas principales: Claro, Noche, Navidad y Océano", async () => {
  const { temaPrincipal } = await import("../lib/tema");
  assert.equal(temaPrincipal("gmnl", "claro"), "claro");
  assert.equal(temaPrincipal("gmnl", "auto"), "claro");
  assert.equal(temaPrincipal("gmnl", "oscuro"), "noche");
  assert.equal(temaPrincipal("navidad", "oscuro"), "navidad");
  assert.equal(temaPrincipal("verano", "claro"), null);
  const a = correr({ "gmnl-tema": "oceano" }, f(2026, 12, 25));
  assert.equal(a["data-tema"], "oceano");
});
