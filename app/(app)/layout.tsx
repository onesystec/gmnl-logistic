import { redirect } from "next/navigation";
import Nav from "@/components/Nav";
import { getSession } from "@/lib/auth";

// El menú lateral y la barra superior viven aquí, UNA vez: al navegar entre pantallas solo cambia el contenido,
// el menú no se vuelve a montar ni a pedir datos.
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect("/login");
  return (
    <>
      <Nav email={session.email} role={session.role} />
      {children}
    </>
  );
}
