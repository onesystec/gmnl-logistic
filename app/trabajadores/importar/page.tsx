import Link from "next/link";
import { redirect } from "next/navigation";
import ImportarExcel from "@/components/ImportarExcel";
import Nav from "@/components/Nav";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function Importar() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  if (session.role !== "admin") redirect("/trabajadores");
  return (
    <>
      <Nav email={session.email} role={session.role} />
      <main style={{ padding: 16, display: "grid", gap: 16, maxWidth: 1100 }}>
        <Link href="/trabajadores">← Vuelve a Trabajadores</Link>
        <div>
          <h1>Importar trabajadores con Excel</h1>
          <p className="muted" style={{ margin: 0 }}>Solo administradores. Primero se revisa el archivo y se ve qué pasaría; no se guarda nada hasta que confirmes.</p>
        </div>
        <ImportarExcel tipo="trabajadores" />
      </main>
    </>
  );
}
