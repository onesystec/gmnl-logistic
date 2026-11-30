import test from "node:test";
import assert from "node:assert/strict";
import { leerDocumento, lecturaConfigurada, normalizarLectura } from "../lib/docLectura";
import { compararLectura } from "../lib/docComparar";
import { verificar, type Entrada } from "../lib/verification";

const base = { tipoDetectado: "libretto", targa: "AB123CD", vin: "ZFA25000001234567", emision: null, vence: null, numero: "X1", marca: "FIAT", modelo: "DUCATO", anio: 2019, combustible: "Diesel", titular: null, primeraMatricula: null, fechaRegistro: null, ultimaRevision: null };
const veh = { targa: "ab-123 cd", vin: null, marca: null, modelo: "Ducato", anio: 2019, combustible: null };

test("normalizar: JSON dentro de texto, placa canónica, fechas inválidas a null", () => {
  const l = normalizarLectura('Aquí va: {"tipoDetectado":"seguro","targa":"ab 123-cd","vin":" zfa2500 ","emision":"2026-01-05","vence":"31/12/2026","numero":"P-9","marca":null,"modelo":"Ducato","anio":1800,"combustible":""}');
  assert.ok(l);
  assert.equal(l!.targa, "AB123CD");
  assert.equal(l!.vin, "ZFA2500");
  assert.equal(l!.emision, "2026-01-05");
  assert.equal(l!.vence, null);
  assert.equal(l!.anio, null);
  assert.equal(l!.combustible, null);
  assert.equal(normalizarLectura("no hay json"), null);
});

test("sin clave no hay lectura y no se llama a nada; con clave la petición lleva la clave en la cabecera", async () => {
  assert.equal(lecturaConfigurada({}), false);
  assert.equal(await leerDocumento("data:application/pdf;base64,AAAA", "seguro", {}), null);
  let url = "", key: string | null = null, body = "";
  const f = (async (u: string, i?: RequestInit) => { url = u; key = new Headers(i?.headers).get("x-api-key"); body = String(i?.body); return new Response(JSON.stringify({ content: [{ type: "text", text: '{"targa":"AB123CD","vence":"2027-01-01"}' }] })); }) as unknown as typeof fetch;
  const r = await leerDocumento("data:image/jpeg;base64,AAAA", "revision", { ANTHROPIC_API_KEY: "k" }, f);
  assert.equal(url, "https://api.anthropic.com/v1/messages");
  assert.equal(key, "k");
  assert.ok(!body.includes('"k"') || !body.includes("x-api-key"));
  assert.equal(r?.vence, "2027-01-01");
  const mala = (async () => new Response("no", { status: 500 })) as unknown as typeof fetch;
  assert.equal(await leerDocumento("data:image/jpeg;base64,AAAA", "otro", { ANTHROPIC_API_KEY: "k" }, mala), null);
});

test("comparar: misma placa (con guiones) no bloquea y propone datos vacíos; otra placa o telaio bloquea", () => {
  const ok = compararLectura(base, veh, null);
  assert.equal(ok.coincideTarga, true);
  assert.equal(ok.bloquear, false);
  assert.deepEqual(ok.diferencias.map((d) => d.campo).sort(), ["combustible", "marca", "vin"]); // modelo y año ya coinciden
  const otra = compararLectura({ ...base, targa: "ZZ999ZZ" }, veh, null);
  assert.equal(otra.bloquear, true);
  const vin = compararLectura({ ...base, targa: null }, { ...veh, vin: "OTROVIN123" }, null);
  assert.equal(vin.coincideVin, false);
  assert.equal(vin.bloquear, true);
});

test("comparar: modelo distinto se marca como diferencia (no vacío); reemplazo de documentos", () => {
  const d = compararLectura({ ...base, modelo: "BOXER" }, veh, null).diferencias.find((x) => x.campo === "modelo")!;
  assert.equal(d.vacio, false);
  assert.equal(d.actual, "Ducato");
  const hoy = new Date("2026-11-30T12:00:00Z");
  assert.equal(compararLectura({ ...base, vence: "2027-05-01" }, veh, { vence: "2026-01-01", tieneDatos: true }, hoy).reemplazo.requiereConfirmar, false);
  const antiguo = compararLectura({ ...base, vence: "2026-12-15" }, veh, { vence: "2027-06-01", tieneDatos: true }, hoy);
  assert.equal(antiguo.reemplazo.requiereConfirmar, true);
  assert.equal(compararLectura(base, veh, null).reemplazo.existe, false);
});

test("verificación: documentos vencidos y por vencer generan alertas", () => {
  const e: Entrada = { ahora: new Date("2026-11-30T12:00:00Z"), gps: [], trasporti: null, trabajadores: [], flota: [
    { targa: "AA111AA", activo: true, apps: [], gpsProvider: null, docs: [{ tipo: "seguro", vence: "2026-11-20" }, { tipo: "revision", vence: "2026-12-10" }, { tipo: "bollo", vence: "2027-06-01" }] },
  ] };
  const t = verificar(e).map((h) => h.tipo);
  assert.ok(t.includes("doc_vencido") && t.includes("doc_por_vencer"));
  assert.equal(t.filter((x) => x.startsWith("doc_")).length, 2);
});

test("libretto italiano: fechas dd.mm.aaaa, año como texto, titular y revisión estimada", () => {
  const l = normalizarLectura(JSON.stringify({ tipoDetectado: "libretto", targa: "ER643VY", vin: "ZFA26300009224494", anio: "23.07.2013", marca: "FIAT", modelo: "DOBLO", combustible: "BENZINA/METANO", titular: "GAMONAL AYALA YAN CARLOS", primeraMatricula: "23.07.2013", fechaRegistro: "04.03.2024", ultimaRevision: "29.03.2022" }))!;
  assert.equal(l.anio, 2013);
  assert.equal(l.primeraMatricula, "2013-07-23");
  assert.equal(l.fechaRegistro, "2024-03-04");
  assert.equal(l.ultimaRevision, "2022-03-29");
  const veh2 = { targa: "ER643VY", vin: null, marca: "FIAT", modelo: "DOBLO", anio: null, combustible: null, titular: null, fechaCompra: null };
  const c = compararLectura(l, veh2, null);
  assert.deepEqual(c.diferencias.map((d) => d.campo).sort(), ["anio", "combustible", "fechaCompra", "titular", "vin"]); // marca y modelo ya coinciden
  assert.ok(c.diferencias.every((d) => d.vacio));
  assert.deepEqual(c.revision, { ultima: "2022-03-29", proxima: "2024-03-29", desde: "ultima" });
  const sin = compararLectura({ ...l, ultimaRevision: null }, veh2, null);
  assert.equal(sin.revision?.proxima, "2017-07-23");
  assert.equal(sin.revision?.desde, "matricula");
  assert.equal(compararLectura(l, veh2, null, new Date(), "2030-01-01").revision, null); // no se pisa una fecha más nueva
});
