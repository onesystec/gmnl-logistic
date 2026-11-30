import Link from "next/link";
import { redirect } from "next/navigation";
import AppsNiveles from "@/components/AppsNiveles";
import Nav from "@/components/Nav";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { HUB_APPS } from "@/lib/hubApps";
import { listPlantillas } from "@/lib/permisosDb";
import { ROLES } from "@/lib/users";
import { ROL_NOMBRE } from "@/lib/workers";

export const dynamic = "force-dynamic";

export default async function Plantillas({ searchParams }: { searchParams: Promise<{ m?: string }> }) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  if (session.role !== "admin") redirect("/");
  const { m } = await searchParams;
  const plantillas = dbEnabled() ? await listPlantillas() : [];

  return (
    <>
      <Nav email={session.email} role={session.role} />
      <main style={{ padding: 16, display: "grid", gap: 16, maxWidth: 760 }}>
        <Link href="/trabajadores">← Volver a trabajadores</Link>
        <div>
          <h1>Plantillas de permisos</h1>
          <p className="muted" style={{ margin: 0 }}>
            Perfiles predefinidos: fijan el rol de acceso al hub y el nivel en cada app. Se aplican al crear un acceso y se pueden
            cambiar. Editar una plantilla no cambia a las personas que ya la tienen.
          </p>
        </div>
        {m === "plantilla_ok" && <p className="ok" role="status">Plantilla guardada. El cambio queda en la actividad.</p>}
        {m === "datos" && <p className="err" role="alert">Algún dato no es válido.</p>}
        {!dbEnabled() && <p className="muted">Base de datos no conectada.</p>}
        {plantillas.map((p) => (
          <form key={p.id} method="post" action="/api/trabajadores" className="card" style={{ display: "grid", gap: 10 }}>
            <input type="hidden" name="accion" value="guardar_plantilla" />
            <input type="hidden" name="plantilla_id" value={p.id} />
            <h2 style={{ margin: 0, fontSize: 16 }}>{p.nombre}</h2>
            <label>Rol de acceso al hub
              <select name="role" defaultValue={p.rol}>
                {ROLES.map((r) => <option key={r} value={r}>{ROL_NOMBRE[r]}</option>)}
              </select>
            </label>
            <AppsNiveles apps={HUB_APPS.map((a) => ({ id: a.id, nombre: a.nombre }))} inicial={p.apps as Record<string, string>} />
            <div><button type="submit">Guardar plantilla</button></div>
          </form>
        ))}
      </main>
    </>
  );
}
