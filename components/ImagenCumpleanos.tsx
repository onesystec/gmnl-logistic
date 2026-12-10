"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Icono } from "./Iconos";

export type PersonaImagen = { id: number; nombre: string; dia: number; detalle: string; tieneFoto: boolean };

type Props = {
  mesTexto: string; // «diciembre 2026»
  mes: string; // «diciembre»
  archivo: string; // nombre del archivo sin extensión
  cumpleanos: PersonaImagen[];
};

const W = 1080;
const MES_CORTO = (m: string) => m.slice(0, 3).toUpperCase();

function cargar(src: string): Promise<HTMLImageElement | null> {
  return new Promise((ok) => {
    const img = new Image();
    const t = setTimeout(() => ok(null), 6000);
    img.onload = () => { clearTimeout(t); ok(img); };
    img.onerror = () => { clearTimeout(t); ok(null); };
    img.src = src;
  });
}

// Foto en círculo (centrada arriba, donde está la cara) o las iniciales si no hay foto.
function avatar(g: CanvasRenderingContext2D, img: HTMLImageElement | null, nombre: string, cx: number, cy: number, r: number, fuente: string) {
  g.save();
  g.beginPath(); g.arc(cx, cy, r + 4, 0, Math.PI * 2); g.fillStyle = "rgba(255,255,255,0.95)"; g.fill();
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
  if (img) {
    const lado = Math.min(img.naturalWidth, img.naturalHeight);
    g.drawImage(img, (img.naturalWidth - lado) / 2, Math.max(0, (img.naturalHeight - lado) * 0.22), lado, lado, cx - r, cy - r, r * 2, r * 2);
  } else {
    const gr = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    gr.addColorStop(0, "#38bdf8"); gr.addColorStop(1, "#1d5fa3");
    g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2);
    g.fillStyle = "#fff"; g.font = `800 ${Math.round(r * 0.78)}px ${fuente}`; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(nombre.split(/\s+/).slice(0, 2).map((p) => p[0] ?? "").join("").toUpperCase(), cx, cy + 2);
  }
  g.restore();
  g.textBaseline = "alphabetic";
}

function acortar(g: CanvasRenderingContext2D, t: string, max: number): string {
  if (g.measureText(t).width <= max) return t;
  let s = t;
  while (s.length > 3 && g.measureText(`${s}…`).width > max) s = s.slice(0, -1);
  return `${s.trimEnd()}…`;
}

// Parte un texto en líneas que caben en `max`.
function lineas(g: CanvasRenderingContext2D, t: string, max: number): string[] {
  const out: string[] = []; let linea = "";
  for (const p of t.split(" ")) {
    const prueba = linea ? `${linea} ${p}` : p;
    if (g.measureText(prueba).width > max && linea) { out.push(linea); linea = p; } else linea = prueba;
  }
  if (linea) out.push(linea);
  return out;
}

// Imagen para compartir (WhatsApp, redes) con los cumpleañeros del mes: título, una frase y la lista con fecha y foto.
export default function ImagenCumpleanos({ mesTexto, mes, archivo, cumpleanos }: Props) {
  const [ocupado, setOcupado] = useState(false);
  const [vista, setVista] = useState<string | null>(null);

  async function generar(descargar: boolean) {
    setOcupado(true);
    try {
      const fuente = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
      await document.fonts?.ready;
      const navidad = document.documentElement.getAttribute("data-tema") === "navidad";
      const n = cumpleanos.length;
      const dosCol = n > 7;
      const filaH = dosCol ? 128 : 140;
      const filas = dosCol ? Math.ceil(n / 2) : n;
      const cabecera = 620;
      const pie = 190;
      const H = Math.max(1350, cabecera + filas * filaH + pie);

      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      const g = c.getContext("2d");
      if (!g) throw new Error("sin canvas");

      // Fondo
      const fondo = g.createLinearGradient(0, 0, W * 0.4, H);
      fondo.addColorStop(0, "#0b2a4a"); fondo.addColorStop(0.6, "#0f3d6e"); fondo.addColorStop(1, navidad ? "#6b1424" : "#1d4f8f");
      g.fillStyle = fondo; g.fillRect(0, 0, W, H);
      const luz = (x: number, y: number, rad: number, color: string) => {
        const r = g.createRadialGradient(x, y, 0, x, y, rad);
        r.addColorStop(0, color); r.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = r; g.fillRect(0, 0, W, H);
      };
      luz(W, 0, 620, "rgba(56,189,248,0.32)");
      luz(0, H, 640, navidad ? "rgba(248,113,113,0.25)" : "rgba(244,114,182,0.22)");

      // Confeti (nieve en Navidad), solo arriba para no tapar la lista
      let semilla = 11;
      const azar = () => { semilla = (semilla * 9301 + 49297) % 233280; return semilla / 233280; };
      const colores = navidad ? ["#ffffff"] : ["#38bdf8", "#fcd34d", "#f472b6", "#86efac", "#c4b5fd"];
      for (let i = 0; i < 90; i++) {
        const x = azar() * W, y = azar() * 520;
        g.globalAlpha = 0.35 + azar() * 0.5; g.fillStyle = colores[i % colores.length];
        if (navidad) { g.beginPath(); g.arc(x, y, 1.5 + azar() * 3.5, 0, Math.PI * 2); g.fill(); }
        else { g.save(); g.translate(x, y); g.rotate(azar() * Math.PI); g.fillRect(-7, -2.5, 14, 5); g.restore(); }
      }
      g.globalAlpha = 1;

      // Globos a la derecha
      const globo = (x: number, y: number, r: number, color: string) => {
        g.strokeStyle = "rgba(255,255,255,0.5)"; g.lineWidth = 2;
        g.beginPath(); g.moveTo(x, y + r * 1.15); g.quadraticCurveTo(x - 14, y + r * 1.8, x + 6, y + r * 2.6); g.stroke();
        const gr = g.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.1, x, y, r * 1.2);
        gr.addColorStop(0, "rgba(255,255,255,0.85)"); gr.addColorStop(0.25, color); gr.addColorStop(1, color);
        g.fillStyle = gr; g.beginPath(); g.ellipse(x, y, r * 0.86, r, 0, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.moveTo(x - 7, y + r + 8); g.lineTo(x + 7, y + r + 8); g.lineTo(x, y + r - 2); g.fill();
      };
      globo(930, 250, 58, navidad ? "#dc2626" : "#f472b6");
      globo(1010, 330, 46, "#38bdf8");
      globo(860, 360, 40, navidad ? "#16a34a" : "#fcd34d");

      // Marca
      const logo = await cargar("/logo.png");
      if (logo) { g.save(); g.beginPath(); g.roundRect(64, 60, 80, 80, 18); g.fillStyle = "#fff"; g.fill(); g.clip(); g.drawImage(logo, 70, 66, 68, 68); g.restore(); }
      g.textAlign = "left"; g.textBaseline = "alphabetic";
      g.fillStyle = "#fff"; g.font = `800 26px ${fuente}`; g.fillText("GAMONAL TRASPORTI", 164, 96);
      g.fillStyle = "rgba(255,255,255,0.6)"; g.font = `500 20px ${fuente}`; g.fillText("Familia GMNL", 164, 126);

      // Título
      g.fillStyle = "#7dd3fc"; g.font = `700 34px ${fuente}`; g.fillText("🎂  ¡Feliz cumpleaños!", 64, 250);
      g.fillStyle = "#fff"; g.font = `900 104px ${fuente}`; g.fillText("Cumpleaños", 60, 356);
      const grad = g.createLinearGradient(60, 0, 620, 0);
      grad.addColorStop(0, "#f9a8d4"); grad.addColorStop(1, "#fcd34d");
      g.fillStyle = grad; g.font = `900 96px ${fuente}`; g.fillText(`de ${mes}`, 60, 452);

      // Frase
      g.font = `500 30px ${fuente}`; g.fillStyle = "rgba(255,255,255,0.88)";
      const frase = n === 1
        ? "Gracias por ser parte de este equipo. ¡Que disfrutes mucho tu mes de cumpleaños!"
        : "Gracias por ser parte de este equipo. ¡Que disfruten mucho su mes de cumpleaños!";
      lineas(g, frase, W - 128).forEach((l, i) => g.fillText(l, 64, 520 + i * 42));

      // Lista
      const fotos = await Promise.all(cumpleanos.map((p) => (p.tieneFoto ? cargar(`/api/trabajadores/${p.id}/foto`) : Promise.resolve(null))));
      const x0 = 64, ancho = W - 128, gap = 20;
      const colW = dosCol ? (ancho - gap) / 2 : ancho;
      cumpleanos.forEach((p, i) => {
        const col = dosCol ? i % 2 : 0;
        const fila = dosCol ? Math.floor(i / 2) : i;
        const x = x0 + col * (colW + gap), y = cabecera + fila * filaH;
        const h = filaH - 18;
        g.fillStyle = "rgba(255,255,255,0.1)"; g.strokeStyle = "rgba(255,255,255,0.16)"; g.lineWidth = 1.5;
        g.beginPath(); g.roundRect(x, y, colW, h, 26); g.fill(); g.stroke();
        // Fecha
        const fw = dosCol ? 78 : 92;
        const fg = g.createLinearGradient(x, y, x + fw, y + h);
        fg.addColorStop(0, "#f472b6"); fg.addColorStop(1, "#8b5cf6");
        g.fillStyle = fg; g.beginPath(); g.roundRect(x + 12, y + 12, fw, h - 24, 18); g.fill();
        g.fillStyle = "#fff"; g.textAlign = "center";
        g.font = `900 ${dosCol ? 38 : 44}px ${fuente}`; g.fillText(String(p.dia), x + 12 + fw / 2, y + h / 2 + 6);
        g.font = `700 ${dosCol ? 16 : 18}px ${fuente}`; g.fillText(MES_CORTO(mes), x + 12 + fw / 2, y + h / 2 + 32);
        // Foto o iniciales
        const r = dosCol ? 34 : 40;
        const ax = x + 12 + fw + 22 + r;
        avatar(g, fotos[i], p.nombre, ax, y + h / 2, r, fuente);
        // Nombre y puesto
        const tx = ax + r + 22, tmax = x + colW - tx - 18;
        g.textAlign = "left"; g.fillStyle = "#fff"; g.font = `800 ${dosCol ? 27 : 34}px ${fuente}`;
        g.fillText(acortar(g, p.nombre, tmax), tx, y + h / 2 + (p.detalle ? -2 : 12));
        if (p.detalle) { g.fillStyle = "#bae6fd"; g.font = `500 ${dosCol ? 19 : 22}px ${fuente}`; g.fillText(acortar(g, p.detalle, tmax), tx, y + h / 2 + 30); }
      });

      // Si son pocos, una torta grande en el espacio libre
      const libreDesde = cabecera + filas * filaH, libreHasta = H - pie;
      if (libreHasta - libreDesde > 280) {
        const tam = Math.min(260, libreHasta - libreDesde - 60);
        g.textAlign = "center"; g.textBaseline = "middle"; g.globalAlpha = 0.95; g.font = `${tam}px ${fuente}`;
        g.fillText(navidad ? "🎄🎂" : "🎂", W / 2, (libreDesde + libreHasta) / 2);
        g.globalAlpha = 1; g.textBaseline = "alphabetic";
      }

      // Pie
      g.textAlign = "center"; g.fillStyle = "rgba(255,255,255,0.92)"; g.font = `700 28px ${fuente}`;
      g.fillText("¡Felicidades de parte de toda la familia Gamonal Trasporti! 🎉", W / 2, H - 92);
      g.fillStyle = "rgba(255,255,255,0.5)"; g.font = `500 20px ${fuente}`; g.fillText(mesTexto, W / 2, H - 52);

      const url = c.toDataURL("image/png");
      if (descargar) {
        const a = document.createElement("a");
        a.href = url; a.download = `${archivo}.png`; a.click();
      } else setVista(url);
    } catch {
      window.alert("No se pudo crear la imagen. Inténtalo de nuevo.");
    } finally {
      setOcupado(false);
    }
  }

  const vacio = cumpleanos.length === 0;
  return (
    <>
      <button type="button" className="btn ghost" disabled={ocupado || vacio} onClick={() => void generar(false)} title={vacio ? "Nadie cumple años este mes" : "Ver la imagen antes de descargarla"}>
        <Icono name="galeria" size={16} /> Ver imagen
      </button>
      <button type="button" className="btn btn-nuevo" disabled={ocupado || vacio} onClick={() => void generar(true)}>
        <Icono name="descargar" size={16} /> {ocupado ? "Creando…" : "Descargar imagen"}
      </button>
      {vista && createPortal(
        <div className="fm-visor" role="dialog" aria-modal="true" aria-label="Imagen de cumpleaños" onClick={() => setVista(null)}>
          <figure onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={vista} alt={`Cumpleaños de ${mesTexto}`} />
            <figcaption>
              <strong>Cumpleaños de {mesTexto}</strong>
              <span style={{ display: "flex", gap: 8 }}>
                <a className="btn" href={vista} download={`${archivo}.png`}><Icono name="descargar" size={14} /> Descargar</a>
                <button type="button" className="ghost" onClick={() => setVista(null)}><Icono name="cerrar" size={14} /> Cerrar</button>
              </span>
            </figcaption>
          </figure>
        </div>,
        document.body,
      )}
    </>
  );
}
