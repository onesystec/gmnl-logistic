import test from "node:test";
import assert from "node:assert/strict";
import { contraste, hexA, mezclar } from "../lib/contraste";
import { itemsMenu } from "../lib/menu";
import { hayNuevaVersion } from "../lib/version";

const BLANCO = hexA("#ffffff"), NEGRO = hexA("#000000");
const TEMAS: Record<string, string> = { primavera: "#b0366f", verano: "#b4690e", otono: "#a8541c", invierno: "#2563a8", navidad: "#a4192b", oceano: "#0e6377" }; // los mismos --t de globals.css

test("temas: contraste accesible (≥ 4,5) en claro y en oscuro para botones, enlaces y texto", () => {
  for (const [nombre, hex] of Object.entries(TEMAS)) {
    const t = hexA(hex);
    const primario = mezclar(t, 88, NEGRO);
    assert.ok(contraste(BLANCO, primario) >= 4.5, `${nombre}: texto blanco sobre el botón`);
    // claro
    const panelC = mezclar(t, 3, BLANCO);
    assert.ok(contraste(mezclar(t, 82, NEGRO), panelC) >= 4.5, `${nombre}: enlace sobre panel claro`);
    assert.ok(contraste(hexA("#4a5c70"), panelC) >= 4.5, `${nombre}: texto atenuado, claro`);
    assert.ok(contraste(hexA("#0f1f33"), mezclar(t, 6, hexA("#f5f7fa"))) >= 7, `${nombre}: texto sobre fondo claro`);
    // oscuro
    const panelO = mezclar(t, 16, hexA("#111a23"));
    assert.ok(contraste(mezclar(t, 42, BLANCO), panelO) >= 4.5, `${nombre}: enlace sobre panel oscuro`);
    assert.ok(contraste(mezclar(t, 55, BLANCO), panelO) >= 4.5, `${nombre}: acento sobre panel oscuro`);
    assert.ok(contraste(hexA("#a3b4c7"), panelO) >= 4.5, `${nombre}: texto atenuado, oscuro`);
    assert.ok(contraste(hexA("#e8eff7"), mezclar(t, 12, hexA("#0b1117"))) >= 7, `${nombre}: texto sobre fondo oscuro`);
  }
});

test("menú: Trabajadores justo debajo de Flota (admin) y sin Salir entre los elementos", () => {
  const admin = itemsMenu("admin").map((i) => i.label);
  assert.equal(admin[admin.indexOf("Flota") + 1], "Trabajadores");
  assert.ok(!itemsMenu("oficina").some((i) => i.label === "Trabajadores"));
  assert.ok(!itemsMenu("lectura").some((i) => i.label === "Integraciones"));
  assert.ok(!admin.includes("Salir"));
});

test("menú: Gamonal Finanzas, One Driver Salute y One Driver Express seguidos y solo para administradores", () => {
  const admin = itemsMenu("admin").map((i) => i.label);
  const i = admin.indexOf("Gamonal Finanzas");
  assert.deepEqual(admin.slice(i, i + 3), ["Gamonal Finanzas", "One Driver Salute", "One Driver Express"]);
  assert.ok(!itemsMenu("oficina").some((x) => x.href === "/modulos/express"));
  assert.ok(!itemsMenu("oficina").some((i) => i.href === "/modulos/farmacia"));
});

test("menú: Finanzas solo aparece a los administradores", () => {
  assert.ok(itemsMenu("admin").some((i) => i.label === "Gamonal Finanzas"));
  assert.ok(!itemsMenu("oficina").some((i) => i.href === "/modulos/facturacion"));
  assert.ok(!itemsMenu("lectura").some((i) => i.href === "/modulos/facturacion"));
});

test("actualizaciones: solo hay nueva si la versión desplegada es distinta y no es local", () => {
  assert.equal(hayNuevaVersion("abc123", "abc123"), false);
  assert.equal(hayNuevaVersion("abc123", "def456"), true);
  assert.equal(hayNuevaVersion("local", "def456"), false);
  assert.equal(hayNuevaVersion("abc123", undefined), false);
});

import { pestanasIntegraciones } from "../lib/menu";

test("menú: sin Mi cuenta, Envíos ni Almacén; OneTrack tras One Driver Express", () => {
  const admin = itemsMenu("admin").map((i) => i.label);
  for (const fuera of ["Mi cuenta", "Envíos", "Almacén", "Verificación", "Propagación", "Actividad"]) assert.ok(!admin.includes(fuera), fuera);
  assert.equal(admin[admin.indexOf("One Driver Express") + 1], "OneTrack");
});

test("Integraciones junta Verificación, Propagación y Actividad según el rol", () => {
  assert.deepEqual(pestanasIntegraciones("admin").map((p) => p.label), ["Verificación", "Propagación", "Actividad"]);
  assert.deepEqual(pestanasIntegraciones("oficina").map((p) => p.label), ["Actividad"]);
  assert.deepEqual(pestanasIntegraciones("lectura"), []);
  const it = itemsMenu("admin").find((i) => i.label === "Integraciones")!;
  assert.equal(it.href, "/verificacion");
  assert.deepEqual(it.match, ["/verificacion", "/propagacion", "/actividad"]);
  assert.equal(itemsMenu("oficina").find((i) => i.label === "Integraciones")!.href, "/actividad");
});
