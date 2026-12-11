import type { Vehicle } from "@/lib/vehiclesDb";
import { CATEGORIAS_CONSUMO, COMBUSTIBLES } from "@/lib/vehicles";

const ESTADOS = [["activo", "Activo"], ["en_mecanica", "En mecánica"], ["fuera_servicio", "Fuera de servicio"], ["prestamo", "En préstamo"], ["leasing", "Leasing"], ["baja", "De baja"], ["otro", "Otro estado"]];
const EMPRESAS = ["GAMONAL SRL", "INDIVIDUAL", "LEASING", "NATALIA", "PIAZZA"];

// Formulario de datos del vehículo (alta y edición), ordenado por bloques. Se envía a /api/vehiculos.
export default function VehicleForm({ vehicle, targaInicial }: { vehicle?: Vehicle; targaInicial?: string }) {
  const v = vehicle;
  return (
    <form method="post" action="/api/vehiculos" className="form-bloques">
      <input type="hidden" name="accion" value={v ? "editar" : "crear"} />
      {v && <input type="hidden" name="id" value={v.id} />}

      <fieldset className="form-bloque">
        <legend>Identificación</legend>
        <div className="form-rejilla">
          <label>Matrícula *<input name="targa" defaultValue={v?.targa ?? targaInicial ?? ""} required maxLength={16} /></label>
          <label>Marca<input name="marca" defaultValue={v?.marca ?? ""} maxLength={60} placeholder="Fiat" /></label>
          <label>Modelo<input name="modelo" defaultValue={v?.modelo ?? ""} maxLength={60} placeholder="Ducato" /></label>
          <label>Año<input name="anio" defaultValue={v?.anio ?? ""} inputMode="numeric" pattern="[0-9]*" maxLength={4} /></label>
          <label>Tipo<input name="tipo" defaultValue={v?.tipo ?? ""} maxLength={40} placeholder="Furgón, H2 L2…" /></label>
          <label>Combustible
            <select name="combustible" defaultValue={v?.combustible ?? ""}>
              <option value="">Sin indicar</option>
              {COMBUSTIBLES.map((c) => <option key={c.valor} value={c.valor}>{c.texto}</option>)}
              {v?.combustible && !COMBUSTIBLES.some((c) => c.valor === v.combustible) && <option value={v.combustible}>{v.combustible}</option>}
            </select>
          </label>
          <label>Categoría de consumo
            <select name="categoria_consumo" defaultValue={v?.categoriaConsumo ?? ""}>
              <option value="">Sin indicar</option>
              {CATEGORIAS_CONSUMO.map((c) => <option key={c.valor} value={c.valor}>{c.texto} ({c.consumo})</option>)}
            </select>
          </label>
        </div>
      </fieldset>

        <fieldset className="form-bloque">
          <legend>Empresa y estado</legend>
          <div className="form-rejilla">
            <label>Código interno<input name="codigo" defaultValue={v?.codigo ?? ""} maxLength={20} placeholder="GI014" /></label>
            <label>Empresa<input name="empresa" list="empresas-gmnl" defaultValue={v?.empresa ?? ""} maxLength={60} /></label>
            <label>Titular (según libretto)<input name="titular" defaultValue={v?.titular ?? ""} maxLength={80} /></label>
            <label>Estado
              <select name="estado" defaultValue={v?.estado ?? "activo"}>
                {ESTADOS.map(([k, t]) => <option key={k} value={k}>{t}</option>)}
              </select>
            </label>
            <label className="ancho">Nota del estado<input name="estado_nota" defaultValue={v?.estadoNota ?? ""} maxLength={120} placeholder="Ej.: en el taller hasta el viernes" /></label>
            {v && <label>En la flota
              <select name="activo" defaultValue={v.activo ? "si" : "no"}>
                <option value="si">Sí (activo)</option>
                <option value="no">No (de baja)</option>
              </select>
            </label>}
          </div>
          <datalist id="empresas-gmnl">{EMPRESAS.map((e) => <option key={e} value={e} />)}</datalist>
        </fieldset>

      <fieldset className="form-bloque">
        <legend>Uso y mantenimiento</legend>
        <div className="form-rejilla">
          <label>Chofer habitual<input name="chofer_habitual" defaultValue={v?.choferHabitual ?? ""} maxLength={80} /></label>
          <label>Km registrados<input name="km_registrados" defaultValue={v?.kmRegistrados ?? ""} inputMode="numeric" pattern="[0-9]*" /></label>
          <label>Próximo service (km)<input name="proximo_service_km" defaultValue={v?.proximoServiceKm ?? ""} inputMode="numeric" pattern="[0-9]*" /></label>
          <label>Bastidor (VIN)<input name="vin" defaultValue={v?.vin ?? ""} maxLength={40} /></label>
        </div>
      </fieldset>

      <fieldset className="form-bloque">
        <legend>Notas</legend>
        <textarea name="notas" defaultValue={v?.notas ?? ""} rows={3} maxLength={1000} placeholder="Observaciones internas" />
      </fieldset>

      <div className="form-pie">
        <button type="submit">{v ? "Guardar cambios" : "Crear vehículo"}</button>
      </div>
    </form>
  );
}
