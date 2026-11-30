import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";

// La portada es el Panel. El mapa vive dentro de Flota (pestaña Mapa).
export default async function Home() {
  const session = await getSession();
  redirect(session ? "/panel" : "/login");
}
