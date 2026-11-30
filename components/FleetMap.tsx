"use client";

import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

type Pos = {
  targa: string; lat: number; lng: number; speed: number | null; speedUnit: string | null;
  ignition: boolean; updatedAt: string | null; provider: string; stale: boolean;
};
type Payload = { positions: Pos[]; errors: { provider: string; message: string }[]; generatedAt: string };

const REFRESH_MS = 30_000;
const fmt = (iso: string | null) => (iso ? new Date(iso).toLocaleTimeString("it-IT", { hour: "2-digit", minute: "2-digit" }) : "—");

export default function FleetMap() {
  const mapEl = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef<Map<string, L.CircleMarker>>(new Map());
  const [data, setData] = useState<Payload | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!mapEl.current || map.current) return;
    map.current = L.map(mapEl.current).setView([45.4955, 9.3262], 9); // Pioltello
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "© OpenStreetMap",
      maxZoom: 18,
    }).addTo(map.current);
    return () => { map.current?.remove(); map.current = null; markers.current.clear(); };
  }, []);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      try {
        const res = await fetch("/api/gps/positions", { cache: "no-store" });
        if (res.status === 401) { window.location.href = "/login"; return; }
        if (!res.ok) throw new Error(String(res.status));
        const json = (await res.json()) as Payload;
        if (alive) { setData(json); setFailed(false); }
      } catch {
        if (alive) setFailed(true);
      }
    };
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => { alive = false; clearInterval(id); };
  }, []);

  useEffect(() => {
    if (!map.current || !data) return;
    const seen = new Set<string>();
    for (const p of data.positions) {
      seen.add(p.targa);
      const css = getComputedStyle(document.documentElement);
      const v = (n: string, f: string) => css.getPropertyValue(n).trim() || f;
      const color = p.stale ? v("--warn", "#8a5a00") : p.ignition ? v("--ok", "#15803d") : v("--muted", "#4a5c70");
      let m = markers.current.get(p.targa);
      if (!m) {
        m = L.circleMarker([p.lat, p.lng], { radius: 9, weight: 2, fillOpacity: 0.85 }).addTo(map.current);
        markers.current.set(p.targa, m);
      }
      m.setLatLng([p.lat, p.lng]).setStyle({ color, fillColor: color });
      m.bindTooltip(`${p.targa} · ${p.speed ?? 0} ${p.speedUnit ?? ""}`);
    }
    for (const [t, m] of markers.current) if (!seen.has(t)) { m.remove(); markers.current.delete(t); }
    if (data.positions.length && markers.current.size === data.positions.length && !map.current.getBounds().isValid()) {
      map.current.fitBounds(L.latLngBounds(data.positions.map((p) => [p.lat, p.lng] as [number, number])), { padding: [40, 40] });
    }
  }, [data]);

  const fit = () => {
    if (map.current && data?.positions.length)
      map.current.fitBounds(L.latLngBounds(data.positions.map((p) => [p.lat, p.lng] as [number, number])), { padding: [40, 40] });
  };

  return (
    <>
      {failed && <div className="banner bad" role="alert">No se pudo actualizar. Se reintenta cada 30 segundos.</div>}
      {data?.errors.map((e) => (
        <div className="banner warn" key={e.provider}>Proveedor {e.provider} sin respuesta: {e.message}</div>
      ))}
      <div className="layout">
        <div className="map" ref={mapEl} />
        <aside className="list" aria-label="Vehículos">
          <div className="row"><button className="ghost" onClick={fit}>Ver toda la flota</button></div>
          {data && data.positions.length === 0 && <div className="row muted">No hay posiciones disponibles todavía.</div>}
          {data?.positions.map((p) => (
            <div className="row" key={p.targa} onClick={() => map.current?.setView([p.lat, p.lng], 14)}>
              <span><b>{p.targa}</b> {p.stale ? <span className="pill warn">sin señal</span> : p.ignition ? <span className="pill ok">en marcha</span> : <span className="pill muted">parado</span>}</span>
              <span className="muted">{p.speed ?? 0} {p.speedUnit ?? ""} · {fmt(p.updatedAt)} · {p.provider}</span>
            </div>
          ))}
        </aside>
      </div>
    </>
  );
}
