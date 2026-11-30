"use client";

import { useRef, useState } from "react";
import { Icono } from "./Iconos";
import { comprimirImagen } from "./imagen";

// Botón <><Icono name="camara" size={16} /> Cambiar foto</>: elige o toma una foto, la reduce en el navegador y la guarda en la ficha.
export default function FotoTrabajador({ id }: { id: number }) {
  const ref = useRef<HTMLInputElement>(null);
  const [estado, setEstado] = useState<"" | "guardando" | "error">("");

  async function elegir(f: File | undefined) {
    if (!f) return;
    setEstado("guardando");
    try {
      let foto = await comprimirImagen(f, 640, 0.8);
      if (foto.length > 240_000) foto = await comprimirImagen(f, 480, 0.6);
      const fd = new FormData();
      fd.set("accion", "foto"); fd.set("id", String(id)); fd.set("foto", foto);
      const r = await fetch("/api/trabajadores", { method: "POST", body: fd, redirect: "manual" });
      if (r.status >= 400 && r.type !== "opaqueredirect") throw new Error("falló");
      window.location.href = `/trabajadores/${id}?m=foto_ok`;
    } catch {
      setEstado("error");
    }
  }

  return (
    <>
      <button type="button" className="ghost" disabled={estado === "guardando"} onClick={() => ref.current?.click()}>
        {estado === "guardando" ? "Guardando…" : <><Icono name="camara" size={16} /> Cambiar foto</>}
      </button>
      {estado === "error" && <span className="err" role="alert">No se pudo guardar la foto.</span>}
      <input ref={ref} type="file" accept="image/*" hidden onChange={(e) => { void elegir(e.target.files?.[0]); e.target.value = ""; }} />
    </>
  );
}
