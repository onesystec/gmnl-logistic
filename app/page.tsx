import Link from "next/link";
import { redirect } from "next/navigation";
import { getSession } from "@/lib/auth";
import FleetMap from "@/components/FleetMapLoader";

export const dynamic = "force-dynamic";

export default async function Home() {
  const session = await getSession();
  if (!session) redirect("/login");
  return (
    <>
      <header className="top">
        <nav style={{ display: "flex", gap: 16, alignItems: "center" }}>
          <strong>GMNL Logistic</strong>
          <Link href="/panel">Panel</Link>
          <Link href="/">Mapa</Link>
        </nav>
        <form method="post" action="/api/auth/logout" style={{ display: "flex", gap: 12, alignItems: "center" }}>
          <span className="muted">{session.email} · {session.role}</span>
          <button className="ghost" type="submit">Salir</button>
        </form>
      </header>
      <FleetMap />
    </>
  );
}
