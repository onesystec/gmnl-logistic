import Link from "next/link";
import { redirect } from "next/navigation";
import ImportarAppsheet from "@/components/ImportarAppsheet";
import { getSession } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function ImportarAppsheetPage() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  if (session.role !== "admin") redirect("/trabajadores");
  return (
    <main style={{ padding: 10, display: "grid", gap: 10 }}>
      <Link href="/trabajadores">← Trabajadores</Link>
      <div className="pag-titulo">
        <h1>Importar desde AppSheet</h1>
        <span className="muted">Completa las fichas que ya están en GMNL (personas y vehículos). No crea fichas nuevas, no pisa nada y no toca AppSheet.</span>
      </div>
      <ImportarAppsheet />
    </main>
  );
}
