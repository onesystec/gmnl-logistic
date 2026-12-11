import { NextResponse } from "next/server";
import { dbEnabled } from "./db";
import { appForKey, isHubApp } from "./hubApps";
import { esAppPersonal, type AppPersonal } from "./personalApps";

// La app llama con SU clave (GMNL_API_KEYS_<APP>) y solo puede tocar su propio personal.
export function autorizarApp(req: Request, app: string): { app: AppPersonal } | NextResponse {
  if (!isHubApp(app) || !esAppPersonal(app)) return NextResponse.json({ error: "App desconocida" }, { status: 404 });
  const who = appForKey(req.headers.get("x-integration-key"));
  if (!who || who.app !== app) return NextResponse.json({ error: "Clave de integración inválida para esta app" }, { status: 401 });
  if (!dbEnabled()) return NextResponse.json({ error: "Base de datos no conectada en el hub" }, { status: 503 });
  return { app };
}

// Quién hizo el cambio dentro de la app (lo manda la app en X-GMNL-Usuario). Solo para el registro.
export const usuarioDeApp = (req: Request, app: AppPersonal) => {
  const u = (req.headers.get("x-gmnl-usuario") ?? "").trim().slice(0, 120);
  const nombre = app === "trasporti" ? "ONE DRIVER Express" : app;
  return u ? `${nombre} (${u})` : nombre;
};

// Tope de un documento que llega de una app (data URL). Vercel no acepta cuerpos de más de ~4,5 MB.
export const MAX_DOC_APP = 4_200_000;
