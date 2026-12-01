import test from "node:test";
import assert from "node:assert/strict";
import { parseTrabajadores, puestoDesdeCargo, resumen } from "../lib/importar";

// Forma del Excel real de Emerson: «N°», «Trabajador», «Cargo», «Área».
const CAB = ["N°", "Trabajador", "Cargo", "Área"];

test("N°, Trabajador, Cargo, Área: reconoce nombre completo, cargo y área; el número se ignora", () => {
  const r = parseTrabajadores([CAB, ["1", "Gamonal Ayala Yan Carlos", "Chofer", "Reparto"], ["2", "Rossi Mario", "Administrativa", "Oficina"], ["3", "Perez Luis", "Jefe de flota", "Dirección"], ["4", "Lopez Ana", "Auxiliar", ""]], []);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.columnas.map((c) => c.campo), ["ignorar", "completo", "puesto", "area"]);
  assert.deepEqual(resumen(r.filas), { nuevos: 4, existentes: 0, errores: 0 });
  const [a, b, c, d] = r.filas.map((f) => f.datos!);
  assert.equal(a.nombre, "Gamonal Ayala Yan Carlos");
  assert.equal(a.apellidos, null);
  assert.equal(a.puesto, "chofer");
  assert.equal(a.area, "Reparto");
  assert.equal(b.puesto, "oficina"); // «Administrativa» no es administrador
  assert.equal(c.puesto, "administrador");
  assert.equal(d.puesto, "oficina"); // sin equivalente: oficina con aviso
  assert.match(r.filas[3].aviso ?? "", /Auxiliar/);
  assert.equal(d.cargo, "Auxiliar");
});

test("encabezado en otra fila, filas vacías, «Nº» y «#», y sinónimos en italiano", () => {
  const r = parseTrabajadores([["Elenco personale"], [], ["Nº", "Dipendente", "Mansione", "Reparto", "Cellulare", "Codice fiscale", "Data di nascita"], ["1", "Bianchi Luca", "Autista", "Nord", "333 12", "bnclcu90a01h501x", "01/01/1990"], ["", "", "", "", "", "", ""]], []);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.equal(r.filas.length, 1);
  const d = r.filas[0].datos!;
  assert.equal(d.puesto, "chofer");
  assert.equal(d.documento, "BNCLCU90A01H501X");
  assert.equal(d.fechaNacimiento, "1990-01-01");
  assert.equal(d.telefono, "333 12");
  assert.equal(r.filas[0].fila, 4);
});

test("si falta la columna del nombre: dice qué columnas encontró y sugiere cuál usar; permite asignarla a mano", () => {
  const m = [["Col A", "Col B", "Cargo"], ["Gamonal Ayala Yan", "x", "Chofer"], ["Rossi Mario Luis", "y", "Oficina"], ["Perez Ana Maria", "z", "Almacén"]];
  const r = parseTrabajadores(m, []);
  assert.ok(!r.ok);
  if (r.ok) return;
  assert.match(r.error, /Columnas del archivo/);
  assert.match(r.error, /«Col A»/);
  assert.match(r.error, /Parece que «Col A» tiene los nombres/);
  const ok = parseTrabajadores(m, [], { "0": "completo" });
  assert.ok(ok.ok && ok.filas.length === 3);
});

test("duplicados: por correo y por documento (error), mismo nombre con datos distintos (aviso) y ya existentes (por correo, documento o nombre)", () => {
  const T = [["Nombre completo", "Cargo", "Email", "Codice fiscale"],
    ["Mario Rossi", "Chofer", "m@x.it", "RSSMRA85B01Z611X"],
    ["Mario R.", "Chofer", "m@x.it", ""],
    ["Marco Rossi", "Chofer", "", "RSSMRA85B01Z611X"],
    ["Luca Bianchi", "Oficina", "", ""],
    ["Luca Bianchi", "Oficina", "l@x.it", ""]];
  const r = parseTrabajadores(T, [{ id: 9, email: null, nombre: "Luca", apellidos: "Bianchi", documento: null }]);
  assert.ok(r.ok);
  if (!r.ok) return;
  assert.deepEqual(r.filas.map((f) => f.estado), ["nuevo", "error", "error", "existe", "existe"]);
  assert.match(r.filas[1].motivo ?? "", /correo m@x.it ya está en la fila 2/);
  assert.match(r.filas[2].motivo ?? "", /documento .* fila 2/);
  assert.match(r.filas[4].aviso ?? "", /también está en la fila 5/);
  const ex = parseTrabajadores([["Nombre", "Puesto", "CF"], ["Otro Nombre", "Chofer", "RSSMRA85B01Z611X"]], [{ id: 3, email: null, nombre: "Mario", apellidos: "Rossi", documento: "RSSMRA85B01Z611X" }]);
  assert.ok(ex.ok && ex.filas[0].existenteId === 3);
});

test("cargo libre -> puesto", () => {
  assert.equal(puestoDesdeCargo("Autista"), "chofer");
  assert.equal(puestoDesdeCargo("Operario de almacén"), "almacen");
  assert.equal(puestoDesdeCargo("Administrativa"), "oficina");
  assert.equal(puestoDesdeCargo("Gerente"), "administrador");
  assert.equal(puestoDesdeCargo("Auxiliar"), null);
  assert.equal(puestoDesdeCargo(""), null);
});
