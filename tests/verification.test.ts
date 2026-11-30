import test from "node:test";
import assert from "node:assert/strict";
import { canon, contarPendientes, kmEntre, nombreCanon, telCanon, verificar, type Entrada } from "../lib/verification";

const AHORA = new Date("2026-06-10T12:00:00Z");
const pos = (targa: string, provider: string, lat = 45.5, lng = 9.3, updatedAt: string | null = "2026-06-10T11:59:00Z") => ({
  targa, lat, lng, speed: 0, speedUnit: "km/h", ignition: true, direction: 0, updatedAt, provider,
});
const base = (): Entrada => ({ ahora: AHORA, gps: [], flota: [], trasporti: null, trabajadores: [] });
const tipos = (e: Entrada) => verificar(e).map((h) => h.tipo);

test("la matrícula canónica ignora espacios, guiones y mayúsculas", () => {
  assert.equal(canon("ab-123 cd"), "AB123CD");
  assert.equal(canon(null), "");
});

test("la distancia entre dos puntos", () => {
  assert.ok(Math.abs(kmEntre({ lat: 45.5, lng: 9.3 }, { lat: 45.5, lng: 9.3 })) < 0.001);
  const km = kmEntre({ lat: 45.46, lng: 9.19 }, { lat: 45.07, lng: 7.69 }); // Milán - Turín ≈ 126 km
  assert.ok(km > 120 && km < 135);
});

test("sin datos no hay incoherencias", () => {
  assert.deepEqual(verificar(base()), []);
});

test("la misma matrícula escrita distinto en dos fuentes se marca", () => {
  const e = base();
  e.gps = [{ proveedor: "velocity", ok: true, posiciones: [pos("AB123CD", "velocity")] }];
  e.flota = [{ targa: "AB-123-CD", activo: true, apps: [], gpsProvider: null }];
  assert.ok(tipos(e).includes("placa_formato"));
});

test("una matrícula del GPS que no está en Flota se marca como baja", () => {
  const e = base();
  e.gps = [{ proveedor: "velocity", ok: true, posiciones: [pos("AB123CD", "velocity")] }];
  const h = verificar(e).find((x) => x.tipo === "placa_en_una_fuente");
  assert.ok(h);
  assert.equal(h?.severidad, "baja");
});

test("dos GPS que la sitúan a muchos km es alta; con horas distintas, media", () => {
  const e = base();
  e.gps = [
    { proveedor: "velocity", ok: true, posiciones: [pos("AB123CD", "velocity", 45.5, 9.3, "2026-06-10T11:59:00Z")] },
    { proveedor: "onetrack", ok: true, posiciones: [pos("AB123CD", "onetrack", 45.07, 7.69, "2026-06-10T11:00:00Z")] },
  ];
  e.flota = [{ targa: "AB123CD", activo: true, apps: [], gpsProvider: null }];
  const hs = verificar(e);
  assert.equal(hs.find((h) => h.tipo === "gps_distancia")?.severidad, "alta");
  assert.equal(hs.find((h) => h.tipo === "gps_hora")?.severidad, "media");
  assert.equal(hs[0].severidad, "alta"); // la más grave primero
});

test("dos GPS que coinciden no dan incoherencia", () => {
  const e = base();
  e.gps = [
    { proveedor: "velocity", ok: true, posiciones: [pos("AB123CD", "velocity")] },
    { proveedor: "onetrack", ok: true, posiciones: [pos("AB123CD", "onetrack", 45.5005, 9.3005)] },
  ];
  e.flota = [{ targa: "AB123CD", activo: true, apps: [], gpsProvider: null }];
  const t = tipos(e);
  assert.ok(!t.includes("gps_distancia") && !t.includes("gps_hora"));
});

test("posiciones imposibles, antiguas, sin hora o en el futuro", () => {
  const e = base();
  e.gps = [{
    proveedor: "velocity", ok: true,
    posiciones: [
      pos("AA111AA", "velocity", 0, 0), pos("BB222BB", "velocity", 95, 9), pos("CC333CC", "velocity", 45.5, 9.3, "2026-06-01T00:00:00Z"),
      pos("DD444DD", "velocity", 45.5, 9.3, null), pos("EE555EE", "velocity", 45.5, 9.3, "2026-06-10T13:00:00Z"),
    ],
  }];
  const t = tipos(e);
  assert.equal(t.filter((x) => x === "gps_fuera_rango").length, 2);
  assert.ok(t.includes("gps_antigua") && t.includes("gps_sin_hora") && t.includes("gps_futuro"));
});

test("un vehículo activado en una app sin GPS se marca; sin apps, no", () => {
  const e = base();
  e.flota = [
    { targa: "AB123CD", activo: true, apps: ["farmacia"], gpsProvider: null },
    { targa: "EF456GH", activo: true, apps: [], gpsProvider: null },
    { targa: "IJ789KL", activo: false, apps: ["farmacia"], gpsProvider: null },
  ];
  const hs = verificar(e).filter((h) => h.tipo === "asignado_sin_gps");
  assert.equal(hs.length, 1);
  assert.match(hs[0].id, /AB123CD/);
});

test("el proveedor elegido que no da la posición se marca", () => {
  const e = base();
  e.gps = [{ proveedor: "velocity", ok: true, posiciones: [pos("AB123CD", "velocity")] }];
  e.flota = [{ targa: "AB123CD", activo: true, apps: [], gpsProvider: "onetrack" }];
  assert.ok(tipos(e).includes("proveedor_sin_posicion"));
});

test("un servicio de Trasporti con vehículo desconocido se marca", () => {
  const e = base();
  e.flota = [{ targa: "AB123CD", activo: true, apps: [], gpsProvider: null }];
  e.trasporti = {
    choferes: [],
    servicios: [
      { servicioId: 1, choferId: 1, placa: "AB123CD", placaFinal: null, desde: "2026-06-10T08:00:00Z", hasta: null, declarada: false, estado: "EN_CURSO" },
      { servicioId: 2, choferId: 1, placa: "ZZ999ZZ", placaFinal: null, desde: "2026-06-10T09:00:00Z", hasta: null, declarada: false, estado: "EN_CURSO" },
    ],
  };
  const hs = verificar(e).filter((h) => h.tipo === "servicio_vehiculo_desconocido");
  assert.equal(hs.length, 1);
  assert.match(hs[0].titulo, /ZZ999ZZ/);
});

test("trabajadores duplicados y datos distintos entre Trabajadores y Trasporti", () => {
  const e = base();
  e.trasporti = {
    choferes: [{ id: 7, nombre: "Ana Pérez", telefono: "+39 333 111 2222", activo: true, vehiculoHabitual: "AB123CD" }],
    servicios: [],
  };
  e.trabajadores = [
    { id: 1, nombre: "Ana", apellidos: "Pérez", telefono: "333 999 8888", email: "a@x.it", trasportiId: "7", activo: true, vehiculoHabitual: "EF456GH" },
    { id: 2, nombre: "ana", apellidos: "perez", telefono: null, email: null, trasportiId: null, activo: true, vehiculoHabitual: null },
    { id: 3, nombre: "Luis", apellidos: null, telefono: null, email: null, trasportiId: "99", activo: true, vehiculoHabitual: null },
  ];
  const t = tipos(e);
  assert.ok(t.includes("trabajador_duplicado"));
  assert.ok(t.includes("telefono_distinto"));
  assert.ok(t.includes("vehiculo_habitual_distinto"));
  assert.ok(t.includes("trabajador_sin_chofer"));
  assert.ok(!t.includes("nombre_distinto")); // "Ana Pérez" = "Ana" + "Pérez"
});

test("un teléfono con prefijo y espacios coincide con el mismo sin ellos", () => {
  assert.equal(telCanon("+39 333 123 4567"), telCanon("3331234567"));
  assert.equal(nombreCanon("  José  Pérez "), "jose perez");
});

test("sin Trasporti conectado no se cruza con él", () => {
  const e = base();
  e.flota = [{ targa: "AB123CD", activo: true, apps: [], gpsProvider: null }];
  e.trabajadores = [{ id: 1, nombre: "Ana", apellidos: null, telefono: "1", email: null, trasportiId: "7", activo: true, vehiculoHabitual: null }];
  assert.deepEqual(verificar(e).filter((h) => ["servicio_vehiculo_desconocido", "telefono_distinto", "trabajador_sin_chofer"].includes(h.tipo)), []);
});

test("los revisados no cuentan como pendientes", () => {
  const e = base();
  e.gps = [{ proveedor: "velocity", ok: true, posiciones: [pos("AB123CD", "velocity", 0, 0)] }];
  const hs = verificar(e);
  assert.ok(hs.length >= 1);
  assert.equal(contarPendientes(hs, new Set(hs.map((h) => h.id))), 0);
  assert.equal(contarPendientes(hs, new Set()), hs.length);
});
