import { pedirTexto } from "./anthropic";
import { fecha } from "./docLectura";
import { canon } from "./verification";
import type { PersonaDocTipo } from "./personaDocs";

export type LecturaPersona = {
  tipoDetectado: string | null;
  nombre: string | null; apellidos: string | null; sexo: string | null;
  fechaNacimiento: string | null; lugarNacimiento: string | null; nacionalidad: string | null;
  codiceFiscale: string | null; numero: string | null;
  emision: string | null; vence: string | null; autoridad: string | null;
  direccion: string | null; categorias: string | null; tipoPermesso: string | null; extranjera: boolean | null;
  legible?: boolean | null; // la IA dice si el documento se pudo leer
};

const QUE: Record<PersonaDocTipo, string> = {
  carta_identita: "Es una carta d'identità (cartacea o elettronica). 'numero' = numero del documento; 'emision' = data di rilascio; 'vence' = data di scadenza; 'autoridad' = comune/ente che rilascia; 'direccion' = residenza.",
  codice_fiscale: "Es una tessera del codice fiscale o certificato di attribuzione. 'codiceFiscale' = 16 caratteri. Di solito non ha scadenza: 'vence' = null salvo che sia scritta.",
  tessera_sanitaria: "Es la tessera sanitaria (TEAM). 'codiceFiscale' = codice fiscale; 'numero' = numero della tessera (20 cifre); 'vence' = data di scadenza.",
  permesso_soggiorno: "Es un permesso di soggiorno. 'numero' = numero del permesso; 'tipoPermesso' = tipo/motivo (es. lavoro subordinato, lungo soggiorno); 'emision' = data di rilascio; 'vence' = data di scadenza; 'nacionalidad' = cittadinanza.",
  pasaporte: "Es un passaporto. 'numero' = numero di passaporto; 'emision' = data di rilascio; 'vence' = data di scadenza; 'autoridad' = autorita' emittente; 'nacionalidad' = nazionalita'; 'sexo' = M o F.",
  patente: "Es una patente di guida (italiana o straniera). 'numero' = numero della patente (campo 5); 'emision' = data di rilascio (4a); 'vence' = data di scadenza (4b); 'categorias' = categorie (campo 9, es. B, C, CE); 'autoridad' = ente (4c); 'extranjera' = true se NON e' italiana.",
  patente_traduccion: "Es la traduzione italiana ufficiale di una patente straniera. Estrai gli stessi dati della patente: 'numero', 'emision', 'vence', 'categorias', 'autoridad'; 'extranjera' = true.",
  contratto: "Es un contratto di lavoro. 'emision' = data di inizio o di firma; 'vence' = data di fine se e' a termine, altrimenti null.",
  unilav: "Es una comunicazione UNILAV. 'emision' = data di inizio del rapporto; 'vence' = data di fine se indicata.",
  permesso_trasporto: "Es un permesso o autorizzazione al trasporto. 'numero' = numero; 'emision' = data di rilascio; 'vence' = data di scadenza; 'autoridad' = ente.",
  tredicesima: "Es un prospetto di tredicesima o quattordicesima. Estrai solo cio che e' chiaramente scritto.",
  responsive: "Es una responsiva (consegna di dotazioni o mezzi). 'emision' = data di firma.",
  otro: "Documento personale. Estrai solo cio che e' chiaramente scritto.",
};

export function promptPersona(tipo: PersonaDocTipo): string {
  return (
    "Leggi questo documento di una persona. " + QUE[tipo] +
    " Rispondi SOLO con un oggetto JSON con queste chiavi: tipoDetectado (carta_identita|codice_fiscale|tessera_sanitaria|permesso_soggiorno|pasaporte|patente|patente_traduccion|otro), nombre (nome di battesimo), apellidos (cognome), sexo, fechaNacimiento, lugarNacimiento, nacionalidad, codiceFiscale, numero, emision, vence, autoridad, direccion, categorias, tipoPermesso, extranjera (true/false/null), legible (true/false). " +
    "'legible' = true se e' un documento di identita'/personale leggibile, false se e' sfocato, tagliato, illeggibile o non e' un documento di una persona. Se l'immagine e' ruotata, leggila comunque. Le date in formato AAAA-MM-GG (nel documento sono giorno/mese/anno). Se un dato non e' chiaramente visibile usa null: non inventare."
  );
}

const txt = (v: unknown, max: number): string | null => (String(v ?? "").trim().slice(0, max) || null);
const TIPOS = ["carta_identita", "codice_fiscale", "tessera_sanitaria", "permesso_soggiorno", "pasaporte", "patente", "patente_traduccion", "otro"];

export function normalizarPersona(texto: string): LecturaPersona | null {
  const m = /\{[\s\S]*\}/.exec(texto);
  if (!m) return null;
  let d: Record<string, unknown>;
  try { d = JSON.parse(m[0]); } catch { return null; }
  const cf = canon(String(d.codiceFiscale ?? ""));
  const sexo = String(d.sexo ?? "").trim().toUpperCase().slice(0, 1);
  return {
    tipoDetectado: TIPOS.includes(String(d.tipoDetectado ?? "")) ? String(d.tipoDetectado) : null,
    nombre: txt(d.nombre, 80), apellidos: txt(d.apellidos, 80), sexo: sexo === "M" || sexo === "F" ? sexo : null,
    fechaNacimiento: fecha(d.fechaNacimiento), lugarNacimiento: txt(d.lugarNacimiento, 80), nacionalidad: txt(d.nacionalidad, 60),
    codiceFiscale: cf.length === 16 ? cf : null, numero: txt(d.numero, 64),
    emision: fecha(d.emision), vence: fecha(d.vence), autoridad: txt(d.autoridad, 80),
    direccion: txt(d.direccion, 160), categorias: txt(d.categorias, 40), tipoPermesso: txt(d.tipoPermesso, 80),
    extranjera: typeof d.extranjera === "boolean" ? d.extranjera : null,
    legible: typeof d.legible === "boolean" ? d.legible : null,
  };
}

export async function leerPersona(dataUrl: string, tipo: PersonaDocTipo, env: Record<string, string | undefined> = process.env, fetchFn: typeof fetch = fetch): Promise<LecturaPersona | null> {
  const t = await pedirTexto(dataUrl, promptPersona(tipo), env, fetchFn);
  return t === null ? null : normalizarPersona(t);
}
