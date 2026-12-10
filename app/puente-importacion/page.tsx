import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import PuenteImportacion from "@/components/PuenteImportacion";

export const dynamic = "force-dynamic";

// Puente de importación desde Google Drive (AppSheet): recibe cada foto o documento ya abierto en Drive y lo guarda
// en la ficha que toca, uno por uno. Solo administración. No crea fichas ni pisa lo que ya existe.
export default async function Puente() {
  const s = await getSession();
  if (!s) redirect("/login");
  if (s.role !== "admin") redirect("/");
  return <PuenteImportacion />;
}
