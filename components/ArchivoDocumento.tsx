"use client";

import { useRef, useState } from "react";
import { comprimirImagen, leerComoDataUrl } from "./imagen";

// Dentro del formulario de un documento: 📷 cámara / 🖼️ galería o PDF. El archivo viaja en campos ocultos al pulsar Guardar.
export default function ArchivoDocumento() {
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const [data, setData] = useState("");
  const [nombre, setNombre] = useState("");
  const [error, setError] = useState("");

  async function elegir(f: File | undefined) {
    if (!f) return;
    setError("");
    try {
      let d: string;
      if (f.type === "application/pdf") {
        d = await leerComoDataUrl(f);
        if (d.length > 850_000) throw new Error("El PDF pesa demasiado (máximo unos 600 KB). Sube una foto del documento.");
      } else {
        d = await comprimirImagen(f, 1600, 0.72);
        if (d.length > 850_000) d = await comprimirImagen(f, 1100, 0.6);
        if (d.length > 850_000) throw new Error("La imagen sigue pesando demasiado.");
      }
      setData(d); setNombre(f.name.slice(0, 120));
    } catch (e) {
      setData(""); setNombre(""); setError(e instanceof Error ? e.message : "No se pudo leer el archivo");
    }
  }

  return (
    <div className="veh-doc-archivo" style={{ gridColumn: "1 / -1" }}>
      <span>Archivo (foto o PDF)</span>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <button type="button" className="ghost" onClick={() => camara.current?.click()}>📷 Tomar foto</button>
        <button type="button" className="ghost" onClick={() => galeria.current?.click()}>🖼️ Galería o PDF</button>
        {nombre && <span className="muted">Nuevo: {nombre} — se guarda al pulsar Guardar.</span>}
      </div>
      {error && <p className="err" role="alert" style={{ margin: 0 }}>{error}</p>}
      <input type="hidden" name="archivo" value={data} />
      <input type="hidden" name="nombre_original" value={nombre} />
      <input ref={camara} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void elegir(e.target.files?.[0]); e.target.value = ""; }} />
      <input ref={galeria} type="file" accept="image/*,.pdf" hidden onChange={(e) => { void elegir(e.target.files?.[0]); e.target.value = ""; }} />
    </div>
  );
}
