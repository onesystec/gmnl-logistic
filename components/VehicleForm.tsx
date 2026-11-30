import type { Vehicle } from "@/lib/vehiclesDb";

// Formulario de datos del vehículo (alta y edición). Se envía a /api/vehiculos.
export default function VehicleForm({ vehicle, targaInicial }: { vehicle?: Vehicle; targaInicial?: string }) {
  const v = vehicle;
  return (
    <form method="post" action="/api/vehiculos" className="veh-form">
      <input type="hidden" name="accion" value={v ? "editar" : "crear"} />
      {v && <input type="hidden" name="id" value={v.id} />}
      <label>Matrícula
        <input name="targa" defaultValue={v?.targa ?? targaInicial ?? ""} required maxLength={16} />
      </label>
      <label>Marca
        <input name="marca" defaultValue={v?.marca ?? ""} maxLength={60} placeholder="Fiat" />
      </label>
      <label>Modelo
        <input name="modelo" defaultValue={v?.modelo ?? ""} maxLength={60} placeholder="Ducato" />
      </label>
      <label>Año
        <input name="anio" defaultValue={v?.anio ?? ""} inputMode="numeric" pattern="[0-9]*" maxLength={4} />
      </label>
      <label>Tipo
        <input name="tipo" defaultValue={v?.tipo ?? ""} maxLength={40} placeholder="Furgón" />
      </label>
      <label>Combustible
        <input name="combustible" defaultValue={v?.combustible ?? ""} maxLength={40} placeholder="Diésel" />
      </label>
      <label>Chofer habitual
        <input name="chofer_habitual" defaultValue={v?.choferHabitual ?? ""} maxLength={80} />
      </label>
      <label>Titular (según libretto)
        <input name="titular" defaultValue={v?.titular ?? ""} maxLength={80} />
      </label>
      <label>Bastidor (VIN)
        <input name="vin" defaultValue={v?.vin ?? ""} maxLength={40} />
      </label>
      <label>Km registrados
        <input name="km_registrados" defaultValue={v?.kmRegistrados ?? ""} inputMode="numeric" pattern="[0-9]*" />
      </label>
      <label>Próximo service (km)
        <input name="proximo_service_km" defaultValue={v?.proximoServiceKm ?? ""} inputMode="numeric" pattern="[0-9]*" />
      </label>
      {v && (
        <label>Estado
          <select name="activo" defaultValue={v.activo ? "si" : "no"}>
            <option value="si">Activo</option>
            <option value="no">Inactivo</option>
          </select>
        </label>
      )}
      <label style={{ gridColumn: "1 / -1" }}>Notas
        <textarea name="notas" defaultValue={v?.notas ?? ""} rows={3} maxLength={1000} />
      </label>
      <div style={{ gridColumn: "1 / -1" }}>
        <button type="submit">{v ? "Guardar cambios" : "Crear vehículo"}</button>
      </div>
    </form>
  );
}
