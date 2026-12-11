import test from "node:test";
import assert from "node:assert/strict";
import { documentosDe, esDocParaApps, type DocFirmaRow } from "../lib/docsApps";

const fila = (vehicle_id: number, tipo: string, firma: string): DocFirmaRow => ({ vehicle_id, tipo, firma, mime: "application/pdf", nombre_original: `${tipo}.pdf`, bytes: 1234 });

test("solo el Libretto y el Seguro se comparten con las apps", () => {
  assert.equal(esDocParaApps("libretto"), true);
  assert.equal(esDocParaApps("seguro"), true);
  for (const t of ["bollo", "otro", "revision", "../x", ""]) assert.equal(esDocParaApps(t), false);
});

test("cada vehículo recibe sus dos documentos, y null si GMNL no tiene el archivo", () => {
  const filas = [fila(1, "libretto", "aaa"), fila(1, "seguro", "bbb"), fila(2, "seguro", "ccc")];
  assert.deepEqual(documentosDe(filas, 1).libretto, { firma: "aaa", mime: "application/pdf", nombre: "libretto.pdf", bytes: 1234 });
  assert.equal(documentosDe(filas, 2).libretto, null);
  assert.equal(documentosDe(filas, 2).seguro?.firma, "ccc");
  assert.deepEqual(documentosDe(filas, 3), { libretto: null, seguro: null });
});
