import Link from "next/link";
import { Icono } from "./Iconos";

// Un solo botón «Importar» con sus opciones (Excel o AppSheet).
export default function MenuImportar({ excel }: { excel: string }) {
  return (
    <details className="menu-importar">
      <summary className="btn ghost lv-btn"><Icono name="subir" size={16} /> Importar ▾</summary>
      <div className="menu-importar-lista">
        <Link href={excel}><strong>Desde Excel</strong><small>Crear o actualizar con una hoja .xlsx</small></Link>
        <Link href="/trabajadores/importar-appsheet"><strong>Desde AppSheet</strong><small>Completar fotos, datos y documentos</small></Link>
      </div>
    </details>
  );
}
