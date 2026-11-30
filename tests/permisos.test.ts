import test from "node:test";
import assert from "node:assert/strict";
import { appsDeForm, appsResumen, PLANTILLAS_INICIALES, sanitizarApps, todasLasApps } from "../lib/permisos";

test("hay cinco plantillas con rol válido", () => {
  assert.deepEqual(PLANTILLAS_INICIALES.map((p) => p.id), ["administrador", "oficina", "chofer", "almacen", "solo_lectura"]);
  for (const p of PLANTILLAS_INICIALES) assert.ok(["admin", "oficina", "lectura"].includes(p.rol));
});

test("el administrador es admin en todas las apps y el chofer solo ve algunas", () => {
  const adm = PLANTILLAS_INICIALES.find((p) => p.id === "administrador")!;
  assert.equal(Object.keys(adm.apps).length, 5);
  assert.ok(Object.values(adm.apps).every((n) => n === "admin"));
  const chofer = PLANTILLAS_INICIALES.find((p) => p.id === "chofer")!;
  assert.deepEqual(chofer.apps, { farmacia: "ver", trasporti: "ver" });
});

test("los niveles salen del formulario y se ignora lo raro", () => {
  const f: Record<string, string> = { nivel_farmacia: "editar", nivel_trasporti: "", nivel_onetrack: "jefe", nivel_finanzas: "ver" };
  assert.deepEqual(appsDeForm((n) => f[n] ?? null), { farmacia: "editar", finanzas: "ver" });
});

test("todas las apps con un nivel, o ninguna", () => {
  assert.equal(Object.keys(todasLasApps("ver")).length, 5);
  assert.deepEqual(todasLasApps(null), {});
});

test("el resumen solo incluye las apps con acceso", () => {
  assert.deepEqual(appsResumen({ farmacia: "ver", onetrack: "admin" }), { farmacia: "ver", onetrack: "admin" });
});

test("sanitizar descarta apps y niveles desconocidos", () => {
  assert.deepEqual(sanitizarApps({ farmacia: "ver", otra: "ver", trasporti: "dios" }), { farmacia: "ver" });
  assert.deepEqual(sanitizarApps(null), {});
});
