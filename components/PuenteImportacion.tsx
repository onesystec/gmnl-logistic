"use client";

import { useEffect, useState } from "react";

type Item = { entidad: "persona" | "vehiculo"; id: number; tipo: "foto" | "doc"; docTipo?: string; vence?: string | null; nombre: string; driveId: string; etiqueta: string };
const COLA = "gmnl-puente-cola", ACTUAL = "gmnl-puente-actual", LOG = "gmnl-puente-log", PAUSA = "gmnl-puente-pausa";
const leer = <T,>(k: string, d: T): T => { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : d; } catch { return d; } };
const guardar = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* lleno */ } };

function cargarImagen(src: string): Promise<HTMLImageElement> {
  return new Promise((ok, mal) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => mal(new Error("imagen no válida")); i.src = src; });
}
function jpeg(img: HTMLImageElement, max: number, q: number): string {
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.max(1, Math.round(img.naturalWidth * k)); c.height = Math.max(1, Math.round(img.naturalHeight * k));
  const g = c.getContext("2d")!; g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", q);
}

async function guardarItem(it: Item, dataUrl: string): Promise<string> {
  const img = await cargarImagen(dataUrl);
  let body: unknown;
  if (it.tipo === "foto") {
    let f = jpeg(img, 600, 0.78);
    if (f.length > 240_000) f = jpeg(img, 420, 0.7);
    body = { entidad: it.entidad, id: it.id, campos: {}, foto: f, docs: [] };
  } else {
    let a = jpeg(img, 1600, 0.75);
    if (a.length > 850_000) a = jpeg(img, 1100, 0.65);
    const mini = jpeg(img, 240, 0.6);
    body = { entidad: it.entidad, id: it.id, docs: [{ tipo: it.docTipo, vence: it.vence ?? null, archivo: a, miniatura: mini, nombre: it.nombre }] };
  }
  const r = await fetch("/api/importar/appsheet", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const j = (await r.json().catch(() => ({}))) as { hecho?: string[]; error?: string };
  if (!r.ok) throw new Error(j.error ?? `error ${r.status}`);
  return j.hecho?.length ? j.hecho.join(", ") : "ya estaba (no se cambió)";
}

export default function PuenteImportacion() {
  const [estado, setEstado] = useState({ quedan: 0, log: [] as string[], pausa: false, trabajando: "" });
  const refrescar = (trabajando = "") => setEstado({ quedan: leer<Item[]>(COLA, []).length, log: leer<string[]>(LOG, []), pausa: leer(PAUSA, false), trabajando });

  const siguiente = () => {
    if (leer(PAUSA, false)) return refrescar();
    const cola = leer<Item[]>(COLA, []);
    const it = cola.shift();
    guardar(COLA, cola);
    if (!it) { localStorage.removeItem(ACTUAL); return refrescar(); }
    guardar(ACTUAL, it);
    refrescar(`Abriendo en Drive: ${it.etiqueta}…`);
    window.location.href = `https://drive.google.com/thumbnail?id=${encodeURIComponent(it.driveId)}&sz=w1600`;
  };

  useEffect(() => {
    (window as unknown as { __puente: unknown }).__puente = {
      cargar: (items: Item[]) => { guardar(COLA, [...leer<Item[]>(COLA, []), ...items]); refrescar(); return leer<Item[]>(COLA, []).length; },
      empezar: () => { guardar(PAUSA, false); siguiente(); },
      pausar: () => { guardar(PAUSA, true); refrescar(); },
      estado: () => ({ quedan: leer<Item[]>(COLA, []).length, log: leer<string[]>(LOG, []) }),
      limpiar: () => { [COLA, ACTUAL, LOG, PAUSA].forEach((k) => localStorage.removeItem(k)); refrescar(); },
    };
    const h = window.location.hash;
    const it = leer<Item | null>(ACTUAL, null);
    if (!it || (!h.startsWith("#d=") && !h.startsWith("#e="))) { refrescar(); return; }
    history.replaceState(null, "", window.location.pathname);
    localStorage.removeItem(ACTUAL);
    (async () => {
      let linea: string;
      try {
        if (h.startsWith("#e=")) throw new Error(decodeURIComponent(h.slice(3)) || "Drive no dio la imagen");
        linea = `✓ ${it.etiqueta}: ${await guardarItem(it, h.slice(3))}`;
      } catch (e) {
        linea = `✗ ${it.etiqueta}: ${e instanceof Error ? e.message : "error"}`;
      }
      guardar(LOG, [...leer<string[]>(LOG, []), linea]);
      siguiente();
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <main style={{ maxWidth: 720, margin: "30px auto", padding: 16, display: "grid", gap: 12 }}>
      <h1>Importando fotos y documentos desde Drive</h1>
      <p className="muted" style={{ margin: 0 }}>Esta pestaña va y viene entre Drive y GMNL para pasar cada archivo. No la cierres mientras queden archivos.</p>
      <p style={{ margin: 0 }}><strong>Quedan {estado.quedan}</strong>{estado.trabajando ? ` · ${estado.trabajando}` : ""}{estado.pausa ? " · en pausa" : ""}</p>
      <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13, maxHeight: 420, overflow: "auto" }}>{[...estado.log].reverse().map((l, i) => <li key={i}>{l}</li>)}</ul>
    </main>
  );
}
