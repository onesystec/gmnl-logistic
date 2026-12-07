"use client";
import { useEffect, useRef, useState } from "react";

const oscuroAhora = () => {
  const h = document.documentElement.getAttribute("data-modo");
  return h === "oscuro" || (h !== "claro" && window.matchMedia("(prefers-color-scheme: dark)").matches);
};

// Otra app integrada en GMNL (Finanzas, Farmacia…): sin marco, a toda la altura disponible y con el mismo modo
// día/noche que GMNL. Si se cambia el modo en GMNL, se le avisa a la app al momento (sin recargarla).
export default function VistaApp({ url, titulo }: { url: string; titulo: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [alto, setAlto] = useState<number>(700);

  useEffect(() => {
    setSrc(`${url}&modo=${oscuroAhora() ? "oscuro" : "claro"}`);
    const medir = () => {
      const top = ref.current?.getBoundingClientRect().top ?? 0;
      setAlto(Math.max(480, Math.floor(window.innerHeight - top)));
    };
    medir();
    window.addEventListener("resize", medir);

    let origen = "*";
    try { origen = new URL(url).origin; } catch { /* sin origen válido no se avisa */ }
    // Dos formatos: el de GMNL (Finanzas, Farmacia) y el de OneSystec, que ya entiende ONE DRIVER Express.
    const avisar = () => {
      if (origen === "*") return;
      const w = ref.current?.contentWindow;
      const oscuro = oscuroAhora();
      w?.postMessage({ tipo: "gmnl-modo", modo: oscuro ? "oscuro" : "claro" }, origen);
      w?.postMessage({ source: "onesystec", type: "theme", value: oscuro ? "dark" : "light" }, origen);
    };
    // Express avisa cuando ya escucha ("ready") para recibir el tema.
    const alMensaje = (e: MessageEvent) => {
      if (e.origin !== origen || e.source !== ref.current?.contentWindow) return;
      const d = e.data as { source?: string; type?: string } | null;
      if (d?.source === "gamonal-driver" && d.type === "ready") avisar();
    };
    window.addEventListener("message", alMensaje);
    const obs = new MutationObserver(avisar);
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ["data-modo"] });
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", avisar);
    return () => { window.removeEventListener("resize", medir); window.removeEventListener("message", alMensaje); obs.disconnect(); mq.removeEventListener("change", avisar); };
  }, [url]);

  return (
    <iframe
      ref={ref}
      src={src ?? undefined}
      title={titulo}
      style={{ display: "block", width: "100%", height: alto, border: 0, background: "transparent" }}
      referrerPolicy="no-referrer"
    />
  );
}
