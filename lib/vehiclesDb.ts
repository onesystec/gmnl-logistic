import { ensureSchema, sql } from "./db";
import type { DocFirmaRow, FotoFirmaRow, KmBaseRow } from "./docsApps";
import { combustibleCanon, isDocTipo, normalizeTargaInput, type DocTipo, type VehicleDoc } from "./vehicles";

export type VehicleData = {
  marca: string | null;
  modelo: string | null;
  activo: boolean;
  tipo: string | null;
  anio: number | null;
  combustible: string | null;
  categoriaConsumo: string | null;
  vin: string | null;
  choferHabitual: string | null;
  kmRegistrados: number | null;
  proximoServiceKm: number | null;
  notas: string | null;
};
export type Vehicle = VehicleData & {
  id: number; targa: string; docs: VehicleDoc[]; gpsProvider: string | null;
  codigo: string | null; empresa: string | null; estado: string | null; estadoNota: string | null; placaPendiente: boolean;
  fechaCompra: string | null; tieneFoto: boolean; titular: string | null; companiaSeguro: string | null; estadoCobertura: string | null;
};

type Row = {
  id: number; targa: string; marca: string | null; modelo: string | null; activo: boolean; tipo: string | null;
  anio: number | null; combustible: string | null; categoria_consumo: string | null; vin: string | null; chofer_habitual: string | null;
  km_registrados: number | null; proximo_service_km: number | null; notas: string | null; gps_provider: string | null;
  codigo: string | null; empresa: string | null; estado: string | null; estado_nota: string | null; placa_pendiente: boolean;
  fecha_compra: string | null; tiene_foto: boolean; titular: string | null; compania_seguro: string | null; estado_cobertura: string | null;
};
type DocRow = { vehicle_id: number; tipo: string; vence: string | null; numero: string | null; inicio: string | null; nombre_original: string | null; tiene_archivo: boolean; es_pdf: boolean; tiene_miniatura: boolean };

const toVehicle = (r: Row, docs: VehicleDoc[]): Vehicle => ({
  id: r.id, targa: r.targa, marca: r.marca, modelo: r.modelo, activo: r.activo, tipo: r.tipo, anio: r.anio,
  combustible: r.combustible, categoriaConsumo: r.categoria_consumo ?? null, vin: r.vin, choferHabitual: r.chofer_habitual, kmRegistrados: r.km_registrados,
  proximoServiceKm: r.proximo_service_km, notas: r.notas, docs, gpsProvider: r.gps_provider,
  codigo: r.codigo ?? null, empresa: r.empresa ?? null, estado: r.estado ?? null, estadoNota: r.estado_nota ?? null, placaPendiente: r.placa_pendiente ?? false,
  fechaCompra: r.fecha_compra ?? null, tieneFoto: r.tiene_foto ?? false, titular: r.titular ?? null, companiaSeguro: r.compania_seguro ?? null, estadoCobertura: r.estado_cobertura ?? null,
});

const toDocs = (rows: DocRow[]): VehicleDoc[] =>
  rows.filter((d) => isDocTipo(d.tipo)).map((d) => ({ tipo: d.tipo as DocTipo, vence: d.vence, numero: d.numero, inicio: d.inicio, nombreOriginal: d.nombre_original, tieneArchivo: d.tiene_archivo, esPdf: d.es_pdf, tieneMiniatura: d.tiene_miniatura }));

export async function listVehicles(): Promise<Vehicle[]> {
  await ensureSchema();
  const db = sql();
  const [rows, docs] = (await Promise.all([
    db`SELECT id, targa, marca, modelo, activo, tipo, anio, combustible, categoria_consumo, vin, chofer_habitual, km_registrados, proximo_service_km, notas, gps_provider, codigo, empresa, estado, estado_nota, placa_pendiente, fecha_compra::text AS fecha_compra, (foto IS NOT NULL) AS tiene_foto, titular, compania_seguro, estado_cobertura FROM vehicles ORDER BY activo DESC, targa`,
    db`SELECT vehicle_id, tipo, vence::text AS vence, numero, inicio::text AS inicio, nombre_original, (archivo IS NOT NULL) AS tiene_archivo, coalesce(archivo LIKE 'data:application/pdf%', false) AS es_pdf, (miniatura IS NOT NULL) AS tiene_miniatura FROM vehicle_docs`,
  ])) as [Row[], DocRow[]];
  return rows.map((r) => toVehicle(r, toDocs(docs.filter((d) => d.vehicle_id === r.id))));
}

export async function getVehicle(id: number): Promise<Vehicle | null> {
  await ensureSchema();
  const db = sql();
  const [rows, docs] = (await Promise.all([
    db`SELECT id, targa, marca, modelo, activo, tipo, anio, combustible, categoria_consumo, vin, chofer_habitual, km_registrados, proximo_service_km, notas, gps_provider, codigo, empresa, estado, estado_nota, placa_pendiente, fecha_compra::text AS fecha_compra, (foto IS NOT NULL) AS tiene_foto, titular, compania_seguro, estado_cobertura FROM vehicles WHERE id = ${id}`,
    db`SELECT vehicle_id, tipo, vence::text AS vence, numero, inicio::text AS inicio, nombre_original, (archivo IS NOT NULL) AS tiene_archivo, coalesce(archivo LIKE 'data:application/pdf%', false) AS es_pdf, (miniatura IS NOT NULL) AS tiene_miniatura FROM vehicle_docs WHERE vehicle_id = ${id}`,
  ])) as [Row[], DocRow[]];
  if (!rows[0]) return null;
  return toVehicle(rows[0], toDocs(docs));
}

export async function createVehicle(targa: string, d: VehicleData): Promise<number> {
  await ensureSchema();
  const rows = (await sql()`
    INSERT INTO vehicles (targa, marca, modelo, activo, tipo, anio, combustible, categoria_consumo, vin, chofer_habitual, km_registrados, proximo_service_km, notas)
    VALUES (${normalizeTargaInput(targa)}, ${d.marca}, ${d.modelo}, ${d.activo}, ${d.tipo}, ${d.anio}, ${d.combustible}, ${d.categoriaConsumo}, ${d.vin},
            ${d.choferHabitual}, ${d.kmRegistrados}, ${d.proximoServiceKm}, ${d.notas})
    RETURNING id`) as { id: number }[];
  return rows[0].id;
}

export async function updateVehicle(id: number, targa: string, d: VehicleData): Promise<void> {
  await ensureSchema();
  await sql()`
    UPDATE vehicles SET targa = ${normalizeTargaInput(targa)}, placa_pendiente = ${normalizeTargaInput(targa).startsWith("PEND-")}, marca = ${d.marca}, modelo = ${d.modelo}, activo = ${d.activo},
      tipo = ${d.tipo}, anio = ${d.anio}, combustible = ${d.combustible}, categoria_consumo = ${d.categoriaConsumo}, vin = ${d.vin}, chofer_habitual = ${d.choferHabitual},
      km_registrados = ${d.kmRegistrados}, proximo_service_km = ${d.proximoServiceKm}, notas = ${d.notas}
    WHERE id = ${id}`;
}

export async function deleteVehicle(id: number): Promise<void> {
  await ensureSchema();
  await sql()`DELETE FROM vehicles WHERE id = ${id}`;
}

export type DocExtra = { inicio?: string | null; archivo?: string | null; nombreOriginal?: string | null; miniatura?: string | null };

// Guarda el documento. Si no llega archivo nuevo, se conserva el que ya había.
export async function saveDoc(id: number, tipo: DocTipo, vence: string | null, numero: string | null, extra: DocExtra & { actor?: string } = {}): Promise<void> {
  await ensureSchema();
  // El documento anterior de ese tipo no se pierde: pasa al historial antes de reemplazarlo.
  await sql()`
    INSERT INTO vehicle_docs_historial (vehicle_id, tipo, vence, numero, inicio, archivo, nombre_original, archivado_por)
    SELECT vehicle_id, tipo, vence, numero, inicio, archivo, nombre_original, ${extra.actor ?? null}
    FROM vehicle_docs WHERE vehicle_id = ${id} AND tipo = ${tipo} AND (archivo IS NOT NULL OR vence IS NOT NULL OR numero IS NOT NULL)`;
  await sql()`
    INSERT INTO vehicle_docs (vehicle_id, tipo, vence, numero, inicio, archivo, nombre_original, miniatura)
    VALUES (${id}, ${tipo}, ${vence}, ${numero}, ${extra.inicio ?? null}, ${extra.archivo ?? null}, ${extra.nombreOriginal ?? null}, ${extra.miniatura ?? null})
    ON CONFLICT (vehicle_id, tipo) DO UPDATE SET vence = EXCLUDED.vence, numero = EXCLUDED.numero, inicio = EXCLUDED.inicio,
      archivo = COALESCE(EXCLUDED.archivo, vehicle_docs.archivo), nombre_original = COALESCE(EXCLUDED.nombre_original, vehicle_docs.nombre_original),
      miniatura = CASE WHEN EXCLUDED.archivo IS NOT NULL THEN EXCLUDED.miniatura ELSE vehicle_docs.miniatura END`;
}

// Código, empresa y estado operativo (se editan en la ficha).
export async function setDatosOperativos(id: number, d: { codigo: string | null; empresa: string | null; estado: string | null; estadoNota: string | null }): Promise<void> {
  await ensureSchema();
  await sql()`UPDATE vehicles SET codigo = ${d.codigo}, empresa = ${d.empresa}, estado = ${d.estado}, estado_nota = ${d.estadoNota} WHERE id = ${id}`;
}

export async function setFoto(id: number, dataUrl: string): Promise<void> {
  await ensureSchema();
  await sql()`UPDATE vehicles SET foto = ${dataUrl} WHERE id = ${id}`;
}
export async function getFoto(id: number): Promise<string | null> {
  await ensureSchema();
  return ((await sql()`SELECT foto FROM vehicles WHERE id = ${id}`) as { foto: string | null }[])[0]?.foto ?? null;
}
export async function getDocArchivo(id: number, tipo: DocTipo): Promise<{ archivo: string; nombre: string | null } | null> {
  await ensureSchema();
  const r = (await sql()`SELECT archivo, nombre_original FROM vehicle_docs WHERE vehicle_id = ${id} AND tipo = ${tipo}`) as { archivo: string | null; nombre_original: string | null }[];
  return r[0]?.archivo ? { archivo: r[0].archivo, nombre: r[0].nombre_original } : null;
}

// Firma (md5), tipo de archivo y peso de los documentos que se comparten con las apps. La base calcula la firma: el archivo no viaja.
export async function firmasDocsApps(): Promise<DocFirmaRow[]> {
  await ensureSchema();
  return (await sql()`
    SELECT vehicle_id, tipo, md5(archivo) AS firma, split_part(substr(archivo, 6), ';', 1) AS mime, nombre_original, length(archivo) AS bytes
    FROM vehicle_docs WHERE archivo IS NOT NULL AND tipo IN ('libretto', 'seguro', 'bollo', 'otro')`) as DocFirmaRow[];
}

// Igual para la foto de cada vehículo.
export async function firmasFotosApps(): Promise<FotoFirmaRow[]> {
  await ensureSchema();
  return (await sql()`SELECT id, md5(foto) AS firma, split_part(substr(foto, 6), ';', 1) AS mime, length(foto) AS bytes FROM vehicles WHERE foto IS NOT NULL`) as FotoFirmaRow[];
}

// Odómetro base de cada vehículo (para calcular el odómetro estimado).
export async function basesKmApps(): Promise<KmBaseRow[]> {
  await ensureSchema();
  return (await sql()`SELECT id, km_base, km_base_desde::text AS km_base_desde FROM vehicles WHERE km_base IS NOT NULL`) as KmBaseRow[];
}

export async function deleteDoc(id: number, tipo: DocTipo): Promise<void> {
  await ensureSchema();
  await sql()`DELETE FROM vehicle_docs WHERE vehicle_id = ${id} AND tipo = ${tipo}`;
}

// ¿Ya hay OTRO vehículo con la misma matrícula? Se compara sin espacios, guiones ni mayúsculas ("ab-123 cd" = "AB123CD").
export async function placaDuplicada(targa: string, exceptId = 0): Promise<boolean> {
  await ensureSchema();
  const k = targa.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!k) return false;
  const r = (await sql()`SELECT id FROM vehicles WHERE upper(regexp_replace(targa, '[^A-Za-z0-9]', '', 'g')) = ${k} AND id <> ${exceptId}`) as unknown[];
  return r.length > 0;
}

export type HistorialDoc = { tipo: string; vence: string | null; numero: string | null; archivadoEn: string; archivadoPor: string | null };
export async function listHistorial(id: number): Promise<HistorialDoc[]> {
  await ensureSchema();
  const r = (await sql()`SELECT tipo, vence::text AS vence, numero, archivado_en::text AS en, archivado_por FROM vehicle_docs_historial WHERE vehicle_id = ${id} ORDER BY archivado_en DESC LIMIT 20`) as { tipo: string; vence: string | null; numero: string | null; en: string; archivado_por: string | null }[];
  return r.map((x) => ({ tipo: x.tipo, vence: x.vence, numero: x.numero, archivadoEn: x.en.slice(0, 10), archivadoPor: x.archivado_por }));
}

// Aplica a la ficha los datos que el admin aceptó del documento (solo los campos indicados).
export async function aplicarDatosLeidos(id: number, d: { vin?: string; marca?: string; modelo?: string; anio?: number; combustible?: string; fechaCompra?: string; titular?: string }): Promise<void> {
  await ensureSchema();
  const db = sql();
  if (d.vin !== undefined) await db`UPDATE vehicles SET vin = ${d.vin} WHERE id = ${id}`;
  if (d.marca !== undefined) await db`UPDATE vehicles SET marca = ${d.marca} WHERE id = ${id}`;
  if (d.modelo !== undefined) await db`UPDATE vehicles SET modelo = ${d.modelo} WHERE id = ${id}`;
  if (d.anio !== undefined) await db`UPDATE vehicles SET anio = ${d.anio} WHERE id = ${id}`;
  if (d.combustible !== undefined) await db`UPDATE vehicles SET combustible = ${combustibleCanon(d.combustible)} WHERE id = ${id}`;
  if (d.titular !== undefined) await db`UPDATE vehicles SET titular = ${d.titular} WHERE id = ${id}`;
  if (d.fechaCompra !== undefined) await db`UPDATE vehicles SET fecha_compra = ${d.fechaCompra}::date WHERE id = ${id}`;
}

export async function setTitular(id: number, titular: string | null): Promise<void> {
  await ensureSchema();
  await sql()`UPDATE vehicles SET titular = ${titular} WHERE id = ${id}`;
}

export async function getDocMiniatura(id: number, tipo: DocTipo): Promise<string | null> {
  await ensureSchema();
  return ((await sql()`SELECT miniatura FROM vehicle_docs WHERE vehicle_id = ${id} AND tipo = ${tipo}`) as { miniatura: string | null }[])[0]?.miniatura ?? null;
}

// Solo el combustible y la categoría de consumo de un vehículo (carga inicial desde lo que ya tenía una app). Cambia solo los
// campos indicados; devuelve los que de verdad cambiaron, con el antes y el después (null si el vehículo no existe).
export async function setConsumo(id: number, d: { combustible?: string | null; categoriaConsumo?: string | null }): Promise<{ antes: Record<string, string | null>; despues: Record<string, string | null> } | null> {
  await ensureSchema();
  const db = sql();
  const rows = (await db`SELECT combustible, categoria_consumo FROM vehicles WHERE id = ${id}`) as { combustible: string | null; categoria_consumo: string | null }[];
  if (!rows[0]) return null;
  const antes: Record<string, string | null> = {};
  const despues: Record<string, string | null> = {};
  if (d.combustible !== undefined && d.combustible !== rows[0].combustible) { antes.combustible = rows[0].combustible; despues.combustible = d.combustible; }
  if (d.categoriaConsumo !== undefined && d.categoriaConsumo !== rows[0].categoria_consumo) { antes.categoriaConsumo = rows[0].categoria_consumo; despues.categoriaConsumo = d.categoriaConsumo; }
  if (!Object.keys(despues).length) return { antes, despues };
  await db`UPDATE vehicles SET combustible = ${d.combustible !== undefined ? d.combustible : rows[0].combustible}, categoria_consumo = ${d.categoriaConsumo !== undefined ? d.categoriaConsumo : rows[0].categoria_consumo} WHERE id = ${id}`;
  return { antes, despues };
}
