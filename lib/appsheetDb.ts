import { ensureSchema, sql } from "./db";
import { isPersonaDocTipo } from "./personaDocs";
import { isDocTipo } from "./vehicles";
import { saveWorkerDoc } from "./workerDocsDb";
import { saveDoc } from "./vehiclesDb";

// Importación desde AppSheet: SOLO completa fichas que ya existen. Nunca crea personas ni vehículos, nunca pisa un dato
// que ya está en GMNL (teléfono, correo, foto, documento con archivo…). Lo que ya está se deja como está.

type DocEstado = { archivo: boolean; vence: string | null };
export type EstadoPersona = {
  id: number; nombre: string; tieneFoto: boolean; telefono: string | null; email: string | null; direccion: string | null;
  nacionalidad: string | null; fechaNacimiento: string | null; area: string | null; docs: Record<string, DocEstado>;
};
export type EstadoVehiculo = { id: number; targa: string; tieneFoto: boolean; anio: number | null; docs: Record<string, DocEstado> };

export async function estadoImportacion(): Promise<{ personas: EstadoPersona[]; vehiculos: EstadoVehiculo[] }> {
  await ensureSchema();
  const db = sql();
  const [ws, wd, vs, vd] = await Promise.all([
    db`SELECT id, nombre, apellidos, (foto IS NOT NULL) AS foto, telefono, email, direccion, nacionalidad, fecha_nacimiento::text AS nac, area FROM workers ORDER BY nombre`,
    db`SELECT worker_id AS id, tipo, (archivo IS NOT NULL) AS archivo, vence::text AS vence FROM worker_docs`,
    db`SELECT id, targa, (foto IS NOT NULL) AS foto, anio FROM vehicles ORDER BY targa`,
    db`SELECT vehicle_id AS id, tipo, (archivo IS NOT NULL) AS archivo, vence::text AS vence FROM vehicle_docs`,
  ]) as [
    { id: number; nombre: string; apellidos: string | null; foto: boolean; telefono: string | null; email: string | null; direccion: string | null; nacionalidad: string | null; nac: string | null; area: string | null }[],
    { id: number; tipo: string; archivo: boolean; vence: string | null }[],
    { id: number; targa: string; foto: boolean; anio: number | null }[],
    { id: number; tipo: string; archivo: boolean; vence: string | null }[],
  ];
  const docsDe = (rows: { id: number; tipo: string; archivo: boolean; vence: string | null }[]) => {
    const m = new Map<number, Record<string, DocEstado>>();
    for (const r of rows) m.set(r.id, { ...(m.get(r.id) ?? {}), [r.tipo]: { archivo: r.archivo, vence: r.vence } });
    return m;
  };
  const pd = docsDe(wd), vdd = docsDe(vd);
  return {
    personas: ws.map((w) => ({ id: w.id, nombre: [w.nombre, w.apellidos].filter(Boolean).join(" "), tieneFoto: w.foto, telefono: w.telefono, email: w.email, direccion: w.direccion, nacionalidad: w.nacionalidad, fechaNacimiento: w.nac, area: w.area, docs: pd.get(w.id) ?? {} })),
    vehiculos: vs.map((v) => ({ id: v.id, targa: v.targa, tieneFoto: v.foto, anio: v.anio, docs: vdd.get(v.id) ?? {} })),
  };
}

export type DocEntrada = { tipo: string; vence: string | null; archivo: string | null; miniatura: string | null; nombre: string | null };
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const fechaOk = (s: unknown) => (typeof s === "string" && ISO.test(s) ? s : null);
const txt = (s: unknown, max: number) => (typeof s === "string" && s.trim() ? s.trim().slice(0, max) : null);

// Devuelve lo que se completó (para el resumen y la actividad).
export async function completarPersona(id: number, campos: Record<string, unknown>, foto: string | null, docs: DocEntrada[], actor: string): Promise<string[]> {
  await ensureSchema();
  const db = sql();
  const hecho: string[] = [];
  const antes = ((await db`SELECT telefono, email, direccion, nacionalidad, fecha_nacimiento::text AS nac, area, (foto IS NOT NULL) AS foto FROM workers WHERE id = ${id}`) as { telefono: string | null; email: string | null; direccion: string | null; nacionalidad: string | null; nac: string | null; area: string | null; foto: boolean }[])[0];
  if (!antes) return hecho;
  const tel = txt(campos.telefono, 40), dir = txt(campos.direccion, 200), nacio = txt(campos.nacionalidad, 60), area = txt(campos.area, 60), nac = fechaOk(campos.fechaNacimiento);
  if (tel && !antes.telefono) { await db`UPDATE workers SET telefono = ${tel} WHERE id = ${id} AND (telefono IS NULL OR telefono = '')`; hecho.push("teléfono"); }
  if (dir && !antes.direccion) { await db`UPDATE workers SET direccion = ${dir} WHERE id = ${id} AND (direccion IS NULL OR direccion = '')`; hecho.push("dirección"); }
  if (nacio && !antes.nacionalidad) { await db`UPDATE workers SET nacionalidad = ${nacio} WHERE id = ${id} AND (nacionalidad IS NULL OR nacionalidad = '')`; hecho.push("nacionalidad"); }
  if (area && !antes.area) { await db`UPDATE workers SET area = ${area} WHERE id = ${id} AND (area IS NULL OR area = '')`; hecho.push("área"); }
  if (nac && !antes.nac) { await db`UPDATE workers SET fecha_nacimiento = ${nac}::date WHERE id = ${id} AND fecha_nacimiento IS NULL`; hecho.push("fecha de nacimiento"); }
  const email = txt(campos.email, 120)?.toLowerCase() ?? null;
  if (email && !antes.email && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const usado = (await db`SELECT 1 FROM workers WHERE lower(email) = ${email} AND id <> ${id} LIMIT 1`) as unknown[];
    if (!usado.length) { await db`UPDATE workers SET email = ${email} WHERE id = ${id} AND email IS NULL`; hecho.push("correo"); }
  }
  if (foto && !antes.foto) { await db`UPDATE workers SET foto = ${foto} WHERE id = ${id} AND foto IS NULL`; hecho.push("foto"); }
  const actuales = new Map(((await db`SELECT tipo, (archivo IS NOT NULL) AS archivo, vence::text AS vence, numero, inicio::text AS inicio FROM worker_docs WHERE worker_id = ${id}`) as { tipo: string; archivo: boolean; vence: string | null; numero: string | null; inicio: string | null }[]).map((r) => [r.tipo, r]));
  for (const d of docs) {
    if (!isPersonaDocTipo(d.tipo)) continue;
    const vence = fechaOk(d.vence);
    const a = actuales.get(d.tipo);
    if (!a) {
      if (!d.archivo && !vence) continue;
      await saveWorkerDoc(id, d.tipo, vence, null, { archivo: d.archivo, miniatura: d.miniatura, nombreOriginal: d.nombre, actor });
      hecho.push(`${d.tipo}${d.archivo ? "" : " (solo fecha)"}`);
    } else {
      if (d.archivo && !a.archivo) { await db`UPDATE worker_docs SET archivo = ${d.archivo}, miniatura = ${d.miniatura}, nombre_original = ${d.nombre} WHERE worker_id = ${id} AND tipo = ${d.tipo} AND archivo IS NULL`; hecho.push(`${d.tipo} (archivo)`); }
      if (vence && !a.vence) { await db`UPDATE worker_docs SET vence = ${vence}::date WHERE worker_id = ${id} AND tipo = ${d.tipo} AND vence IS NULL`; hecho.push(`${d.tipo} (vencimiento)`); }
    }
  }
  return hecho;
}

export async function completarVehiculo(id: number, anio: number | null, foto: string | null, docs: DocEntrada[], actor: string): Promise<string[]> {
  await ensureSchema();
  const db = sql();
  const hecho: string[] = [];
  const antes = ((await db`SELECT anio, (foto IS NOT NULL) AS foto FROM vehicles WHERE id = ${id}`) as { anio: number | null; foto: boolean }[])[0];
  if (!antes) return hecho;
  if (anio && !antes.anio && anio > 1950 && anio < 2100) { await db`UPDATE vehicles SET anio = ${anio} WHERE id = ${id} AND anio IS NULL`; hecho.push("año"); }
  if (foto && !antes.foto) { await db`UPDATE vehicles SET foto = ${foto} WHERE id = ${id} AND foto IS NULL`; hecho.push("foto"); }
  const actuales = new Map(((await db`SELECT tipo, (archivo IS NOT NULL) AS archivo, vence::text AS vence FROM vehicle_docs WHERE vehicle_id = ${id}`) as { tipo: string; archivo: boolean; vence: string | null }[]).map((r) => [r.tipo, r]));
  for (const d of docs) {
    if (!isDocTipo(d.tipo)) continue;
    const vence = fechaOk(d.vence);
    const a = actuales.get(d.tipo);
    if (!a) {
      if (!d.archivo && !vence) continue;
      await saveDoc(id, d.tipo, vence, null, { archivo: d.archivo, miniatura: d.miniatura, nombreOriginal: d.nombre, actor });
      hecho.push(`${d.tipo}${d.archivo ? "" : " (solo fecha)"}`);
    } else {
      if (d.archivo && !a.archivo) { await db`UPDATE vehicle_docs SET archivo = ${d.archivo}, miniatura = ${d.miniatura}, nombre_original = ${d.nombre} WHERE vehicle_id = ${id} AND tipo = ${d.tipo} AND archivo IS NULL`; hecho.push(`${d.tipo} (archivo)`); }
      if (vence && !a.vence) { await db`UPDATE vehicle_docs SET vence = ${vence}::date WHERE vehicle_id = ${id} AND tipo = ${d.tipo} AND vence IS NULL`; hecho.push(`${d.tipo} (vencimiento)`); }
    }
  }
  return hecho;
}
