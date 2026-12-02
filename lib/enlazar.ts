import { norm, type Matriz } from "./importar";
import { mismoNombre } from "./docCompararPersona";
import { canon } from "./verification";

// Enlazar las personas y vehículos que YA existen en una app con su ficha del hub, sin duplicar. Parte pura: se prueba sola.
export type ExternoPersona = { id: string; nombre: string; email?: string | null; documento?: string | null; telefono?: string | null };
export type ExternoVehiculo = { id: string; placa: string; nombre?: string | null };
export type LocalPersona = { id: number; nombre: string; email: string | null; documento: string | null };
export type LocalVehiculo = { id: number; targa: string };
export type Candidato = { id: number; nombre: string; motivo: string };

export type Emparejado<T> = { externo: T; localId: number; motivo: string };
export type PorRevisar<T> = { externo: T; candidatos: Candidato[]; motivo: string };
export type Resultado<T> = { enlazados: Emparejado<T>[]; revisar: PorRevisar<T>[]; yaVinculados: number };

const mail = (s: string | null | undefined) => String(s ?? "").trim().toLowerCase();
export const docCanon = (s: string | null | undefined) => canon(s);

// Personas: se enlazan solas por correo o por codice fiscale (normalizados) cuando hay UNA sola ficha. Todo lo demás va a «Por revisar».
// `vinculos`: id externo -> ficha ya enlazada. `ocupadas`: fichas que ya tienen otro id externo en esta app.
export function emparejarPersonas(externos: ExternoPersona[], locales: LocalPersona[], vinculos: Map<string, number>, ocupadas: Set<number>): Resultado<ExternoPersona> {
  const r: Resultado<ExternoPersona> = { enlazados: [], revisar: [], yaVinculados: 0 };
  const usadas = new Set(ocupadas);
  const porNombre = (e: ExternoPersona): Candidato[] =>
    locales.filter((l) => mismoNombre(e.nombre, l.nombre)).slice(0, 5).map((l) => ({ id: l.id, nombre: l.nombre, motivo: "nombre parecido" }));
  for (const e of externos) {
    if (vinculos.has(e.id)) { r.yaVinculados++; continue; }
    const em = mail(e.email), dc = docCanon(e.documento);
    const porMail = em ? locales.filter((l) => mail(l.email) === em) : [];
    const porDoc = dc ? locales.filter((l) => docCanon(l.documento) === dc) : [];
    const ids = new Set([...porMail, ...porDoc].map((l) => l.id));
    if (ids.size === 1) {
      const l = [...porMail, ...porDoc][0];
      const motivo = porMail.length && porDoc.length ? "mismo correo y codice fiscale" : porMail.length ? "mismo correo" : "mismo codice fiscale";
      if (usadas.has(l.id)) { r.revisar.push({ externo: e, motivo: "La ficha encontrada ya está enlazada con otro id de esta app", candidatos: [{ id: l.id, nombre: l.nombre, motivo }] }); continue; }
      usadas.add(l.id);
      r.enlazados.push({ externo: e, localId: l.id, motivo });
    } else if (ids.size > 1) {
      r.revisar.push({ externo: e, motivo: "El correo y el codice fiscale apuntan a fichas distintas", candidatos: [...porMail, ...porDoc].filter((l, i, a) => a.findIndex((x) => x.id === l.id) === i).map((l) => ({ id: l.id, nombre: l.nombre, motivo: porMail.includes(l) ? "mismo correo" : "mismo codice fiscale" })) });
    } else {
      r.revisar.push({ externo: e, motivo: em || dc ? "No hay ninguna ficha con ese correo o codice fiscale" : "Sin correo ni codice fiscale: no se puede enlazar sola", candidatos: porNombre(e) });
    }
  }
  return r;
}

// Vehículos: por placa normalizada. Sin ficha con esa placa -> «Por revisar» (crear o omitir).
export function emparejarVehiculos(externos: ExternoVehiculo[], locales: LocalVehiculo[], vinculos: Map<string, number>, ocupadas: Set<number>): Resultado<ExternoVehiculo> {
  const r: Resultado<ExternoVehiculo> = { enlazados: [], revisar: [], yaVinculados: 0 };
  const usadas = new Set(ocupadas);
  const mapa = new Map(locales.map((l) => [canon(l.targa), l]));
  for (const e of externos) {
    if (vinculos.has(e.id)) { r.yaVinculados++; continue; }
    const l = mapa.get(canon(e.placa));
    if (!canon(e.placa)) r.revisar.push({ externo: e, motivo: "Sin placa", candidatos: [] });
    else if (!l) r.revisar.push({ externo: e, motivo: "No hay ninguna ficha con esa placa", candidatos: [] });
    else if (usadas.has(l.id)) r.revisar.push({ externo: e, motivo: "La ficha ya está enlazada con otro id de esta app", candidatos: [{ id: l.id, nombre: l.targa, motivo: "misma placa" }] });
    else { usadas.add(l.id); r.enlazados.push({ externo: e, localId: l.id, motivo: "misma placa" }); }
  }
  return r;
}

// Lee un archivo (Excel/CSV) con la lista de una app. Columnas reconocidas en español, italiano e inglés; sin columna de id se usa el correo,
// el codice fiscale, la placa o el nombre como id.
const SPEC_P: Record<string, string[]> = {
  id: ["id", "id externo", "codigo", "codice", "cod", "id usuario", "id chofer", "id autista"],
  nombre: ["nombre", "nome", "trabajador", "nombre completo", "chofer", "autista", "dipendente", "nominativo", "conductor", "name"],
  email: ["email", "correo", "correo electronico", "e mail", "mail"],
  documento: ["codice fiscale", "cf", "codigo fiscal", "documento", "dni"],
  telefono: ["telefono", "tel", "movil", "cellulare", "celular", "phone"],
};
const SPEC_V: Record<string, string[]> = {
  id: ["id", "id externo", "codigo", "codice", "cod"],
  placa: ["placa", "targa", "matricula", "patente", "plate"],
  nombre: ["nombre", "modelo", "mezzo", "descripcion", "name"],
};

function leer(matriz: Matriz, spec: Record<string, string[]>): { cols: Record<string, number>; filas: string[][] } {
  let mejor = { i: 0, cols: {} as Record<string, number> };
  for (let i = 0; i < Math.min(matriz.length, 15); i++) {
    const cols: Record<string, number> = {};
    (matriz[i] ?? []).forEach((t, j) => { const n = norm(t); for (const [k, v] of Object.entries(spec)) if (!(k in cols) && v.includes(n)) cols[k] = j; });
    if (Object.keys(cols).length > Object.keys(mejor.cols).length) mejor = { i, cols };
  }
  return { cols: mejor.cols, filas: matriz.slice(mejor.i + 1).filter((f) => f.some((c) => String(c ?? "").trim() !== "")) };
}
const cel = (f: string[], i: number | undefined) => (i === undefined ? "" : String(f[i] ?? "").trim());

export function parseExternosPersonas(matriz: Matriz): { ok: true; items: ExternoPersona[] } | { ok: false; error: string } {
  const { cols, filas } = leer(matriz, SPEC_P);
  if (cols.nombre === undefined) return { ok: false, error: "No encuentro la columna del nombre (Nombre, Trabajador, Nome, Autista…)." };
  const items = filas.map((f) => {
    const email = cel(f, cols.email).toLowerCase() || null, documento = cel(f, cols.documento) || null, nombre = cel(f, cols.nombre);
    return { id: cel(f, cols.id) || email || docCanon(documento) || norm(nombre), nombre, email, documento, telefono: cel(f, cols.telefono) || null };
  }).filter((x) => x.nombre && x.id);
  return { ok: true, items };
}
export function parseExternosVehiculos(matriz: Matriz): { ok: true; items: ExternoVehiculo[] } | { ok: false; error: string } {
  const { cols, filas } = leer(matriz, SPEC_V);
  if (cols.placa === undefined) return { ok: false, error: "No encuentro la columna de la placa (Placa, Targa, Matrícula…)." };
  const items = filas.map((f) => ({ id: cel(f, cols.id) || canon(cel(f, cols.placa)), placa: cel(f, cols.placa), nombre: cel(f, cols.nombre) || null })).filter((x) => x.placa);
  return { ok: true, items };
}
