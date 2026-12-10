import Link from "next/link";
import { Icono } from "./Iconos";

// Un solo botón «Importar» con sus opciones (Excel, AppSheet y, en Trabajadores, los choferes de Express).
export default function MenuImportar({ excel, trasporti }: { excel: string; trasporti?: "conectado" | "sin_conectar" }) {
  return (
    <details className="menu-importar">
      <summary className="btn ghost lv-btn"><Icono name="subir" size={16} /> Importar ▾</summary>
      <div className="menu-importar-lista">
        <Link href={excel}><strong>Desde Excel</strong><small>Crear o actualizar con una hoja .xlsx</small></Link>
        <Link href="/trabajadores/importar-appsheet"><strong>Desde AppSheet</strong><small>Completar fotos, datos y documentos</small></Link>
        {trasporti === "conectado" && (
          <form method="post" action="/api/trabajadores">
            <input type="hidden" name="accion" value="importar" />
            <button type="submit"><strong>Choferes de ONE DRIVER Express</strong><small>Nombre, teléfono, estado y vehículo (solo lee)</small></button>
          </form>
        )}
        {trasporti === "sin_conectar" && <span className="menu-importar-off"><strong>Choferes de Express</strong><small>Express no está conectado</small></span>}
      </div>
    </details>
  );
}
