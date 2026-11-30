import { redirect } from "next/navigation";
import Nav from "@/components/Nav";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { MIN_PASSWORD_LENGTH } from "@/lib/users";

export const dynamic = "force-dynamic";

const MENSAJES: Record<string, { texto: string; ok: boolean }> = {
  ok: { texto: "Contraseña cambiada.", ok: true },
  distintas: { texto: "La contraseña nueva y su repetición no coinciden.", ok: false },
  corta: { texto: `La contraseña nueva debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`, ok: false },
  actual_mal: { texto: "La contraseña actual no es correcta.", ok: false },
  primer_ingreso: { texto: "Entraste con una contraseña temporal. Cámbiala ahora para poder seguir usando la app.", ok: false },
  sin_bd: { texto: "El cambio de contraseña necesita la base de datos, que aún no está conectada.", ok: false },
};

export default async function Cuenta({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  const { m } = await searchParams;
  const msg = m ? MENSAJES[m] : undefined;

  return (
    <>
      <Nav email={session.email} role={session.role} />
      <main style={{ padding: 16, maxWidth: 420 }}>
        <h1>Mi cuenta</h1>
        <p className="muted">{session.email} · {session.role}</p>
        {msg && <p className={msg.ok ? "ok" : "err"} role="status">{msg.texto}</p>}
        {!dbEnabled() && !msg && <p className="muted">Base de datos no conectada: no se puede cambiar la contraseña desde aquí.</p>}
        <form method="post" action="/api/auth/password" className="card" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <h2 style={{ margin: 0, fontSize: 16 }}>Cambiar contraseña</h2>
          <label htmlFor="actual">Contraseña actual
            <input id="actual" name="actual" type="password" autoComplete="current-password" required />
          </label>
          <label htmlFor="nueva">Contraseña nueva
            <input id="nueva" name="nueva" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required />
          </label>
          <label htmlFor="repetir">Repetir contraseña nueva
            <input id="repetir" name="repetir" type="password" autoComplete="new-password" minLength={MIN_PASSWORD_LENGTH} required />
          </label>
          <button type="submit">Guardar</button>
        </form>
      </main>
    </>
  );
}
