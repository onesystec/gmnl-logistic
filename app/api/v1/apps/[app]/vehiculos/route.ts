import { NextResponse } from "next/server";
import { listAssignments, touchApp } from "@/lib/assignDb";
import { dbEnabled } from "@/lib/db";
import { leerPosiciones } from "@/lib/gps";
import { appForKey, isHubApp } from "@/lib/hubApps";
import { documentosDe } from "@/lib/docsApps";
import { firmasDocsApps, listVehicles } from "@/lib/vehiclesDb";

// Qué vehículos le corresponden a una app. La app llama con SU clave (GMNL_API_KEYS_<APP>) y solo puede pedir los suyos.
// Respuesta: { app, vehiculos: [{ id, targa, placaPendiente, marca, modelo, tipo, anio, combustible, choferHabitual, activo, estado, empresa,
//   vencimientos: { seguro, revision }, documentos: { libretto, seguro } (cada uno { firma, mime, nombre, bytes } o null), permisos: { ver, editar }, gps: { tiene, proveedor, ultimaPosicion } }], generatedAt }
// El archivo se baja aparte: GET /api/v1/apps/<app>/vehiculos/<id>/documentos/<libretto|seguro> (la firma sirve para saber si cambió).
// Con ?todos=1 también salen los que tienen «Ver» pero están dados de baja (activo: false), para que la app los archive.
// El hub es la fuente principal de la flota: `id` es el identificador estable para enlazar (la matrícula puede cambiar).
export async function GET(req: Request, ctx: { params: Promise<{ app: string }> }) {
  const { app } = await ctx.params;
  if (!isHubApp(app)) return NextResponse.json({ error: "App desconocida" }, { status: 404 });
  const who = appForKey(req.headers.get("x-integration-key"));
  if (!who || who.app !== app) return NextResponse.json({ error: "Clave de integración inválida para esta app" }, { status: 401 });
  if (!dbEnabled()) return NextResponse.json({ error: "Base de datos no conectada en el hub" }, { status: 503 });

  const [vehiculos, asig, gps, firmas] = await Promise.all([
    listVehicles(),
    listAssignments(),
    leerPosiciones().catch(() => null),
    firmasDocsApps().catch(() => []), // si falla, la flota sigue saliendo y la app no toca sus documentos
  ]);
  const posiciones = new Map((gps?.positions ?? []).map((p) => [p.targa, p]));
  const todos = new URL(req.url).searchParams.get("todos") === "1";
  const vence = (docs: { tipo: string; vence: string | null }[], tipo: string) => docs.find((d) => d.tipo === tipo)?.vence ?? null;
  const lista = vehiculos
    .filter((v) => (todos || v.activo) && asig.get(v.id)?.[app]?.ver)
    .map((v) => {
      const pos = posiciones.get(v.targa);
      return {
        id: v.id, targa: v.targa, placaPendiente: v.placaPendiente, marca: v.marca, modelo: v.modelo, tipo: v.tipo, anio: v.anio, combustible: v.combustible,
        choferHabitual: v.choferHabitual, activo: v.activo, estado: v.estado, empresa: v.empresa,
        vencimientos: { seguro: vence(v.docs, "seguro"), revision: vence(v.docs, "revision") },
        documentos: documentosDe(firmas, v.id),
        permisos: asig.get(v.id)![app],
        gps: { tiene: Boolean(pos) || Boolean(v.gpsProvider), proveedor: pos?.provider ?? v.gpsProvider, ultimaPosicion: pos?.updatedAt ?? null },
      };
    });
  void touchApp(app, `/api/v1/apps/${app}/vehiculos`);
  return NextResponse.json({ app, vehiculos: lista, generatedAt: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
