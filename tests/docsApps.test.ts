import test from "node:test";
import assert from "node:assert/strict";
import { documentosDe, esDocParaApps, fotoDe, kmDe, type DocFirmaRow } from "../lib/docsApps";

const fila = (vehicle_id: number, tipo: string, firma: string): DocFirmaRow => ({ vehicle_id, tipo, firma, mime: "application/pdf", nombre_original: `${tipo}.pdf`, bytes: 1234 });

test("se comparten con las apps el Libretto, el Seguro, el Bollo y «Otro documento»", () => {
  for (const t of ["libretto", "seguro", "bollo", "otro"]) assert.equal(esDocParaApps(t), true);
  for (const t of ["revision", "../x", ""]) assert.equal(esDocParaApps(t), false);
});

test("cada vehículo recibe sus dos documentos, y null si GMNL no tiene el archivo", () => {
  const filas = [fila(1, "libretto", "aaa"), fila(1, "seguro", "bbb"), fila(2, "seguro", "ccc")];
  assert.deepEqual(documentosDe(filas, 1).libretto, { firma: "aaa", mime: "application/pdf", nombre: "libretto.pdf", bytes: 1234 });
  assert.equal(documentosDe(filas, 2).libretto, null);
  assert.equal(documentosDe(filas, 2).seguro?.firma, "ccc");
  assert.deepEqual(documentosDe(filas, 3), { libretto: null, seguro: null, bollo: null, otro: null });
});

test("foto: firma del vehículo o null", () => {
  assert.deepEqual(fotoDe([{ id: 1, firma: "f", mime: "image/jpeg", bytes: "99" as unknown as number }], 1), { firma: "f", mime: "image/jpeg", bytes: 99 });
  assert.equal(fotoDe([], 1), null);
});

test("km: odómetro base + km diarios desde la fecha del base, sin km de prueba; sin base no hay odómetro", () => {
  const canon = (t: string) => t.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const bases = [{ id: 1, km_base: 1000, km_base_desde: "2026-06-10" }];
  const dias = [
    { targa: "AB 123 CD", dia: "2026-06-09", km: 500 }, // antes del base: no cuenta
    { targa: "ab123cd", dia: "2026-06-10", km: 100.25 },
    { targa: "AB123CD", dia: "2026-06-11", km: 50 },
    { targa: "AB123CD", dia: "2026-06-12", km: 999, prueba: true },
    { targa: "ZZ999ZZ", dia: "2026-06-11", km: 70 },
  ];
  assert.deepEqual(kmDe({ id: 1, targa: "AB123CD", proximoServiceKm: 21000 }, bases, dias, canon), { odometro: 1150.3, proximoService: 21000 });
  assert.deepEqual(kmDe({ id: 2, targa: "ZZ999ZZ", proximoServiceKm: null }, bases, dias, canon), { odometro: null, proximoService: null });
});
