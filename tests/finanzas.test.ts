import test from "node:test";
import assert from "node:assert/strict";
import {
  elegirMes, facturasPorCobrar, finanzasUrl, mesesDisponibles, movimientosSocios, proveedoresPorPagar, resumenMes, totalPor,
  type FacturaCliente, type FacturaProveedor, type Movimiento,
} from "../lib/finanzas";

const mov = (f: string, a: number, cat: string, cp = ""): Movimiento => ({ id: `${f}${a}${cat}`, f, a, cat, cp, d: "" });
const movs = [
  mov("2026-10-02", 5000, "Cobro Univex"),
  mov("2026-10-03", -120, "Carburante"),
  mov("2026-10-05", -80, "Carburante"),
  mov("2026-10-06", -1700, "Estipendios"),
  mov("2026-10-07", -500, "Abonos a socios", "Socio"),
  mov("2026-11-01", -50, "Peajes y multas"),
];

test("la lectura va a la ruta de solo lectura de Finanzas", () => {
  assert.equal(finanzasUrl("https://gamonal-finanzas.vercel.app"), "https://gamonal-finanzas.vercel.app/api/onedriver?mod=gmnl");
});

test("meses en orden y mes elegido: el pedido si existe, si no el último", () => {
  const ms = mesesDisponibles(movs);
  assert.deepEqual(ms, ["2026-10", "2026-11"]);
  assert.equal(elegirMes("2026-10", ms), "2026-10");
  assert.equal(elegirMes("2030-01", ms), "2026-11");
  assert.equal(elegirMes(undefined, []), null);
});

test("el resumen del mes suma por categoría y deja fuera a los socios", () => {
  const r = resumenMes(movs, "2026-10");
  assert.equal(r.entradas, 5000);
  assert.equal(r.cobros, 5000);
  assert.equal(r.salidas, 1900);
  assert.equal(r.neto, 3100);
  assert.deepEqual(r.porCategoria.map((c) => [c.cat, c.total, c.n]), [["Estipendios", 1700, 1], ["Carburante", 200, 2]]);
  assert.deepEqual(movimientosSocios(movs).map((m) => m.cat), ["Abonos a socios"]);
});

test("por cobrar y por pagar ignoran lo saldado y las notas de crédito", () => {
  const f = (num: string, pend: number, nc = false, vence: string | null = "2026-12-01"): FacturaCliente =>
    ({ num, f: "2026-11-01", cliente: "Univex", mes: "2026-10", tot: 100, cobrado: 0, pend, estado: "", vence, dias_venc: null, nc });
  assert.deepEqual(facturasPorCobrar([f("1", 0), f("2", 50, true), f("3", 40, false, "2026-12-09"), f("4", 30)]).map((x) => x.num), ["4", "3"]);
  const p = (prov: string, pend: number): FacturaProveedor => ({ prov, f: "2026-11-01", num: "1", tipo: "Factura", tot: 100, pagado: 0, pend, estado: "" });
  const pp = proveedoresPorPagar([p("A", 0), p("B", 10), p("C", 70), p("B", 5)]);
  assert.deepEqual(pp.map((x) => x.prov), ["C", "B", "B"]);
  assert.deepEqual(totalPor(pp, (x) => x.prov, (x) => x.pend), [{ nombre: "C", total: 70, n: 1 }, { nombre: "B", total: 15, n: 2 }]);
});
