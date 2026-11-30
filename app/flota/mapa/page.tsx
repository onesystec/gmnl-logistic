import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import Nav from "@/components/Nav";
import FlotaTabs from "@/components/FlotaTabs";
import FleetMap from "@/components/FleetMapLoader";

export const dynamic = "force-dynamic";

export default async function MapaFlota() {
  const session = await getSession();
  if (!session) redirect("/login");
  if (session.mc) redirect("/cuenta?m=primer_ingreso");
  return (
    <>
      <Nav email={session.email} role={session.role} />
      <FlotaTabs active="mapa" />
      <FleetMap />
    </>
  );
}
