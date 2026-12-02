import { NextResponse } from "next/server";
import { touchApp } from "@/lib/assignDb";
import { dbEnabled } from "@/lib/db";
import { appForKey, isHubApp } from "@/lib/hubApps";
import { workersForApp } from "@/lib/permisosDb";

// Qué personal tiene acceso a una app. La app llama con SU clave (GMNL_API_KEYS_<APP>) y solo puede pedir el suyo.
// Respuesta: { app, trabajadores: [{ id, nombre, apellidos, puesto, telefono, email, vehiculoHabitual, nivel, idExterno }], generatedAt }
// `nivel` es ver, editar o admin. Solo trabajadores activos.
export async function GET(req: Request, ctx: { params: Promise<{ app: string }> }) {
  const { app } = await ctx.params;
  if (!isHubApp(app)) return NextResponse.json({ error: "App desconocida" }, { status: 404 });
  const who = appForKey(req.headers.get("x-integration-key"));
  if (!who || who.app !== app) return NextResponse.json({ error: "Clave de integración inválida para esta app" }, { status: 401 });
  if (!dbEnabled()) return NextResponse.json({ error: "Base de datos no conectada en el hub" }, { status: 503 });
  try {
    const trabajadores = await workersForApp(app);
    void touchApp(app, `/api/v1/apps/${app}/trabajadores`);
    return NextResponse.json({ app, trabajadores, generatedAt: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "No se pudo leer el personal" }, { status: 500 });
  }
}
