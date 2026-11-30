"use client";

import { useRef, useState } from "react";

const SIZE = 128;

// Elige una imagen, la recorta al centro y la reduce a una miniatura cuadrada de 128 px (JPEG) antes de enviarla.
export default function AvatarPicker({ actual, iniciales }: { actual: string | null; iniciales: string }) {
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);

  function elegir(file: File | undefined) {
    setError(null);
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Elige una imagen (JPG, PNG o WEBP).");
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      const lado = Math.min(img.width, img.height);
      const canvas = document.createElement("canvas");
      canvas.width = SIZE;
      canvas.height = SIZE;
      const ctx = canvas.getContext("2d");
      if (!ctx) { setError("No se pudo procesar la imagen."); return; }
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, SIZE, SIZE);
      ctx.drawImage(img, (img.width - lado) / 2, (img.height - lado) / 2, lado, lado, 0, 0, SIZE, SIZE);
      setPreview(canvas.toDataURL("image/jpeg", 0.82));
      URL.revokeObjectURL(url);
    };
    img.onerror = () => { setError("No se pudo leer esa imagen."); URL.revokeObjectURL(url); };
    img.src = url;
  }

  const mostrada = preview ?? actual;
  return (
    <div style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
      {mostrada ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={mostrada} width={96} height={96} alt="Tu foto" style={{ borderRadius: "50%", objectFit: "cover" }} />
      ) : (
        <span aria-hidden="true" style={{ width: 96, height: 96, borderRadius: "50%", background: "var(--accent)", color: "#fff", display: "grid", placeItems: "center", fontSize: 32, fontWeight: 700 }}>
          {iniciales}
        </span>
      )}
      <div style={{ display: "grid", gap: 8 }}>
        <input ref={input} type="file" accept="image/*" onChange={(e) => elegir(e.target.files?.[0])} aria-label="Elegir foto" />
        {error && <p className="err" role="alert" style={{ margin: 0 }}>{error}</p>}
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <form method="post" action="/api/cuenta">
            <input type="hidden" name="accion" value="avatar" />
            <input type="hidden" name="avatar" value={preview ?? ""} />
            <button type="submit" disabled={!preview}>Guardar foto</button>
          </form>
          {actual && (
            <form method="post" action="/api/cuenta">
              <input type="hidden" name="accion" value="quitar_avatar" />
              <button className="ghost" type="submit">Quitar foto</button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
