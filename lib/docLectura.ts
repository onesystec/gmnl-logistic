import { canon } from "./verification";
import type { DocTipo } from "./vehicles";

// Lectura automática de documentos del vehículo (foto o PDF) con la API de Anthropic. Solo lee: no guarda nada.
// La clave va en ANTHROPIC_API_KEY (opcional): sin ella el hub funciona en modo manual.
export type Lectura = {
  tipoDetectado: string | null; // seguro, revision, bollo, libretto, otro
  targa: string | null; vin: string | null;
  emision: string | null; vence: string | null; numero: string | null; // fechas AAAA-MM-DD
  marca: string | null; modelo: string | null; anio: number | null; combustible: string | null;
};

export const MODELO_POR_DEFECTO = "claude-sonnet-5-5";
const TIMEOUT_MS = 40_000;

const QUE_BUSCAR: Record<DocTipo, string> = {
  seguro: "Es un certificato/polizza di assicurazione RCA. 'vence' = data di scadenza della copertura; 'emision' = data di inizio/effetto; 'numero' = numero di polizza.",
  revision: "Es el documento della revisione periodica. 'vence' = data della prossima revisione; 'emision' = data dell'ultima revisione; 'numero' = numero del documento se c'e.",
  bollo: "Es la ricevuta del bollo auto. 'vence' = prossima scadenza del pagamento; 'emision' = inizio del periodo; 'numero' = numero della ricevuta.",
  libretto: "Es il libretto di circolazione. 'vence' = null salvo scadenza esplicita; 'numero' = numero del documento. Leggi anche: 'vin' = numero di telaio (E), 'anio' = anno di prima immatricolazione (B, solo l'anno), 'combustible' = alimentazione (P.3), 'marca' (D.1) e 'modelo' (D.3).",
  otro: "Documento del veicolo. Estrai solo cio che e chiaramente scritto.",
};

export function promptDocumento(tipo: DocTipo): string {
  return (
    "Leggi questo documento di un veicolo. " + QUE_BUSCAR[tipo] +
    " Rispondi SOLO con un oggetto JSON con queste chiavi: tipoDetectado (seguro|revision|bollo|libretto|otro), targa, vin, emision, vence, numero, marca, modelo, anio (numero), combustible. " +
    "'targa' = targa del veicolo (solo lettere e numeri, maiuscolo). Le date in formato AAAA-MM-GG (nel documento sono giorno/mese/anno). " +
    "Se un dato non e chiaramente visibile usa null: non inventare."
  );
}

const fecha = (v: unknown): string | null => {
  const s = String(v ?? "").trim().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) ? s : null;
};
const txt = (v: unknown, max: number): string | null => (String(v ?? "").trim().slice(0, max) || null);

// Convierte la respuesta del modelo (texto con un JSON) en una Lectura limpia. Lo que no sea claro queda en null.
export function normalizarLectura(texto: string): Lectura | null {
  const m = /\{[\s\S]*\}/.exec(texto);
  if (!m) return null;
  let d: Record<string, unknown>;
  try { d = JSON.parse(m[0]); } catch { return null; }
  const anio = typeof d.anio === "number" && Number.isInteger(d.anio) && d.anio >= 1950 && d.anio <= 2100 ? d.anio : null;
  const tipo = String(d.tipoDetectado ?? "");
  return {
    tipoDetectado: ["seguro", "revision", "bollo", "libretto", "otro"].includes(tipo) ? tipo : null,
    targa: canon(String(d.targa ?? "")) || null,
    vin: canon(String(d.vin ?? "")).slice(0, 32) || null,
    emision: fecha(d.emision), vence: fecha(d.vence), numero: txt(d.numero, 64),
    marca: txt(d.marca, 60), modelo: txt(d.modelo, 60), anio, combustible: txt(d.combustible, 32),
  };
}

export const lecturaConfigurada = (env: Record<string, string | undefined> = process.env) => Boolean(env.ANTHROPIC_API_KEY?.trim());

// Pide la lectura a Anthropic. `dataUrl`: foto (jpeg/png/webp) o PDF en base64. null = no se pudo leer.
export async function leerDocumento(dataUrl: string, tipo: DocTipo, env: Record<string, string | undefined> = process.env, fetchFn: typeof fetch = fetch): Promise<Lectura | null> {
  const key = env.ANTHROPIC_API_KEY?.trim();
  if (!key) return null;
  const m = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,(.+)$/.exec(dataUrl);
  if (!m) return null;
  const bloque = m[1] === "application/pdf"
    ? { type: "document", source: { type: "base64", media_type: m[1], data: m[2] } }
    : { type: "image", source: { type: "base64", media_type: m[1], data: m[2] } };
  try {
    const res = await fetchFn("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: env.ANTHROPIC_MODEL?.trim() || MODELO_POR_DEFECTO, max_tokens: 1024, messages: [{ role: "user", content: [bloque, { type: "text", text: promptDocumento(tipo) }] }] }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) return null;
    const j = (await res.json()) as { content?: { type: string; text?: string }[] };
    return normalizarLectura((j.content ?? []).filter((b) => b.type === "text").map((b) => b.text ?? "").join(""));
  } catch {
    return null;
  }
}
