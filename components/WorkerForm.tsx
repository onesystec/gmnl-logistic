import { PUESTOS } from "@/lib/workers";
import type { Worker } from "@/lib/workersDb";

// Formulario del perfil del trabajador (alta y edición). Se envía a /api/trabajadores.
export default function WorkerForm({ worker, emailInicial }: { worker?: Worker; emailInicial?: string }) {
  const w = worker;
  return (
    <form method="post" action="/api/trabajadores" className="veh-form">
      <input type="hidden" name="accion" value={w ? "editar" : "crear"} />
      {w && <input type="hidden" name="id" value={w.id} />}
      <label>Nombre
        <input name="nombre" defaultValue={w?.nombre ?? ""} required maxLength={80} />
      </label>
      <label>Apellidos
        <input name="apellidos" defaultValue={w?.apellidos ?? ""} maxLength={80} />
      </label>
      <label>Puesto
        <select name="puesto" defaultValue={w?.puesto ?? "chofer"}>
          {PUESTOS.map((p) => <option key={p.puesto} value={p.puesto}>{p.nombre}</option>)}
        </select>
      </label>
      <label>Teléfono
        <input name="telefono" defaultValue={w?.telefono ?? ""} maxLength={40} inputMode="tel" />
      </label>
      <label>Correo
        <input name="email" type="email" defaultValue={w?.email ?? emailInicial ?? ""} maxLength={120} />
      </label>
      <label>Documento / código fiscal (único por persona)
        <input name="documento" defaultValue={w?.documento ?? ""} maxLength={40} />
      </label>
      {w && (
        <>
      <label>Fecha de nacimiento
        <input name="fecha_nacimiento" type="date" defaultValue={w?.fechaNacimiento ?? ""} />
      </label>
      <label>Lugar de nacimiento
        <input name="lugar_nacimiento" defaultValue={w?.lugarNacimiento ?? ""} maxLength={80} />
      </label>
      <label>Nacionalidad
        <input name="nacionalidad" defaultValue={w?.nacionalidad ?? ""} maxLength={60} />
      </label>
      <label>Dirección / residencia
        <input name="direccion" defaultValue={w?.direccion ?? ""} maxLength={160} />
      </label>
        </>
      )}
      <label>Vehículo habitual (matrícula)
        <input name="vehiculo_habitual" defaultValue={w?.vehiculoHabitual ?? ""} maxLength={40} />
      </label>
      {w && (
        <label>Estado
          <select name="activo" defaultValue={w.activo ? "si" : "no"}>
            <option value="si">Activo</option>
            <option value="no">Inactivo</option>
          </select>
        </label>
      )}
      <label style={{ gridColumn: "1 / -1" }}>Notas
        <textarea name="notas" defaultValue={w?.notas ?? ""} rows={3} maxLength={1000} />
      </label>
      <div style={{ gridColumn: "1 / -1" }}>
        <button type="submit">{w ? "Guardar cambios" : "Crear trabajador"}</button>
      </div>
    </form>
  );
}
