"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Icono } from "./Iconos";

// Campana de avisos: cuántos cambios nuevos hicieron las apps desde la última vez que se miró /actividad.
export default function Campana() {
  const [nuevos, setNuevos] = useState(0);

  useEffect(() => {
    let vivo = true;
    const cargar = () =>
      fetch("/api/actividad/resumen", { cache: "no-store" })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => { if (vivo && j) setNuevos(Number(j.nuevos) || 0); })
        .catch(() => undefined);
    cargar();
    const t = setInterval(cargar, 60_000);
    return () => { vivo = false; clearInterval(t); };
  }, []);

  return (
    <Link href="/actividad" className="campana" aria-label={nuevos > 0 ? `Actividad: ${nuevos} avisos nuevos` : "Actividad: sin avisos nuevos"}>
      <Icono name="campana" size={20} />
      {nuevos > 0 && <span className="campana-n">{nuevos > 99 ? "99+" : nuevos}</span>}
    </Link>
  );
}
