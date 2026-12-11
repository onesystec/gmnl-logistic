import test from "node:test";
import assert from "node:assert/strict";
import { avisoMasUrgente, avisoTexto, diasHasta, docEstado, movimiento, normalizeTargaInput, parseEntero, parseFecha } from "../lib/vehicles";

const hoy = new Date("2026-06-10T15:30:00Z");

test("los días hasta el vencimiento se cuentan por día", () => {
  assert.equal(diasHasta("2026-06-10", hoy), 0);
  assert.equal(diasHasta("2026-06-11", hoy), 1);
  assert.equal(diasHasta("2026-06-09", hoy), -1);
  assert.equal(diasHasta("basura", hoy), null);
});

test("estado del documento: vencido, por vencer a 30 días, al día y sin fecha", () => {
  assert.equal(docEstado("2026-06-09", hoy).estado, "vencido");
  assert.equal(docEstado("2026-07-10", hoy).estado, "por_vencer"); // 30 días
  assert.equal(docEstado("2026-07-11", hoy).estado, "al_dia"); // 31 días
  assert.equal(docEstado(null, hoy).estado, "sin_fecha");
});

test("el aviso es el documento más urgente y vencido gana a por vencer", () => {
  const a = avisoMasUrgente(
    [
      { tipo: "seguro", vence: "2026-06-20", numero: null },
      { tipo: "bollo", vence: "2026-06-01", numero: null },
      { tipo: "revision", vence: "2027-01-01", numero: null },
    ],
    hoy,
  );
  assert.equal(a?.tipo, "bollo");
  assert.equal(avisoTexto(a), "Bollo (impuesto) vencido hace 9 día(s)");
});

test("sin documentos urgentes no hay aviso", () => {
  assert.equal(avisoMasUrgente([{ tipo: "seguro", vence: "2027-01-01", numero: null }, { tipo: "otro", vence: null, numero: null }], hoy), null);
  assert.equal(avisoTexto(null), null);
});

test("la matrícula se normaliza", () => {
  assert.equal(normalizeTargaInput(" ab 123 cd "), "AB123CD");
});

test("las fechas y números de los formularios se validan", () => {
  assert.equal(parseFecha(""), null);
  assert.equal(parseFecha("2026-02-30"), undefined);
  assert.equal(parseFecha("2026-02-28"), "2026-02-28");
  assert.equal(parseFecha("28/02/2026"), undefined);
  assert.equal(parseEntero(""), null);
  assert.equal(parseEntero("12a"), undefined);
  assert.equal(parseEntero("125000"), 125000);
});

test("movimiento según el GPS", () => {
  assert.equal(movimiento(undefined), "sin_gps");
  assert.equal(movimiento({ speed: 30, stale: true }), "sin_senal");
  assert.equal(movimiento({ speed: 30, stale: false }), "en_marcha");
  assert.equal(movimiento({ speed: 0, stale: false }), "parado");
  assert.equal(movimiento({ speed: null, stale: false }), "parado");
});

test("combustible: se lleva a diesel o benzina cuando es claro y el resto se guarda tal cual", async () => {
  const { combustibleCanon, combustibleTexto } = await import("../lib/vehicles");
  assert.equal(combustibleCanon("GASOLIO"), "diesel");
  assert.equal(combustibleCanon("Diésel"), "diesel");
  assert.equal(combustibleCanon(" benzina "), "benzina");
  assert.equal(combustibleCanon("Gasolina"), "benzina");
  assert.equal(combustibleCanon("BENZINA/GPL"), "BENZINA/GPL");
  assert.equal(combustibleCanon("Elettrico"), "Elettrico");
  assert.equal(combustibleCanon(""), null);
  assert.equal(combustibleTexto("diesel"), "Diésel");
  assert.equal(combustibleTexto("METANO"), "METANO");
});

test("categoría de consumo: solo los valores de la lista", async () => {
  const { isCategoriaConsumo, categoriaConsumoTexto } = await import("../lib/vehicles");
  assert.equal(isCategoriaConsumo("h2_l2"), true);
  assert.equal(isCategoriaConsumo("H2_L2"), false);
  assert.equal(categoriaConsumoTexto("casonato"), "Casonato");
  assert.equal(categoriaConsumoTexto(null), null);
});
