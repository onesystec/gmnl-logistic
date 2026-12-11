import { NextResponse } from "next/server";
import { touchApp } from "@/lib/assignDb";
import { dbEnabled } from "@/lib/db";
import { appForKey, isHubApp } from "@/lib/hubApps";
import { esAppPersonal } from "@/lib/personalApps";
import { personalManda, personalParaApp } from "@/lib/personalAppsDb";
import { workersForApp } from "@/lib/permisosDb";

// Qué personal tiene acceso a una app. La app llama con SU clave (GMNL_API_KEYS_<APP>) y solo puede pedir el suyo.
// Respuesta: { app, trabajadores: [{ id, nombre, apellidos, puesto, telefono, email, vehiculoHabitual, nivel, idExterno }], generatedAt }
// `nivel` es ver, editar o admin. Solo trabajadores activos.
//
// ?completo=1 (apps que leen su personal del hub, hoy ONE DRIVER Express): { app, manda, trabajadores: [{ id, nombre, apellidos, puesto,
//   telefono, email, fechaNacimiento, direccion, activo, nivel, idExterno, documentos: { <tipo>: { firma, mime, bytes, nombre, vence } },
//   foto: { firma, mime, bytes } | null, clave: { version, hash } | null }] }
//   Incluye a quien ya no tiene acceso o está inactivo (activo: false) para que la app lo desactive. `manda`: si GMNL ya manda en
//   el personal de la app (lo activa un admin en GMNL). `clave`: hash bcrypt de la contraseña inicial que creó GMNL; la app la
//   aplica una vez por versión. Archivos: GET .../trabajadores/<id>/documentos/<tipo> y .../foto (la firma dice si cambió).
export async function GET(req: Request, ctx: { params: Promise<{ app: string }> }) {
  const { app } = await ctx.params;
  if (!isHubApp(app)) return NextResponse.json({ error: "App desconocida" }, { status: 404 });
  const who = appForKey(req.headers.get("x-integration-key"));
  if (!who || who.app !== app) return NextResponse.json({ error: "Clave de integración inválida para esta app" }, { status: 401 });
  if (!dbEnabled()) return NextResponse.json({ error: "Base de datos no conectada en el hub" }, { status: 503 });
  const completo = new URL(req.url).searchParams.get("completo") === "1";
  try {
    void touchApp(app, `/api/v1/apps/${app}/trabajadores`);
    if (completo && esAppPersonal(app)) {
      const [trabajadores, manda] = await Promise.all([personalParaApp(app), personalManda(app)]);
      return NextResponse.json({ app, manda, trabajadores, generatedAt: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
    }
    const trabajadores = await workersForApp(app);
    return NextResponse.json({ app, trabajadores, generatedAt: new Date().toISOString() }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json({ error: "No se pudo leer el personal" }, { status: 500 });
  }
}
