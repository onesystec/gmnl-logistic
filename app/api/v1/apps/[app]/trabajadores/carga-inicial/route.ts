import { NextResponse } from "next/server";
import { autorizarApp } from "@/lib/personalApi";
import { validarPersonaApp } from "@/lib/personalApps";
import { cargaInicialPersona } from "@/lib/personalAppsDb";

// Carga inicial: la app manda UNA persona activa que tiene. GMNL la enlaza con su ficha (por enlace previo, id de la app, correo
// o nombre completo exacto) o crea una ficha nueva, y SOLO completa lo que la ficha no tenga. Le da acceso a la app y deja el enlace.
// Cuerpo: { externoId, nombre, apellido, email, telefono, fechaNacimiento, direccion, cargo }. Respuesta: { id, creado, por, completados }.
export async function POST(req: Request, ctx: { params: Promise<{ app: string }> }) {
  const { app: appRaw } = await ctx.params;
  const a = autorizarApp(req, appRaw);
  if (a instanceof NextResponse) return a;
  const p = validarPersonaApp(await req.json().catch(() => null));
  if (!p) return NextResponse.json({ error: "Faltan datos (externoId y nombre)" }, { status: 400 });
  try {
    return NextResponse.json(await cargaInicialPersona(a.app, p));
  } catch (e) {
    return NextResponse.json({ error: `No se pudo guardar: ${String((e as Error)?.message ?? e).slice(0, 120)}` }, { status: 500 });
  }
}
