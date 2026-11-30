import ExcelJS from "exceljs";
import type { KmFila } from "./km";

// Excel de km: hoja "Resumen" (una fila por placa) y hoja "Por día". Lo marcado como prueba lo dice en una columna.
export async function excelKm(filas: KmFila[], desde: string, hasta: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  const res = wb.addWorksheet("Resumen");
  res.addRow(["Placa", "Km en el rango", "Días con dato", "Desde", "Hasta", "Datos de prueba"]);
  const por = new Map<string, KmFila[]>();
  for (const f of filas) por.set(f.targa, [...(por.get(f.targa) ?? []), f]);
  for (const [targa, fs] of [...por].sort(([a], [b]) => a.localeCompare(b))) {
    res.addRow([targa, Math.round(fs.reduce((s, f) => s + f.km, 0) * 10) / 10, new Set(fs.map((f) => f.dia)).size, desde, hasta, fs.some((f) => f.prueba) ? "Sí" : "No"]);
  }
  const dia = wb.addWorksheet("Por día");
  dia.addRow(["Placa", "Día", "Km", "Fuente", "Prueba"]);
  for (const f of filas) dia.addRow([f.targa, f.dia, f.km, f.fuente, f.prueba ? "Sí" : "No"]);
  for (const ws of [res, dia]) {
    const h = ws.getRow(1);
    h.font = { bold: true, color: { argb: "FFFFFFFF" } };
    h.eachCell((c) => { c.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF0B2A4A" } }; });
    ws.views = [{ state: "frozen", ySplit: 1 }];
    ws.columns.forEach((c) => { c.width = 18; });
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
