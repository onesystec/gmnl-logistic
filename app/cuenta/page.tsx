import Link from "next/link";
import { redirect } from "next/navigation";
import AvatarPicker from "@/components/AvatarPicker";
import Nav from "@/components/Nav";
import PasswordInput from "@/components/PasswordInput";
import ThemeControls from "@/components/ThemeControls";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { getProfile, IDIOMAS, MIN_PASSWORD_LENGTH } from "@/lib/users";
import { ROL_NOMBRE } from "@/lib/workers";
import { findWorkerIdByEmail } from "@/lib/workersDb";

export const dynamic = "force-dynamic";

const MENSAJES: Record<string, { texto: string; ok: boolean }> = {
  ok: { texto: "Contraseña cambiada.", ok: true },
  perfil_ok: { texto: "Datos guardados.", ok: true },
  foto_ok: { texto: "Foto guardada.", ok: true },
  foto_quitada: { texto: "Foto quitada.", ok: true },
  correo_ok: { texto: "Correo cambiado. Desde ahora entras con el correo nuevo.", ok: true },
  distintas: { texto: "La contraseña nueva y su repetición no coinciden.", ok: false },
  corta: { texto: `La contraseña nueva debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`, ok: false },
  actual_mal: { texto: "La contraseña actual no es correcta.", ok: false },
  correo_mal: { texto: "Ese correo no es válido.", ok: false },
  correo_igual: { texto: "Ese ya es tu correo.", ok: false },
  correo_existe: { texto: "Ya existe alguien con ese correo.", ok: false },
  foto_mala: { texto: "La foto no es válida o pesa demasiado. Prueba con otra.", ok: false },
  datos: { texto: "Algún dato no es válido.", ok: false },
  primer_ingreso: { texto: "Entraste con una contraseña temporal. Cámbiala ahora para poder seguir usando la app.", ok: false },
  sin_bd: { texto: "Esto necesita la base de datos, que aún no está conectada.", ok: false },
  error: { texto: "No se pudo completar la acción. Inténtalo de nuevo.", ok: false },
};

export default async function Cuenta({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const { m } = await searchParams;
  const msg = m ? MENSAJES[m] : undefined;
  const hayBd = dbEnabled();
  const perfil = hayBd ? await getProfile(session.email) : null;
  const workerId = hayBd ? await findWorkerIdByEmail(session.email) : null;
  const obligado = !!session.mc; // con contraseña temporal solo se puede cambiar la contraseña
  const nombreVisible = [perfil?.nombre, perfil?.apellidos].filter(Boolean).join(" ");
  const iniciales = ((perfil?.nombre?.[0] ?? "") + (perfil?.apellidos?.[0] ?? "") || session.email[0] || "?").toUpperCase();

  return (
    <>
      <Nav email={session.email} role={session.role} />
      <main style={{ padding: 16, display: "grid", gap: 16, maxWidth: 560 }}>
        <div>
          <h1>Mi cuenta</h1>
          <p className="muted" style={{ margin: 0 }}>
            {nombreVisible ? `${nombreVisible} · ` : ""}{session.email} · {ROL_NOMBRE[session.role]}
            {session.role === "admin" && workerId && <> · <Link href={`/trabajadores/${workerId}`}>Ver mi ficha de trabajador</Link></>}
          </p>
        </div>
        {msg && <p className={msg.ok ? "ok" : "err"} role="status">{msg.texto}</p>}
        {!hayBd && <p className="muted">Base de datos no conectada: no se puede editar el perfil ni cambiar la contraseña desde aquí.</p>}

        {hayBd && !obligado && perfil && (
          <>
            <section className="card" style={{ display: "grid", gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>Foto</h2>
              <AvatarPicker actual={perfil.avatar} iniciales={iniciales} />
            </section>

            <form method="post" action="/api/cuenta" className="card" style={{ display: "grid", gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>Datos personales</h2>
              <input type="hidden" name="accion" value="perfil" />
              <label>Nombre
                <input name="nombre" defaultValue={perfil.nombre ?? ""} maxLength={80} autoComplete="given-name" />
              </label>
              <label>Apellidos
                <input name="apellidos" defaultValue={perfil.apellidos ?? ""} maxLength={80} autoComplete="family-name" />
              </label>
              <label>Teléfono
                <input name="telefono" defaultValue={perfil.telefono ?? ""} maxLength={40} inputMode="tel" autoComplete="tel" />
              </label>
              <label>Cargo
                <input name="cargo" defaultValue={perfil.cargo ?? ""} maxLength={80} placeholder="Por ejemplo: Responsable de flota" />
              </label>
              <label>Idioma preferido
                <select name="idioma" defaultValue={perfil.idioma}>
                  {IDIOMAS.map((i) => <option key={i.codigo} value={i.codigo}>{i.nombre}</option>)}
                </select>
              </label>
              <p className="muted" style={{ margin: 0 }}>Por ahora la app solo está en español; se guarda tu preferencia para cuando haya traducciones.</p>
              <div><button type="submit">Guardar datos</button></div>
            </form>

            <form method="post" action="/api/cuenta" className="card" style={{ display: "grid", gap: 12 }}>
              <h2 style={{ margin: 0, fontSize: 16 }}>Correo de acceso</h2>
              <input type="hidden" name="accion" value="correo" />
              <label>Correo nuevo
                <input name="correo" type="email" defaultValue={session.email} required maxLength={120} autoComplete="email" />
              </label>
              <label>Contraseña actual (para confirmar)
                <PasswordInput name="actual" autoComplete="current-password" required />
              </label>
              <div><button type="submit">Cambiar correo</button></div>
            </form>
          </>
        )}

        <section className="card" style={{ display: "grid", gap: 10 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Apariencia</h2>
          <ThemeControls modoBase={perfil?.modo} temaBase={perfil?.tema} />
          <p className="muted" style={{ margin: 0 }}>
            "Automático" sigue la configuración de tu dispositivo (claro u oscuro) y la época del año (la Navidad va del 1 de diciembre al 6 de enero).
          </p>
        </section>

        <form method="post" action="/api/auth/password" className="card" style={{ display: "grid", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Cambiar contraseña</h2>
          <label htmlFor="actual">Contraseña actual
            <PasswordInput id="actual" name="actual" autoComplete="current-password" required />
          </label>
          <label htmlFor="nueva">Contraseña nueva
            <PasswordInput id="nueva" name="nueva" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required />
          </label>
          <label htmlFor="repetir">Repetir contraseña nueva
            <PasswordInput id="repetir" name="repetir" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required />
          </label>
          <div><button type="submit">Guardar contraseña</button></div>
        </form>
      </main>
    </>
  );
}
