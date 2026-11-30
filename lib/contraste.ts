// Contraste de color (WCAG) y mezcla en sRGB como color-mix(in srgb, …). Sirve para comprobar que los temas se leen bien.
export type RGB = [number, number, number];
export const hexA = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
// mezclar(a, 88, b) = a al 88 % y b al resto, igual que color-mix(in srgb, a 88%, b).
export const mezclar = (a: RGB, pct: number, b: RGB): RGB => a.map((v, i) => v * (pct / 100) + b[i] * (1 - pct / 100)) as RGB;
const lin = (c: number) => { const s = c / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
export const luminancia = ([r, g, b]: RGB) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
export const contraste = (a: RGB, b: RGB) => { const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
