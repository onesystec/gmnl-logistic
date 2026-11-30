"use client";

import dynamic from "next/dynamic";

// Leaflet necesita `window`, así que el mapa solo se carga en el navegador.
const FleetMap = dynamic(() => import("./FleetMap"), {
  ssr: false,
  loading: () => <p className="banner muted">Cargando mapa…</p>,
});

export default function FleetMapLoader() {
  return <FleetMap />;
}
