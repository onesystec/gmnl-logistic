"use client";

import { useEffect } from "react";

// Abre el cuadro de imprimir al cargar el informe (y con el botón), para guardarlo como PDF.
export default function BotonImprimir() {
  useEffect(() => { const t = setTimeout(() => window.print(), 600); return () => clearTimeout(t); }, []);
  return <button type="button" onClick={() => window.print()}>Imprimir o guardar PDF</button>;
}
