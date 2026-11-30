"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icono } from "./Iconos";

type Props = {
  accion: string; id: number; tipo?: string;
  etiqueta: string; mensaje: string; // mensaje de confirmación («Esto no se puede deshacer»…)
  escribir?: string; // si se indica, hay que escribir este texto (placa, nombre) para confirmar
  volver?: string; // adónde ir tras borrar (si no, se recarga la página)
  peligro?: boolean; discreto?: boolean;
};

// Botón de eliminar con confirmación clara. Pide escribir la placa/nombre cuando lo que se borra no tiene vuelta atrás.
export default function BotonBorrar({ accion, id, tipo, etiqueta, mensaje, escribir, volver, peligro, discreto }: Props) {
  const router = useRouter();
  const [ocupado, setOcupado] = useState(false);

  async function pulsar(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm(mensaje)) return;
    let confirmacion: string | undefined;
    if (escribir) {
      const t = window.prompt(`Para confirmar, escribe: ${escribir}`);
      if (t === null) return;
      confirmacion = t;
    }
    setOcupado(true);
    try {
      const r = await fetch("/api/eliminar", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ accion, id, tipo, confirmacion }) });
      const j = (await r.json().catch(() => ({}))) as { resumen?: string; error?: string };
      if (!r.ok) { window.alert(j.error ?? "No se pudo completar."); return; }
      if (volver) router.push(volver); else router.refresh();
    } catch {
      window.alert("No se pudo conectar. Inténtalo de nuevo.");
    } finally {
      setOcupado(false);
    }
  }

  return (
    <button type="button" className={peligro ? "danger" : "ghost"} disabled={ocupado} onClick={pulsar} style={discreto ? { fontSize: 12, padding: "2px 8px" } : undefined}>
      {ocupado ? "…" : etiqueta.startsWith("🗑") ? <><Icono name="papelera" size={14} /> {etiqueta.replace(/^🗑\s*/, "")}</> : etiqueta}
    </button>
  );
}
