import { getSession } from "@/lib/auth";
import { avisarFlota } from "@/lib/avisoFlota";
import { dbEnabled, ensureSchema, sql } from "@/lib/db";
import { CAMPOS_TRABAJADORES, CAMPOS_VEHICULOS, parseTrabajadores, parseVehiculos, resumen, type Matriz } from "@/lib/importar";
import { confirmarTrabajadores, confirmarVehiculos, type Modo } from "@/lib/importarDb";
import { leerMatriz } from "@/lib/importarXlsx";
import { canon } from "@/lib/verification";
import { diffVehiculo, textoCambios } from "@/lib/importarDiff";
import { listVehicles } from "@/lib/vehiclesDb";
import { listWorkers } from "@/lib/workersDb";

export const maxDuration = 60; // crear accesos calcula una contraseña protegida por persona

const json = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

// Importación con Excel. El archivo se lee en memoria y NO se guarda. Solo administradores.
//   .../vista-previa : revisa el archivo y devuelve fila por fila qué pasaría. No cambia nada.
//   .../confirmar    : vuelve a revisar el archivo con los datos de ahora y lo guarda, todo junto o nada.
export async function POST(req: Request, ctx: { params: Promise<{ tipo: string; accion: string }> }) {
  const session = await getSession();
  if (!session) return json({ error: "No autorizado" }, 401);
  if (session.role !== "admin") return json({ error: "Solo los administradores pueden importar." }, 403);
  if (!dbEnabled()) return json({ error: "La base de datos no está conectada." }, 503);
  const { tipo, accion } = await ctx.params;
  if ((tipo !== "flota" && tipo !== "trabajadores") || (accion !== "vista-previa" && accion !== "confirmar")) return json({ error: "No existe" }, 404);

  const form = await req.formData().catch(() => null);
  const archivo = form?.get("archivo");
  if (!(archivo instanceof File)) return json({ error: "Falta el archivo." }, 400);
  if (archivo.size > 2 * 1024 * 1024) return json({ error: "El archivo pesa más de 2 MB." }, 413);
  const hojaPedida = String(form?.get("hoja") ?? "") || undefined;
  const lectura = await leerMatriz(archivo.name, Buffer.from(await archivo.arrayBuffer()), hojaPedida);
  if (!lectura.ok) return json({ error: lectura.error }, 422);
  const matriz: Matriz = lectura.matriz;
  // Asignación manual de columnas: {"3":"tipo","5":""}. Solo se aceptan textos sencillos.
  let mapeo: Record<string, string> | undefined;
  try {
    const crudo = JSON.parse(String(form?.get("mapeo") ?? "{}")) as Record<string, unknown>;
    mapeo = Object.fromEntries(Object.entries(crudo).filter(([k, v]) => /^\d{1,3}$/.test(k) && typeof v === "string" && v.length < 30)) as Record<string, string>;
  } catch { mapeo = undefined; }
  const meta = { hojas: lectura.hojas, hoja: lectura.hoja };
  await ensureSchema();

  const modo: Modo = String(form?.get("modo") ?? "omitir") === "actualizar" ? "actualizar" : "omitir";
  try {
    if (tipo === "flota") {
      const veh = await listVehicles();
      const existentes = new Set(veh.map((v) => canon(v.targa)));
      const pisarVacios = String(form?.get("pisarVacios") ?? "") === "1";
      const r = parseVehiculos(matriz, existentes, undefined, mapeo);
      if (!r.ok) return json({ error: r.error, columnas: r.columnas, ...meta, campos: tipo === "flota" ? CAMPOS_VEHICULOS : CAMPOS_TRABAJADORES }, 422);
      if (accion === "vista-previa") {
        const porPlaca = new Map(veh.map((v) => [canon(v.targa), v]));
        // Para lo que ya existe: qué cambiaría («antes → después»), calculado con los datos de ahora.
        const filas = r.filas.map((f) => {
          const v = f.estado === "existe" && f.datos ? porPlaca.get(canon(f.datos.targa)) : undefined;
          if (!v || !f.datos) return f;
          const cambios = diffVehiculo(f.datos, { marca: v.marca, modelo: v.modelo, anio: v.anio, tipo: v.tipo, choferHabitual: v.choferHabitual, codigo: v.codigo, empresa: v.empresa, estado: v.estado, fechaCompra: v.fechaCompra, companiaSeguro: v.companiaSeguro, estadoCobertura: v.estadoCobertura, activo: v.activo, docs: v.docs.map((x) => ({ tipo: x.tipo, vence: x.vence })) }, pisarVacios);
          return { ...f, cambios, resumenCambios: textoCambios(cambios) };
        });
        return json({ tipo, ...resumen(r.filas), totalFilas: r.totalFilas, filas, columnas: r.columnas, ...meta, campos: CAMPOS_VEHICULOS });
      }
      const res = await confirmarVehiculos(r.filas, modo, session.email, archivo.name, pisarVacios);
      await avisarFlota("importacion", "editar", session.email);
      return json({ tipo, ...res, errores: resumen(r.filas).errores });
    }
    const existentes = (await listWorkers()).map((w) => ({ id: w.id, email: w.email, nombre: w.nombre, apellidos: w.apellidos, documento: w.documento ?? null }));
    const r = parseTrabajadores(matriz, existentes, mapeo);
    if (!r.ok) return json({ error: r.error, columnas: r.columnas, ...meta, campos: CAMPOS_TRABAJADORES }, 422);
    if (accion === "vista-previa") return json({ tipo, ...resumen(r.filas), totalFilas: r.totalFilas, filas: r.filas, columnas: r.columnas, ...meta, campos: CAMPOS_TRABAJADORES });
    const crearAccesos = String(form?.get("crearAccesos") ?? "") === "1";
    const res = await confirmarTrabajadores(r.filas, modo, crearAccesos, session.email, archivo.name);
    return json({ tipo, ...res, errores: resumen(r.filas).errores });
  } catch (e) {
    console.error("Importación fallida", e);
    return json({ error: "No se pudo guardar la importación. No se cambió nada. Inténtalo de nuevo." }, 500);
  }
}
