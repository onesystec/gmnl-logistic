import { docEstado } from "./vehicles";

// Documentos de las personas (trabajadores). Datos sensibles: solo los ve la administración.
export type PersonaDocTipo = "carta_identita" | "codice_fiscale" | "tessera_sanitaria" | "permesso_soggiorno" | "pasaporte" | "patente" | "patente_traduccion"
  | "contratto" | "unilav" | "permesso_trasporto" | "tredicesima" | "responsive" | "otro";
export const PERSONA_DOC_TIPOS: { tipo: PersonaDocTipo; nombre: string; corto: string; icono: string; sinVencimiento?: boolean }[] = [
  { tipo: "carta_identita", nombre: "Carta d'identità", corto: "Identità", icono: "🪪" },
  { tipo: "codice_fiscale", nombre: "Codice fiscale", corto: "C. fiscale", icono: "🧾", sinVencimiento: true },
  { tipo: "tessera_sanitaria", nombre: "Tessera sanitaria", corto: "T. sanitaria", icono: "🏥" },
  { tipo: "permesso_soggiorno", nombre: "Permesso di soggiorno", corto: "Permesso", icono: "📋" },
  { tipo: "pasaporte", nombre: "Pasaporte", corto: "Pasaporte", icono: "🛂" },
  { tipo: "patente", nombre: "Patente de conducir (italiana o extranjera)", corto: "Patente", icono: "🚗" },
  { tipo: "patente_traduccion", nombre: "Patente extranjera: traducción italiana", corto: "Traducción", icono: "🔤" },
  // Documentos de la empresa (los carga la oficina). Llegaron de ONE DRIVER Express; ahora viven aquí.
  { tipo: "contratto", nombre: "Contratto di lavoro", corto: "Contratto", icono: "📝", sinVencimiento: true },
  { tipo: "unilav", nombre: "UNILAV", corto: "UNILAV", icono: "🗂️", sinVencimiento: true },
  { tipo: "permesso_trasporto", nombre: "Permesso di trasporto", corto: "P. trasporto", icono: "🚚" },
  { tipo: "tredicesima", nombre: "Tredicesima / Quattordicesima", corto: "13ª/14ª", icono: "💶", sinVencimiento: true },
  { tipo: "responsive", nombre: "Responsive (consegna dotazioni)", corto: "Responsive", icono: "✍️", sinVencimiento: true },
  { tipo: "otro", nombre: "Otro documento", corto: "Otro", icono: "📎" },
];
export const isPersonaDocTipo = (s: string): s is PersonaDocTipo => PERSONA_DOC_TIPOS.some((d) => d.tipo === s);
export const personaDocInfo = (t: PersonaDocTipo) => PERSONA_DOC_TIPOS.find((d) => d.tipo === t)!;

export type ChipPersona = { tipo: PersonaDocTipo; clase: "veh-ok" | "veh-mal" | "veh-aviso"; texto: string; titulo: string };

// Un chip por documento básico para la tarjeta del trabajador. Verde: subido y vigente. Rojo: falta. Ámbar: vence en 30 días, vencido o sin fecha.
// Los básicos son identidad, codice fiscale, tessera sanitaria, permesso y patente; el resto (pasaporte, traducción, documentos de la empresa, «otro») solo salen si existen.
export function chipsPersona(docs: { tipo: PersonaDocTipo; vence: string | null }[], now = new Date()): ChipPersona[] {
  const por = new Map(docs.map((d) => [d.tipo, d]));
  const basicos: PersonaDocTipo[] = ["carta_identita", "codice_fiscale", "tessera_sanitaria", "permesso_soggiorno", "patente"];
  const tipos = [...basicos, ...PERSONA_DOC_TIPOS.map((d) => d.tipo).filter((t) => !basicos.includes(t) && por.has(t))];
  return tipos.map((tipo) => {
    const info = personaDocInfo(tipo);
    const d = por.get(tipo);
    if (!d) return { tipo, clase: "veh-mal", texto: `${info.corto}: falta`, titulo: `${info.nombre}: no está subido` };
    if (!d.vence && info.sinVencimiento) return { tipo, clase: "veh-ok", texto: `${info.corto} ✓`, titulo: `${info.nombre}: subido (sin vencimiento)` };
    const e = docEstado(d.vence, now);
    if (e.estado === "vencido") return { tipo, clase: "veh-aviso", texto: `${info.corto}: vencido`, titulo: `${info.nombre}: vencido hace ${Math.abs(e.dias ?? 0)} día(s)` };
    if (e.estado === "por_vencer") return { tipo, clase: "veh-aviso", texto: `${info.corto}: ${e.dias === 0 ? "vence hoy" : `${e.dias} d`}`, titulo: `${info.nombre}: vence en ${e.dias} día(s)` };
    if (e.estado === "sin_fecha") return { tipo, clase: "veh-aviso", texto: `${info.corto}: sin fecha`, titulo: `${info.nombre}: subido pero sin fecha de vencimiento` };
    return { tipo, clase: "veh-ok", texto: `${info.corto} ✓`, titulo: `${info.nombre}: vigente hasta ${d.vence}` };
  });
}
