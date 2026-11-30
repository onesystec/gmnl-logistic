import { after, NextResponse } from "next/server";
import { dbEnabled } from "@/lib/db";
import { isEventApp, MAX_BODY_BYTES, secretFor, validateEvent, verifySignature } from "@/lib/events";
import { saveEvent } from "@/lib/eventsDb";
import { encolar, procesarPendientes } from "@/lib/propagationDb";

// Las apps (Trasporti, Farmacia, OneTrack, Finanzas, MY SECRETARY) avisan aquí de cada cambio.
// Cabeceras: X-GMNL-App, X-GMNL-Timestamp (segundos Unix) y X-GMNL-Signature (HMAC-SHA256 de "<timestamp>.<cuerpo>").
// La clave de cada app es la variable HUB_EVENTS_KEY_<APP> de Vercel. Un evento repetido (mismo id) no se guarda dos veces.
export async function POST(req: Request) {
  const noAuth = (motivo: string) => NextResponse.json({ error: "No autorizado", motivo }, { status: 401 });

  const app = req.headers.get("x-gmnl-app")?.trim().toLowerCase() ?? "";
  if (!isEventApp(app)) return noAuth("app_desconocida");
  const secret = secretFor(app);
  if (!secret) return NextResponse.json({ error: "Esta app no tiene clave configurada en el hub" }, { status: 503 });

  const raw = await req.text();
  if (Buffer.byteLength(raw) > MAX_BODY_BYTES) return NextResponse.json({ error: "Cuerpo demasiado grande (máximo 64 KB)" }, { status: 413 });

  const sig = verifySignature(secret, req.headers.get("x-gmnl-timestamp"), req.headers.get("x-gmnl-signature"), raw);
  if (!sig.ok) return noAuth(sig.motivo);

  let json: unknown;
  try {
    json = JSON.parse(raw);
  } catch {
    return NextResponse.json({ error: "El cuerpo no es JSON válido" }, { status: 400 });
  }
  const v = validateEvent(json, app);
  if (!v.ok) return NextResponse.json({ error: v.error }, { status: 422 });
  if (!dbEnabled()) return NextResponse.json({ error: "Base de datos no conectada en el hub" }, { status: 503 });

  try {
    const r = await saveEvent(v.event);
    if (!r.duplicado && r.id !== null) {
      const eventoPk = r.id;
      // Propagar a otras apps es secundario: se hace después de responder y nunca hace fallar el aviso.
      after(async () => {
        try {
          if ((await encolar(eventoPk, v.event)) > 0) await procesarPendientes(10);
        } catch (e) {
          console.error("No se pudo propagar el evento", e);
        }
      });
    }
    return NextResponse.json({ recibido: true, duplicado: r.duplicado }, { status: r.duplicado ? 200 : 201 });
  } catch (e) {
    console.error("No se pudo guardar el evento", e);
    return NextResponse.json({ error: "No se pudo guardar el evento" }, { status: 500 });
  }
}
