import { redirect } from "next/navigation";
import Nav from "@/components/Nav";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { listUsers, MIN_PASSWORD_LENGTH, ROLES } from "@/lib/users";

export const dynamic = "force-dynamic";

const MENSAJES: Record<string, { texto: string; ok: boolean }> = {
  creado: { texto: "Usuario creado.", ok: true },
  rol_ok: { texto: "Rol actualizado.", ok: true },
  borrado: { texto: "Usuario borrado.", ok: true },
  corta: { texto: `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`, ok: false },
  existe: { texto: "Ya existe un usuario con ese correo.", ok: false },
  tu_rol: { texto: "No puedes quitarte a ti mismo el rol de administrador.", ok: false },
  tu_usuario: { texto: "No puedes borrar tu propio usuario.", ok: false },
  datos: { texto: "Faltan datos o no son válidos.", ok: false },
  sin_permiso: { texto: "Solo los administradores pueden gestionar usuarios.", ok: false },
  sin_bd: { texto: "La gestión de usuarios necesita la base de datos, que aún no está conectada.", ok: false },
  error: { texto: "No se pudo completar la acción. Inténtalo de nuevo.", ok: false },
};

const ROL_TEXTO: Record<string, string> = { admin: "Administrador", oficina: "Oficina", lectura: "Solo lectura" };

export default async function Usuarios({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.role !== "admin") redirect("/");
  const { m } = await searchParams;
  const msg = m ? MENSAJES[m] : undefined;
  const users = await listUsers();
  const editable = dbEnabled();

  return (
    <>
      <Nav email={session.email} role={session.role} />
      <main style={{ padding: 16, display: "grid", gap: 16, maxWidth: 760 }}>
        <h1>Usuarios y roles</h1>
        {msg && <p className={msg.ok ? "ok" : "err"} role="status">{msg.texto}</p>}
        {!editable && <p className="muted">Base de datos no conectada: se muestran los usuarios de USERS_JSON y no se pueden editar.</p>}

        <section className="card">
          <h2 style={{ marginTop: 0, fontSize: 16 }}>Usuarios ({users.length})</h2>
          <div style={{ display: "grid", gap: 8 }}>
            {users.map((u) => (
              <div key={u.email} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", justifyContent: "space-between" }}>
                <span>{u.email}</span>
                {editable ? (
                  <span style={{ display: "flex", gap: 8 }}>
                    <form method="post" action="/api/users" style={{ display: "flex", gap: 8 }}>
                      <input type="hidden" name="accion" value="rol" />
                      <input type="hidden" name="email" value={u.email} />
                      <select name="role" defaultValue={u.role} aria-label={`Rol de ${u.email}`}>
                        {ROLES.map((r) => <option key={r} value={r}>{ROL_TEXTO[r]}</option>)}
                      </select>
                      <button className="ghost" type="submit">Cambiar rol</button>
                    </form>
                    <form method="post" action="/api/users">
                      <input type="hidden" name="accion" value="borrar" />
                      <input type="hidden" name="email" value={u.email} />
                      <button className="ghost" type="submit">Borrar</button>
                    </form>
                  </span>
                ) : (
                  <span className="muted">{ROL_TEXTO[u.role]}</span>
                )}
              </div>
            ))}
          </div>
        </section>

        {editable && (
          <form method="post" action="/api/users" className="card" style={{ display: "flex", flexDirection: "column", gap: 12, maxWidth: 420 }}>
            <h2 style={{ margin: 0, fontSize: 16 }}>Nuevo usuario</h2>
            <input type="hidden" name="accion" value="crear" />
            <label htmlFor="email">Correo
              <input id="email" name="email" type="email" required />
            </label>
            <label htmlFor="role">Rol
              <select id="role" name="role" defaultValue="lectura">
                {ROLES.map((r) => <option key={r} value={r}>{ROL_TEXTO[r]}</option>)}
              </select>
            </label>
            <label htmlFor="password">Contraseña inicial
              <input id="password" name="password" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required />
            </label>
            <button type="submit">Crear usuario</button>
          </form>
        )}
      </main>
    </>
  );
}
