import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { parseExternosPersonas, parseExternosVehiculos, type ExternoPersona, type ExternoVehiculo } from "@/lib/enlazar";
import { importarExternos } from "@/lib/enlazarDb";
import { leerMatriz } from "@/lib/importarXlsx";
import { loadTrasporti } from "@/lib/trasporti";
import { canon } from "@/lib/verification";

export const maxDuration = 60;
const json = (c: unknown, status = 200) => new Response(JSON.stringify(c), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });
const APPS = new Set(["trasporti", "farmacia"]);

// Importa la lista de personas o vehículos que YA existen en una app y los enlaza con las fichas del hub (por correo, codice fiscale o placa).
// Origen: un archivo (Excel/CSV), una lista JSON, o —solo Trasporti— su API de integración. Solo administradores.
export async function POST(req: Request) {
  const s = await getSession();
  if (!s || s.mc) return json({ error: "No autorizado" }, 401);
  if (s.role !== "admin") return json({ error: "Solo los administradores pueden enlazar." }, 403);
  if (!dbEnabled()) return json({ error: "La base de datos no está conectada." }, 503);

  const tipo = req.headers.get("content-type") ?? "";
  let entidad = "", app = "", origen = "", items: unknown[] | null = null, archivo: File | null = null;
  if (tipo.includes("multipart/form-data")) {
    const f = await req.formData().catch(() => null);
    entidad = String(f?.get("entidad") ?? ""); app = String(f?.get("app") ?? ""); origen = String(f?.get("origen") ?? "");
    const a = f?.get("archivo"); archivo = a instanceof File ? a : null;
  } else {
    const b = (await req.json().catch(() => null)) as { entidad?: string; app?: string; origen?: string; items?: unknown[] } | null;
    entidad = b?.entidad ?? ""; app = b?.app ?? ""; origen = b?.origen ?? ""; items = Array.isArray(b?.items) ? b!.items! : null;
  }
  if ((entidad !== "trabajador" && entidad !== "vehiculo") || !APPS.has(app)) return json({ error: "Petición no válida." }, 400);

  let lista: (ExternoPersona | ExternoVehiculo)[] = [];
  try {
    if (origen === "api") {
      if (app !== "trasporti") return json({ error: "Solo Trasporti tiene su lista disponible por API; para Farmacia sube un archivo." }, 400);
      const d = await loadTrasporti(process.env, new Date(), 8000);
      lista = entidad === "trabajador"
        ? d.choferes.map((c) => ({ id: String(c.id), nombre: c.nombre, telefono: c.telefono }))
        : [...new Set([...d.servicios.flatMap((x) => [x.placa, x.placaFinal]), ...d.choferes.map((c) => c.vehiculoHabitual)].filter((p): p is string => !!p && !!canon(p)))].map((p) => ({ id: canon(p), placa: p }));
    } else if (archivo) {
      if (archivo.size > 2 * 1024 * 1024) return json({ error: "El archivo pesa más de 2 MB." }, 413);
      const l = await leerMatriz(archivo.name, Buffer.from(await archivo.arrayBuffer()));
      if (!l.ok) return json({ error: l.error }, 422);
      const r = entidad === "trabajador" ? parseExternosPersonas(l.matriz) : parseExternosVehiculos(l.matriz);
      if (!r.ok) return json({ error: r.error }, 422);
      lista = r.items;
    } else if (items) {
      lista = items.slice(0, 2000).filter((x): x is ExternoPersona & ExternoVehiculo => typeof x === "object" && x !== null && typeof (x as { id?: unknown }).id === "string");
    } else {
      return json({ error: "Falta el archivo o la lista." }, 400);
    }
    if (lista.length === 0) return json({ error: "No se encontró ninguna fila con datos." }, 422);
    return json(await importarExternos(entidad, app, lista, s.email));
  } catch (e) {
    console.error("Importación de enlaces fallida", e);
    return json({ error: "No se pudo leer la lista de la app. Inténtalo de nuevo." }, 502);
  }
}
