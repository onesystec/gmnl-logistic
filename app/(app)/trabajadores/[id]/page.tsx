import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import BotonBorrar from "@/components/BotonBorrar";
import WorkerForm from "@/components/WorkerForm";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { getUser, ROLES } from "@/lib/users";
import { nombreCompleto, puestoNombre, ROL_NOMBRE } from "@/lib/workers";
import { getWorker } from "@/lib/workersDb";
import AppsNiveles from "@/components/AppsNiveles";
import { HUB_APPS } from "@/lib/hubApps";
import { PLANTILLA_POR_PUESTO } from "@/lib/permisos";
import { getWorkerApps, listPlantillas } from "@/lib/permisosDb";

export const dynamic = "force-dynamic";

const MENSAJES: Record<string, { texto: string; ok: boolean }> = {
  creado: { texto: "Trabajador creado. Ya puedes crearle un acceso.", ok: true },
  guardado: { texto: "Datos guardados.", ok: true },
  rol_ok: { texto: "Rol actualizado.", ok: true },
  desactivado: { texto: "Acceso desactivado: ya no puede entrar.", ok: true },
  reactivado: { texto: "Acceso reactivado.", ok: true },
  datos: { texto: "Faltan datos o no son válidos.", ok: false },
  sin_email: { texto: "Para crear el acceso, primero pon el correo del trabajador.", ok: false },
  ya_tiene_acceso: { texto: "Ese trabajador ya tiene acceso.", ok: false },
  sin_acceso: { texto: "Ese trabajador todavía no tiene acceso.", ok: false },
  email_acceso: { texto: "No se puede cambiar el correo mientras tenga acceso: el acceso usa ese correo.", ok: false },
  tu_acceso: { texto: "No puedes desactivar ni borrar tu propio acceso.", ok: false },
  tu_rol: { texto: "No puedes quitarte a ti mismo el rol de administrador.", ok: false },
  existe: { texto: "Ya existe alguien con ese correo.", ok: false },
  sin_permiso: { texto: "Solo los administradores pueden hacer eso.", ok: false },
  apps_ok: { texto: "Aplicaciones guardadas. El cambio queda en la actividad.", ok: true },
  plantilla_aplicada: { texto: "Perfil aplicado (rol y aplicaciones). El cambio queda en la actividad.", ok: true },
  sin_bd: { texto: "La base de datos aún no está conectada.", ok: false },
  error: { texto: "No se pudo completar la acción. Inténtalo de nuevo.", ok: false },
};

export default async function Ficha({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ m?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  if (session.role !== "admin") redirect("/");
  const { id: idRaw } = await params;
  const { m } = await searchParams;
  const id = Number(idRaw);
  if (!dbEnabled() || !Number.isInteger(id) || id <= 0) notFound();
  const w = await getWorker(id);
  if (!w) notFound();
  const user = w.email ? await getUser(w.email) : null;
  const [plantillas, appsAcceso] = await Promise.all([listPlantillas(), getWorkerApps(w.id)]);
  const plantillaSugerida = PLANTILLA_POR_PUESTO[w.puesto] ?? "oficina";
  const msg = m ? MENSAJES[m] : undefined;
  const esYo = !!user && user.email.toLowerCase() === session.email.toLowerCase();

  return (
    <>
      <main style={{ padding: 16 }}>
        <div className="veh-perfil">
          <Link href="/trabajadores">← Volver a trabajadores</Link>
          {msg && <p className={msg.ok ? "ok" : "err"} role="status">{msg.texto}</p>}
          <div className="veh-cabecera">
            <div>
              <h1>{nombreCompleto(w)}</h1>
              <span className="muted">{puestoNombre(w.puesto)}{w.vehiculoHabitual ? ` · ${w.vehiculoHabitual}` : ""}</span>
            </div>
            {!w.activo && <span className="veh-badge veh-gris">Inactivo</span>}
            {w.trasportiId && <span className="veh-badge veh-gris">Importado de Trasporti</span>}
          </div>

          <h2 className="veh-sec">Acceso a la app</h2>
          <section className="card" style={{ display: "grid", gap: 10 }}>
            {!user ? (
              <form method="post" action="/api/trabajadores" style={{ display: "grid", gap: 10 }}>
                <input type="hidden" name="accion" value="crear_acceso" />
                <input type="hidden" name="id" value={w.id} />
                <p style={{ margin: 0 }}>
                  {w.email
                    ? <>Todavía no tiene acceso. Se creará con el usuario <strong>{w.email}</strong> y una contraseña temporal que se muestra <strong>una sola vez</strong>; tendrá que cambiarla al entrar.</>
                    : "Para crearle un acceso, primero guarda su correo en el perfil (más abajo)."}
                </p>
                {w.email && (
                  <>
                    <label>Perfil (rol y aplicaciones)
                      <select name="plantilla" defaultValue={plantillaSugerida}>
                        {plantillas.map((p) => <option key={p.id} value={p.id}>{p.nombre} · {ROL_NOMBRE[p.rol]}</option>)}
                      </select>
                    </label>
                    <div><button type="submit">Crear acceso</button></div>
                  </>
                )}
              </form>
            ) : (
              <>
                <p style={{ margin: 0 }}>
                  Usuario: <strong>{user.email}</strong> ·{" "}
                  <span className={`veh-badge ${user.activo ? "veh-ok" : "veh-mal"}`}>{user.activo ? "Activo" : "Desactivado"}</span>
                  {user.mustChange && <span className="veh-badge veh-aviso" style={{ marginLeft: 6 }}>Debe cambiar la contraseña</span>}
                </p>
                <form method="post" action="/api/trabajadores" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
                  <input type="hidden" name="accion" value="rol" />
                  <input type="hidden" name="id" value={w.id} />
                  <label>Rol
                    <select name="role" defaultValue={user.role}>
                      {ROLES.map((r) => <option key={r} value={r}>{ROL_NOMBRE[r]}</option>)}
                    </select>
                  </label>
                  <button className="ghost" type="submit">Cambiar rol</button>
                </form>
                <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  <form method="post" action="/api/trabajadores">
                    <input type="hidden" name="accion" value="restablecer" />
                    <input type="hidden" name="id" value={w.id} />
                    <button className="ghost" type="submit">Restablecer contraseña</button>
                  </form>
                  {!esYo && (
                    <form method="post" action="/api/trabajadores">
                      <input type="hidden" name="accion" value={user.activo ? "desactivar" : "reactivar"} />
                      <input type="hidden" name="id" value={w.id} />
                      <button className="ghost" type="submit">{user.activo ? "Desactivar acceso" : "Reactivar acceso"}</button>
                    </form>
                  )}
                </div>
                <p className="muted" style={{ margin: 0 }}>Restablecer genera una contraseña temporal nueva, que se muestra una sola vez.</p>
              </>
            )}
          </section>

          <h2 className="veh-sec">Aplicaciones</h2>
          <section className="card" style={{ display: "grid", gap: 12 }}>
            <form method="post" action="/api/trabajadores" style={{ display: "grid", gap: 10 }}>
              <input type="hidden" name="accion" value="apps" />
              <input type="hidden" name="id" value={w.id} />
              <p className="muted" style={{ margin: 0 }}>A qué aplicaciones tiene acceso y con qué nivel. Cada app consulta al hub su propio personal.</p>
              <AppsNiveles apps={HUB_APPS.map((x) => ({ id: x.id, nombre: x.nombre }))} inicial={appsAcceso as Record<string, string>} />
              <div><button type="submit">Guardar aplicaciones</button></div>
            </form>
            <form method="post" action="/api/trabajadores" style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "end" }}>
              <input type="hidden" name="accion" value="aplicar_plantilla" />
              <input type="hidden" name="id" value={w.id} />
              <label>Aplicar un perfil
                <select name="plantilla" defaultValue={plantillaSugerida}>
                  {plantillas.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
                </select>
              </label>
              <button className="ghost" type="submit">Aplicar perfil</button>
            </form>
          </section>

          <h2 className="veh-sec">Perfil</h2>
          <dl className="veh-datos card">
            <dt>Teléfono</dt><dd>{w.telefono ?? "—"}</dd>
            <dt>Correo</dt><dd>{w.email ?? "—"}</dd>
            <dt>Vehículo habitual</dt><dd>{w.vehiculoHabitual ?? "—"}</dd>
            <dt>Notas</dt><dd>{w.notas ?? "—"}</dd>
          </dl>
          <details className="card">
            <summary>Editar perfil</summary>
            <div style={{ marginTop: 12 }}><WorkerForm worker={w} /></div>
          </details>
          <section className="card" style={{ display: "grid", gap: 8 }}>
            <strong>Dar de baja o eliminar</strong>
            <p className="muted" style={{ margin: 0 }}>«Archivar» lo deja inactivo, le quita el acceso y lo desactiva en Trasporti y Farmacia (no borra nada). «Eliminar definitivamente» no se puede deshacer y no se permite si sigue activo en alguna de esas apps.</p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <BotonBorrar accion="trabajador_archivar" id={w.id} etiqueta="Archivar (dar de baja)" mensaje={`¿Archivar a ${nombreCompleto(w)}? Quedará inactivo${user ? ", sin acceso" : ""} y se desactivará en Trasporti y Farmacia.`} />
              <BotonBorrar accion="trabajador_eliminar" id={w.id} peligro etiqueta="Eliminar definitivamente…" volver="/trabajadores" escribir={nombreCompleto(w)} mensaje={`Esto no se puede deshacer.\nSe borrará a ${nombreCompleto(w)}${user ? " y su acceso (usuario)" : ""}.`} />
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
