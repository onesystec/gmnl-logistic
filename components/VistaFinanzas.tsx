"use client";
import { useEffect, useRef, useState } from "react";

// Gamonal Finanzas integrada en GMNL: sin marco, a toda la altura disponible y con el mismo modo (claro/oscuro) que GMNL.
export default function VistaFinanzas({ url }: { url: string }) {
  const ref = useRef<HTMLIFrameElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [alto, setAlto] = useState<number>(700);

  useEffect(() => {
    const h = document.documentElement.getAttribute("data-modo");
    const oscuro = h === "oscuro" || (h !== "claro" && window.matchMedia("(prefers-color-scheme: dark)").matches);
    setSrc(`${url}&modo=${oscuro ? "oscuro" : "claro"}`);
    const medir = () => {
      const top = ref.current?.getBoundingClientRect().top ?? 0;
      setAlto(Math.max(480, Math.floor(window.innerHeight - top)));
    };
    medir();
    window.addEventListener("resize", medir);
    return () => window.removeEventListener("resize", medir);
  }, [url]);

  return (
    <iframe
      ref={ref}
      src={src ?? undefined}
      title="Finanzas · Gamonal Trasporti SRL (solo lectura)"
      style={{ display: "block", width: "100%", height: alto, border: 0, background: "transparent" }}
      referrerPolicy="no-referrer"
    />
  );
}
