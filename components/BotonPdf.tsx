import Link from "next/link";
import { Icono } from "./Iconos";

// Abre el informe formal (con logo, resumen y firma) en una pestaña nueva, listo para guardarlo en PDF.
export default function BotonPdf({ tipo }: { tipo: "flota" | "trabajadores" }) {
  return (
    <Link href={`/informe/${tipo}`} target="_blank" className="btn ghost lv-btn" title="Informe formal en PDF">
      <Icono name="descargar" size={16} /> PDF
    </Link>
  );
}
