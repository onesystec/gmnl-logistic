"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Resumen = { total: number; enlazados: number; yaVinculados: number; porRevisar: number; error?: string };

// Importar la lista de una app (archivo o API de Trasporti) para enlazar lo que ya existe allí con las fichas del hub.
export default function EnlazarApp() {
  const router = useRouter();
  const [app, setApp] = useState<"trasporti" | "farmacia">("trasporti");
  const [entidad, setEntidad] = useState<"trabajador" | "vehiculo">("trabajador");
  const [archivo, setArchivo] = useState<File | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [r, setR] = useState<Resumen | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function enviar(origen: "archivo" | "api") {
    setOcupado(true); setError(null); setR(null);
    try {
      const fd = new FormData();
      fd.set("app", app); fd.set("entidad", entidad); fd.set("origen", origen);
      if (origen === "archivo" && archivo) fd.set("archivo", archivo);
      const res = await fetch("/api/vinculos/importar", { method: "POST", body: fd });
      const j = (await res.json().catch(() => ({}))) as Resumen;
      if (!res.ok) { setError(j.error ?? "No se pudo completar."); return; }
      setR(j); router.refresh();
    } catch { setError("No se pudo conectar. Inténtalo de nuevo."); } finally { setOcupado(false); }
  }

  return (
    <section className="card" style={{ display: "grid", gap: 10 }}>
      <strong>Traer lo que ya existe en una app</strong>
      <p className="muted" style={{ margin: 0 }}>Se compara con las fichas del hub por correo o codice fiscale (personas) o por placa (vehículos). Lo claro se enlaza solo; el resto queda «Por revisar». No se crea ni se duplica nada sin que lo decidas.</p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <label>App<select value={app} onChange={(e) => setApp(e.target.value as "trasporti" | "farmacia")}><option value="trasporti">Trasporti</option><option value="farmacia">Farmacia</option></select></label>
        <label>Qué<select value={entidad} onChange={(e) => setEntidad(e.target.value as "trabajador" | "vehiculo")}><option value="trabajador">Personas</option><option value="vehiculo">Vehículos</option></select></label>
      </div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
        <input type="file" accept=".xlsx,.csv" aria-label="Archivo con la lista de la app" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} />
        <button type="button" disabled={ocupado || !archivo} onClick={() => void enviar("archivo")}>{ocupado ? "Enlazando…" : "Enlazar desde el archivo"}</button>
        {app === "trasporti" && <button type="button" className="ghost" disabled={ocupado} onClick={() => void enviar("api")}>Traer de Trasporti (conexión)</button>}
      </div>
      {error && <p className="err" role="alert" style={{ margin: 0 }}>{error}</p>}
      {r && <p className="ok" role="status" style={{ margin: 0 }}>{r.total} leídos: {r.enlazados} enlazados solos, {r.yaVinculados} ya estaban enlazados, {r.porRevisar} por revisar.</p>}
    </section>
  );
}
