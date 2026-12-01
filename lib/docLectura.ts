import { canon } from "./verification";
import type { DocTipo } from "./vehicles";

// Lectura automática de documentos del vehículo (foto o PDF) con la API de Anthropic. Solo lee: no guarda nada.
// La clave va en ANTHROPIC_API_KEY (opcional): sin ella el hub funciona en modo manual.
export type Lectura = {
  tipoDetectado: string | null; // seguro, revision, bollo, libretto, otro
  targa: string | null; vin: string | null;
  emision: string | null; vence: string | null; numero: string | null; // fechas AAAA-MM-DD
  marca: string | null; modelo: string | null; anio: number | null; combustible: string | null;
  titular: string | null; // libretto (C.2.1 + C.2.2)
  primeraMatricula: string | null; // libretto (B)
  fechaRegistro: string | null; // libretto (I): fecha de matriculación del titular actual
  ultimaRevision: string | null; // libretto: fecha de la última revisión anotada
  legible?: boolean | null; // la IA dice si el documento se pudo leer (false: borroso, cortado…)
};

export const MODELO_POR_DEFECTO = "claude-sonnet-5-5";
const TIMEOUT_MS = 40_000;

const QUE_BUSCAR: Record<DocTipo, string> = {
  seguro: "Es un certificato/polizza di assicurazione RCA. 'vence' = data di scadenza della copertura; 'emision' = data di inizio/effetto; 'numero' = numero di polizza.",
  revision: "Es el documento della revisione periodica. 'vence' = data della prossima revisione; 'emision' = data dell'ultima revisione; 'numero' = numero del documento se c'e.",
  bollo: "Es la ricevuta del bollo auto. 'vence' = prossima scadenza del pagamento; 'emision' = inizio del periodo; 'numero' = numero della ricevuta.",
  libretto: "Es il libretto di circolazione. 'vence' = null salvo scadenza esplicita; 'numero' = numero del documento. Leggi anche: 'vin' = numero di telaio (E), 'anio' = anno di prima immatricolazione (B, solo l'anno), 'combustible' = alimentazione (P.3), 'marca' (D.1), 'modelo' = denominazione commerciale (D.3; se manca usa D.2), 'titular' = intestatario (C.2.1 e C.2.2, nome completo), 'primeraMatricula' = data di prima immatricolazione (B, AAAA-MM-GG), 'fechaRegistro' = data di immatricolazione/intestazione attuale (campo I), 'ultimaRevision' = data dell'ultima revisione indicata (es. REVISIONE EFFETTUATA, solo se c'e una data).",
  otro: "Documento del veicolo. Estrai solo cio che e chiaramente scritto.",
};

export function promptDocumento(tipo: DocTipo): string {
  return (
    "Leggi questo documento di un veicolo. " + QUE_BUSCAR[tipo] +
    " Rispondi SOLO con un oggetto JSON con queste chiavi: tipoDetectado (seguro|revision|bollo|libretto|otro), targa, vin, emision, vence, numero, marca, modelo, anio (numero), combustible, titular, primeraMatricula, fechaRegistro, ultimaRevision, legible (true/false). " +
    "'targa' = targa del veicolo (campo A, solo lettere e numeri, maiuscolo). 'anio' = anno di prima immatricolazione (B) se non diversamente indicato. 'combustible' = alimentazione in chiaro (es. BENZINA/METANO). Le date in formato AAAA-MM-GG (nel documento sono giorno/mese/anno). " +
    "'legible' = true se il documento e' un documento di veicolo leggibile, false se e' sfocato, tagliato, non e' un documento di veicolo o non si legge. Se l'immagine e' ruotata, leggila comunque. Se un dato non e chiaramente visibile usa null: non inventare."
  );
}

const valida = (y: number, m: number, d: number): string | null => {
  const f = new Date(Date.UTC(y, m - 1, d));
  return y >= 1950 && y <= 2100 && f.getUTCFullYear() === y && f.getUTCMonth() === m - 1 && f.getUTCDate() === d ? f.toISOString().slice(0, 10) : null;
};
// Acepta AAAA-MM-DD y también dd/mm/aaaa, dd.mm.aaaa o dd-mm-aaaa (los documentos italianos las traen así).
export const fecha = (v: unknown): string | null => {
  const s = String(v ?? "").trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s);
  if (m) return valida(+m[1], +m[2], +m[3]);
  m = /^(\d{1,2})[./-](\d{1,2})[./-](\d{4})/.exec(s);
  return m ? valida(+m[3], +m[2], +m[1]) : null;
};
const txt = (v: unknown, max: number): string | null => (String(v ?? "").trim().slice(0, max) || null);

// Convierte la respuesta del modelo (texto con un JSON) en una Lectura limpia. Lo que no sea claro queda en null.
export function normalizarLectura(texto: string): Lectura | null {
  const m = /\{[\s\S]*\}/.exec(texto);
  if (!m) return null;
  let d: Record<string, unknown>;
  try { d = JSON.parse(m[0]); } catch { return null; }
  const a = /(19|20)\d{2}/.exec(String(d.anio ?? "")); // acepta 2013, "2013" o "23.07.2013"
  const anio = a && Number(a[0]) >= 1950 && Number(a[0]) <= 2100 ? Number(a[0]) : null;
  const tipo = String(d.tipoDetectado ?? "");
  return {
    tipoDetectado: ["seguro", "revision", "bollo", "libretto", "otro"].includes(tipo) ? tipo : null,
    targa: canon(String(d.targa ?? "")) || null,
    vin: canon(String(d.vin ?? "")).slice(0, 32) || null,
    emision: fecha(d.emision), vence: fecha(d.vence), numero: txt(d.numero, 64),
    marca: txt(d.marca, 60), modelo: txt(d.modelo, 60), anio, combustible: txt(d.combustible, 32),
    titular: txt(d.titular, 80), primeraMatricula: fecha(d.primeraMatricula), fechaRegistro: fecha(d.fechaRegistro), ultimaRevision: fecha(d.ultimaRevision),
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
