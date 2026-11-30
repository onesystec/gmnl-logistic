import { NextResponse } from "next/server";
import { listAssignments, touchApp } from "@/lib/assignDb";
import { dbEnabled } from "@/lib/db";
import { getProviders, mergePositions } from "@/lib/gps";
import { appForKey, isHubApp } from "@/lib/hubApps";
import { listVehicles } from "@/lib/vehiclesDb";

// Qué vehículos le corresponden a una app. La app llama con SU clave (GMNL_API_KEYS_<APP>) y solo puede pedir los suyos.
// Respuesta: { app, vehiculos: [{ targa, marca, modelo, tipo, anio, combustible, choferHabitual, activo,
//   permisos: { ver, editar }, gps: { tiene, proveedor, ultimaPosicion } }], generatedAt }
export async function GET(req: Request, ctx: { params: Promise<{ app: string }> }) {
  const { app } = await ctx.params;
  if (!isHubApp(app)) return NextResponse.json({ error: "App desconocida" }, { status: 404 });
  const who = appForKey(req.headers.get("x-integration-key"));
  if (!who || who.app !== app) return NextResponse.json({ error: "Clave de integración inválida para esta app" }, { status: 401 });
  if (!dbEnabled()) return NextResponse.json({ error: "Base de datos no conectada en el hub" }, { status: 503 });

  const [vehiculos, asig, gps] = await Promise.all([
    listVehicles(),
    listAssignments(),
    mergePositions(getProviders()).catch(() => null),
  ]);
  const posiciones = new Map((gps?.positions ?? []).map((p) => [p.targa, p]));
  const lista = vehiculos
    .filter((v) => v.activo && asig.get(v.id)?.[app]?.ver)
    .map((v) => {
      const pos = posiciones.get(v.targa);
      return {
        targa: v.targa, marca: v.marca, modelo: v.modelo, tipo: v.tipo, anio: v.anio, combustible: v.combustible,
        choferHabitual: v.choferHabitual, activo: v.activo,
        permisos: asig.get(v.id)![app],
        gps: { tiene: Boolean(pos) || Boolean(v.gpsProvider), proveedor: pos?.provider ?? v.gpsProvider, ultimaPosicion: pos?.updatedAt ?? null },
      };
    });
  void touchApp(app, `/api/v1/apps/${app}/vehiculos`);
  return NextResponse.json({ app, vehiculos: lista, generatedAt: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
}
