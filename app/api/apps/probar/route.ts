import { NextResponse } from "next/server";
import { APPS } from "@/lib/apps";
import { getSession } from "@/lib/auth";
import { isHubApp } from "@/lib/hubApps";

// App del hub -> tarjeta de Aplicaciones GMNL (misma app, distinto identificador).
const TARJETA: Record<string, string> = {
  farmacia: "one-driver-salute", trasporti: "one-driver-express", onetrack: "onetrack", finanzas: "gamonal-finanzas", secretary: "my-secretary",
};

// Botón "Probar": comprueba que la app responde (una petición GET a su dirección pública; no envía datos ni cambia nada).
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), 303);
  const back = (code: string) => NextResponse.redirect(new URL(`/aplicaciones?m=${code}`, req.url), 303);
  if (session.role === "lectura") return back("sin_permiso");
  const form = await req.formData();
  const app = String(form.get("app") ?? "");
  const tarjeta = APPS.find((a) => a.id === TARJETA[app]);
  if (!isHubApp(app) || !tarjeta) return back("datos");

  const t0 = Date.now();
  try {
    const r = await fetch(new URL("/", tarjeta.url).toString(), { method: "GET", redirect: "follow", signal: AbortSignal.timeout(8000), cache: "no-store" });
    return back(`prueba_${r.status < 500 ? "ok" : "error"}_${app}_${r.status}_${Date.now() - t0}`);
  } catch {
    return back(`prueba_error_${app}_0_${Date.now() - t0}`);
  }
}
