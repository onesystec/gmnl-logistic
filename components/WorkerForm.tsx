import { PUESTOS } from "@/lib/workers";
import type { Worker } from "@/lib/workersDb";

const AREAS = ["Administración", "Oficina", "ONE DRIVER Express", "One Driver Salute", "Almacén", "Mecánica"];

// Formulario del perfil del trabajador (alta y edición), ordenado por bloques. Se envía a /api/trabajadores.
export default function WorkerForm({ worker, emailInicial }: { worker?: Worker; emailInicial?: string }) {
  const w = worker;
  return (
    <form method="post" action="/api/trabajadores" className="form-bloques">
      <input type="hidden" name="accion" value={w ? "editar" : "crear"} />
      {w && <input type="hidden" name="id" value={w.id} />}

      <fieldset className="form-bloque">
        <legend>Datos personales</legend>
        <div className="form-rejilla">
          <label>Nombre *<input name="nombre" defaultValue={w?.nombre ?? ""} required maxLength={80} /></label>
          <label>Apellidos<input name="apellidos" defaultValue={w?.apellidos ?? ""} maxLength={80} /></label>
          <label>Codice fiscale / documento<input name="documento" defaultValue={w?.documento ?? ""} maxLength={40} placeholder="Único por persona" /></label>
          {w && (
            <>
              <label>Fecha de nacimiento<input name="fecha_nacimiento" type="date" defaultValue={w.fechaNacimiento ?? ""} /></label>
              <label>Lugar de nacimiento<input name="lugar_nacimiento" defaultValue={w.lugarNacimiento ?? ""} maxLength={80} /></label>
              <label>Nacionalidad<input name="nacionalidad" defaultValue={w.nacionalidad ?? ""} maxLength={60} /></label>
            </>
          )}
        </div>
      </fieldset>

      <fieldset className="form-bloque">
        <legend>Trabajo</legend>
        <div className="form-rejilla">
          <label>Puesto
            <select name="puesto" defaultValue={w?.puesto ?? "chofer"}>
              {PUESTOS.map((p) => <option key={p.puesto} value={p.puesto}>{p.nombre}</option>)}
            </select>
          </label>
          {w && (
            <>
              <label>Área
                <input name="area" list="areas-gmnl" defaultValue={w.area ?? ""} maxLength={60} placeholder="Express, Salute, Oficina…" />
              </label>
              <label>Cargo<input name="cargo" defaultValue={w.cargo ?? ""} maxLength={60} /></label>
              <label>Empresa<input name="empresa" defaultValue={w.empresa ?? ""} maxLength={60} placeholder="GAMONAL SRL, INDIVIDUAL…" /></label>
            </>
          )}
          <label>Vehículo habitual<input name="vehiculo_habitual" defaultValue={w?.vehiculoHabitual ?? ""} maxLength={40} placeholder="Matrícula" /></label>
          {w && (
            <label>Estado
              <select name="activo" defaultValue={w.activo ? "si" : "no"}>
                <option value="si">Activo</option>
                <option value="no">Inactivo</option>
              </select>
            </label>
          )}
        </div>
        <datalist id="areas-gmnl">{AREAS.map((a) => <option key={a} value={a} />)}</datalist>
      </fieldset>

      <fieldset className="form-bloque">
        <legend>Contacto</legend>
        <div className="form-rejilla">
          <label>Teléfono<input name="telefono" defaultValue={w?.telefono ?? ""} maxLength={40} inputMode="tel" /></label>
          <label>Correo<input name="email" type="email" defaultValue={w?.email ?? emailInicial ?? ""} maxLength={120} /></label>
          {w && <label className="ancho">Dirección / residencia<input name="direccion" defaultValue={w.direccion ?? ""} maxLength={160} /></label>}
        </div>
      </fieldset>

      <fieldset className="form-bloque">
        <legend>Notas</legend>
        <textarea name="notas" defaultValue={w?.notas ?? ""} rows={3} maxLength={1000} placeholder="Observaciones internas" />
      </fieldset>

      <div className="form-pie">
        <button type="submit">{w ? "Guardar cambios" : "Crear trabajador"}</button>
      </div>
    </form>
  );
}
