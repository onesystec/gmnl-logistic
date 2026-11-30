// Fotos y documentos se guardan en la base de datos como "data URL" (el navegador los comprime antes de subirlos).
const RE = /^data:(image\/(?:jpeg|png|webp)|application\/pdf);base64,([A-Za-z0-9+/]+={0,2})$/;
export const MAX_FOTO = 250_000; // bytes de texto
export const MAX_DOC = 900_000;

export function validarDataUrl(s: string, max: number, permitePdf: boolean): string | null {
  if (s.length > max) return null;
  const m = RE.exec(s);
  if (!m || (!permitePdf && m[1] === "application/pdf")) return null;
  return s;
}

export function leerDataUrl(s: string): { mime: string; bytes: Buffer } | null {
  const m = RE.exec(s);
  return m ? { mime: m[1], bytes: Buffer.from(m[2], "base64") } : null;
}
