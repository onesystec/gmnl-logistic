"use client";

import { useEffect } from "react";

// Evita el doble envío y da respuesta al pulsar: al enviar un formulario, los botones pasan a "Guardando…" y se desactivan.
// Se hace un instante después del envío, para no perder el valor del botón pulsado (por ejemplo, la acción).
export default function FormGuard() {
  useEffect(() => {
    const alEnviar = (e: Event) => {
      const form = e.target as HTMLFormElement | null;
      if (!form || form.tagName !== "FORM" || form.dataset.guardado === "1") return;
      if (e.defaultPrevented) return;
      form.dataset.guardado = "1";
      window.setTimeout(() => {
        form.querySelectorAll<HTMLButtonElement>('button[type="submit"], button:not([type])').forEach((b) => {
          b.disabled = true;
          b.classList.add("enviando");
        });
      }, 0);
      // Si el envío no llega a salir (por ejemplo, el navegador lo cancela), se vuelve a habilitar a los 15 s.
      window.setTimeout(() => {
        delete form.dataset.guardado;
        form.querySelectorAll<HTMLButtonElement>("button.enviando").forEach((b) => { b.disabled = false; b.classList.remove("enviando"); });
      }, 15_000);
    };
    document.addEventListener("submit", alEnviar);
    // Al volver con el botón "atrás" desde la caché, los formularios quedan como nuevos.
    const alMostrar = (ev: PageTransitionEvent) => {
      if (!ev.persisted) return;
      document.querySelectorAll<HTMLFormElement>("form[data-guardado]").forEach((f) => delete f.dataset.guardado);
      document.querySelectorAll<HTMLButtonElement>("button.enviando").forEach((b) => { b.disabled = false; b.classList.remove("enviando"); });
    };
    window.addEventListener("pageshow", alMostrar);
    return () => {
      document.removeEventListener("submit", alEnviar);
      window.removeEventListener("pageshow", alMostrar);
    };
  }, []);
  return null;
}
