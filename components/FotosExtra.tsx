"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Icono } from "./Iconos";
import VisorDocumento from "./VisorDocumento";
import { comprimirImagen, leerComoDataUrl } from "./imagen";

type Foto = { id: number; etiqueta: string; esPdf: boolean };
type Props = { entidad: "trabajador" | "vehiculo"; ownerId: number; tipo: string; titulo: string; fotos: Foto[]; puedeSubir: boolean; puedeQuitar: boolean; hayPrincipal: boolean };

// Fotos adicionales de un documento: el reverso o las páginas que hagan falta. La principal (anverso) se sube con el formulario.
export default function FotosExtra(p: Props) {
  const router = useRouter();
  const camara = useRef<HTMLInputElement>(null);
  const galeria = useRef<HTMLInputElement>(null);
  const [etiqueta, setEtiqueta] = useState(p.fotos.some((f) => f.etiqueta === "Reverso") ? "Otra página" : "Reverso");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");

  async function subir(f: File | undefined) {
    if (!f) return;
    setError(""); setOcupado(true);
    try {
      let archivo: string;
      let miniatura = "";
      if (f.type === "application/pdf") {
        archivo = await leerComoDataUrl(f);
        if (archivo.length > 850_000) throw new Error("El PDF pesa demasiado (máximo unos 600 KB). Sube una foto.");
      } else {
        archivo = await comprimirImagen(f, 1600, 0.72);
        if (archivo.length > 850_000) archivo = await comprimirImagen(f, 1100, 0.6);
        miniatura = await comprimirImagen(f, 240, 0.6).catch(() => "");
      }
      const res = await fetch("/api/doc-fotos", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ entidad: p.entidad, ownerId: p.ownerId, tipo: p.tipo, etiqueta, archivo, miniatura }) });
      const j = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(j.error ?? "No se pudo guardar.");
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudo guardar.");
    } finally {
      setOcupado(false);
    }
  }

  async function quitar(f: Foto) {
    if (!window.confirm(`¿Quitar la foto «${f.etiqueta}» de ${p.titulo}? Esto no se puede deshacer.`)) return;
    setOcupado(true);
    const res = await fetch(`/api/doc-fotos?id=${f.id}`, { method: "DELETE" });
    setOcupado(false);
    if (res.ok) router.refresh(); else setError("No se pudo quitar.");
  }

  if (!p.fotos.length && !p.puedeSubir) return null;
  return (
    <div className="fotos-extra">
      {p.fotos.map((f) => (
        <div key={f.id} className="foto-extra">
          <VisorDocumento src={`/api/doc-fotos/${f.id}`} esPdf={f.esPdf} tieneMiniatura={!f.esPdf} titulo={`${p.titulo} (${f.etiqueta})`} />
          <span className="foto-extra-pie">
            {f.etiqueta}
            {p.puedeQuitar && <button type="button" className="ghost foto-quitar" disabled={ocupado} onClick={() => void quitar(f)} aria-label={`Quitar ${f.etiqueta}`} title="Quitar"><Icono name="papelera" size={14} /></button>}
          </span>
        </div>
      ))}
      {p.puedeSubir && (
        <div className="foto-anadir">
          <select value={etiqueta} onChange={(e) => setEtiqueta(e.target.value)} aria-label="Qué foto es">
            <option>Reverso</option>
            <option>Anverso</option>
            <option>Otra página</option>
          </select>
          <div style={{ display: "flex", gap: 4 }}>
            <button type="button" className="ghost lv-btn" disabled={ocupado} onClick={() => camara.current?.click()} title="Tomar foto"><Icono name="camara" size={15} /></button>
            <button type="button" className="ghost lv-btn" disabled={ocupado} onClick={() => galeria.current?.click()} title="Elegir de la galería o PDF"><Icono name="galeria" size={15} /> {ocupado ? "Subiendo…" : "Añadir foto"}</button>
          </div>
          {!p.hayPrincipal && <small className="muted">Sube primero la foto principal en el formulario.</small>}
          {error && <small className="err">{error}</small>}
          <input ref={camara} type="file" accept="image/*" capture="environment" hidden onChange={(e) => { void subir(e.target.files?.[0]); e.target.value = ""; }} />
          <input ref={galeria} type="file" accept="image/*,.pdf" hidden onChange={(e) => { void subir(e.target.files?.[0]); e.target.value = ""; }} />
        </div>
      )}
    </div>
  );
}
