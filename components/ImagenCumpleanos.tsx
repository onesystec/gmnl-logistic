"use client";

import { useState } from "react";
import { createPortal } from "react-dom";
import { Icono } from "./Iconos";

export type PersonaImagen = { id: number; nombre: string; detalle: string; tieneFoto: boolean };

type Props = {
  mesTexto: string; // «diciembre 2026»
  archivo: string; // nombre del archivo sin extensión
  cumpleanos: PersonaImagen[];
  reconocimientos: (PersonaImagen & { titulo: string })[];
};

const W = 1080;

function cargar(src: string): Promise<HTMLImageElement | null> {
  return new Promise((ok) => {
    const img = new Image();
    const t = setTimeout(() => ok(null), 6000);
    img.onload = () => { clearTimeout(t); ok(img); };
    img.onerror = () => { clearTimeout(t); ok(null); };
    img.src = src;
  });
}

// Recorta la foto en círculo (centrada arriba, donde está la cara) o pone las iniciales.
function avatar(g: CanvasRenderingContext2D, img: HTMLImageElement | null, nombre: string, cx: number, cy: number, r: number, fuente: string) {
  g.save();
  g.beginPath(); g.arc(cx, cy, r + 6, 0, Math.PI * 2); g.fillStyle = "rgba(255,255,255,0.9)"; g.fill();
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
  if (img) {
    const lado = Math.min(img.naturalWidth, img.naturalHeight);
    const sx = (img.naturalWidth - lado) / 2;
    const sy = Math.max(0, (img.naturalHeight - lado) * 0.22);
    g.drawImage(img, sx, sy, lado, lado, cx - r, cy - r, r * 2, r * 2);
  } else {
    const gr = g.createLinearGradient(cx - r, cy - r, cx + r, cy + r);
    gr.addColorStop(0, "#38bdf8"); gr.addColorStop(1, "#1d5fa3");
    g.fillStyle = gr; g.fillRect(cx - r, cy - r, r * 2, r * 2);
    g.fillStyle = "#fff"; g.font = `700 ${Math.round(r * 0.8)}px ${fuente}`; g.textAlign = "center"; g.textBaseline = "middle";
    g.fillText(nombre.split(/\s+/).slice(0, 2).map((p) => p[0] ?? "").join("").toUpperCase(), cx, cy + 2);
  }
  g.restore();
}

// Texto que no pasa de un ancho (lo acorta con «…»).
function texto(g: CanvasRenderingContext2D, t: string, x: number, y: number, max: number) {
  let s = t;
  while (s.length > 3 && g.measureText(s).width > max) s = s.slice(0, -2);
  g.fillText(s === t ? t : `${s.trimEnd()}…`, x, y);
}

// Imagen para compartir (WhatsApp, redes) con los cumpleaños del mes y, si hay, los reconocimientos.
export default function ImagenCumpleanos({ mesTexto, archivo, cumpleanos, reconocimientos }: Props) {
  const [ocupado, setOcupado] = useState(false);
  const [vista, setVista] = useState<string | null>(null);

  async function generar(descargar: boolean) {
    setOcupado(true);
    try {
      const fuente = getComputedStyle(document.body).fontFamily || "system-ui, sans-serif";
      await document.fonts?.ready;
      const navidad = document.documentElement.getAttribute("data-tema") === "navidad";
      const n = cumpleanos.length;
      const cols = n <= 1 ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4;
      const filas = Math.max(1, Math.ceil(n / cols));
      const celdaH = cols <= 2 ? 330 : cols === 3 ? 300 : 250;
      const recH = reconocimientos.length ? 120 + reconocimientos.length * 120 : 0;
      const contenido = (n ? filas * celdaH : 0) + recH;
      const H = Math.max(1350, 430 + contenido + 150);
      const base = 410 + Math.max(0, (H - 430 - contenido - 150) / 2); // si hay pocos, el bloque va centrado

      const c = document.createElement("canvas");
      c.width = W; c.height = H;
      const g = c.getContext("2d");
      if (!g) throw new Error("sin canvas");

      // Fondo: azules de GMNL (con un toque rojo y nieve en Navidad).
      const fondo = g.createLinearGradient(0, 0, W, H);
      fondo.addColorStop(0, "#0b2a4a"); fondo.addColorStop(0.55, "#0f3d6e"); fondo.addColorStop(1, navidad ? "#7f1d2d" : "#1d5fa3");
      g.fillStyle = fondo; g.fillRect(0, 0, W, H);
      const brillo = g.createRadialGradient(W, 0, 0, W, 0, 700);
      brillo.addColorStop(0, "rgba(56,189,248,0.35)"); brillo.addColorStop(1, "rgba(56,189,248,0)");
      g.fillStyle = brillo; g.fillRect(0, 0, W, H);
      g.strokeStyle = "rgba(255,255,255,0.05)"; g.lineWidth = 1;
      for (let x = 0; x < W; x += 40) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
      for (let y = 0; y < H; y += 40) { g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }
      // Confeti (o nieve)
      let semilla = 7;
      const azar = () => { semilla = (semilla * 9301 + 49297) % 233280; return semilla / 233280; };
      const colores = navidad ? ["#ffffff"] : ["#38bdf8", "#fcd34d", "#f472b6", "#86efac", "#ffffff"];
      for (let i = 0; i < 70; i++) {
        g.fillStyle = colores[i % colores.length]; g.globalAlpha = navidad ? 0.5 + azar() * 0.4 : 0.55;
        const x = azar() * W, y = azar() * 320;
        if (navidad) { g.beginPath(); g.arc(x, y, 2 + azar() * 3, 0, Math.PI * 2); g.fill(); }
        else { g.save(); g.translate(x, y); g.rotate(azar() * Math.PI); g.fillRect(-6, -2, 12, 4); g.restore(); }
      }
      g.globalAlpha = 1;

      // Cabecera
      const logo = await cargar("/logo.png");
      if (logo) { g.save(); g.beginPath(); g.roundRect(60, 56, 84, 84, 18); g.fillStyle = "#fff"; g.fill(); g.clip(); g.drawImage(logo, 66, 62, 72, 72); g.restore(); }
      g.fillStyle = "rgba(255,255,255,0.85)"; g.textAlign = "left"; g.textBaseline = "alphabetic";
      g.font = `700 26px ${fuente}`; g.fillText("GAMONAL TRASPORTI", 164, 94);
      g.font = `500 20px ${fuente}`; g.fillStyle = "rgba(255,255,255,0.65)"; g.fillText("GMNL Logística", 164, 124);
      g.textAlign = "center"; g.fillStyle = "#fff";
      g.font = `800 82px ${fuente}`; g.fillText(n ? "¡Feliz cumpleaños!" : "Reconocimientos", W / 2, 272);
      g.font = `500 32px ${fuente}`; g.fillStyle = "#bae6fd";
      g.fillText(n ? `Celebramos a quienes cumplen años en ${mesTexto}` : `Reconocimientos de ${mesTexto}`, W / 2, 330);

      // Cumpleañeros
      const fotos = await Promise.all([...cumpleanos, ...reconocimientos].map((p) => (p.tieneFoto ? cargar(`/api/trabajadores/${p.id}/foto`) : Promise.resolve(null))));
      const r = cols <= 2 ? 105 : cols === 3 ? 92 : 74;
      const anchoCol = (W - 120) / cols;
      cumpleanos.forEach((p, i) => {
        const fila = Math.floor(i / cols), col = i % cols;
        const enFila = Math.min(cols, n - fila * cols);
        const x0 = 60 + (W - 120 - enFila * anchoCol) / 2 + col * anchoCol + anchoCol / 2;
        const y0 = base + fila * celdaH + r;
        avatar(g, fotos[i], p.nombre, x0, y0, r, fuente);
        g.fillStyle = "#fff"; g.textAlign = "center";
        g.font = `700 ${cols >= 4 ? 24 : 30}px ${fuente}`; texto(g, p.nombre, x0, y0 + r + 48, anchoCol - 20);
        g.font = `500 ${cols >= 4 ? 20 : 24}px ${fuente}`; g.fillStyle = "#7dd3fc"; texto(g, p.detalle, x0, y0 + r + 82, anchoCol - 20);
      });

      // Reconocimientos
      let y = base + (n ? filas * celdaH : 0) + 20;
      if (reconocimientos.length) {
        g.fillStyle = "rgba(255,255,255,0.08)";
        g.beginPath(); g.roundRect(60, y, W - 120, 70 + reconocimientos.length * 120, 28); g.fill();
        g.fillStyle = "#fcd34d"; g.textAlign = "left"; g.font = `800 34px ${fuente}`; g.fillText("★ Reconocimientos", 100, y + 56);
        reconocimientos.forEach((p, i) => {
          const yy = y + 90 + i * 120;
          avatar(g, fotos[n + i], p.nombre, 150, yy + 45, 45, fuente);
          g.textAlign = "left"; g.fillStyle = "#fff"; g.font = `700 30px ${fuente}`; texto(g, p.nombre, 220, yy + 36, W - 340);
          g.font = `500 24px ${fuente}`; g.fillStyle = "#bae6fd"; texto(g, `${p.titulo} · ${p.detalle}`, 220, yy + 74, W - 340);
        });
        y += 90 + reconocimientos.length * 120;
      }

      // Pie
      g.textAlign = "center"; g.fillStyle = "rgba(255,255,255,0.8)"; g.font = `500 26px ${fuente}`;
      g.fillText("Gracias por ser parte del equipo 💙", W / 2, H - 70);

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

  const vacio = cumpleanos.length === 0 && reconocimientos.length === 0;
  return (
    <>
      <button type="button" className="btn ghost" disabled={ocupado || vacio} onClick={() => void generar(false)} title={vacio ? "No hay cumpleaños ni reconocimientos este mes" : "Ver la imagen antes de descargarla"}>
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
