import test from "node:test";
import assert from "node:assert/strict";
import { mergePositions } from "../lib/gps/index";
import type { GpsProvider, VehiclePosition } from "../lib/gps/types";

const pos = (targa: string, provider: string, updatedAt = new Date().toISOString()): VehiclePosition => ({
  targa, lat: 45, lng: 9, speed: 0, speedUnit: "km/h", ignition: true, direction: 0, updatedAt, provider,
});
const fake = (name: string, positions: VehiclePosition[] | Error): GpsProvider => ({
  name,
  listPositions: async () => { if (positions instanceof Error) throw positions; return positions; },
});

test("si una placa sale en dos proveedores gana el primero", async () => {
  const r = await mergePositions([fake("onetrack", [pos("AB123CD", "onetrack")]), fake("velocity", [pos("AB123CD", "velocity"), pos("ZZ999ZZ", "velocity")])]);
  assert.equal(r.positions.length, 2);
  assert.equal(r.positions.find((p) => p.targa === "AB123CD")?.provider, "onetrack");
});

test("un proveedor caído no rompe a los demás", async () => {
  const r = await mergePositions([fake("velocity", new Error("caído")), fake("onetrack", [pos("AB123CD", "onetrack")])]);
  assert.equal(r.positions.length, 1);
  assert.deepEqual(r.errors.map((e) => e.provider), ["velocity"]);
});

test("una posición vieja se marca sin señal", async () => {
  const old = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
  const r = await mergePositions([fake("velocity", [pos("AB123CD", "velocity", old)])]);
  assert.equal(r.positions[0].stale, true);
});

test("el proveedor preferido de un vehículo gana al primero de la lista", async () => {
  const r = await mergePositions(
    [fake("onetrack", [pos("AB123CD", "onetrack")]), fake("velocity", [pos("AB123CD", "velocity")])],
    new Map([["AB123CD", "velocity"]]),
  );
  assert.equal(r.positions[0].provider, "velocity");
});

test("si el proveedor preferido no tiene el vehículo, se usa el primero", async () => {
  const r = await mergePositions([fake("onetrack", [pos("AB123CD", "onetrack")])], new Map([["AB123CD", "velocity"]]));
  assert.equal(r.positions[0].provider, "onetrack");
});
