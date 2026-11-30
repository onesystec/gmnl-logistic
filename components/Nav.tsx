import Link from "next/link";
import type { Session } from "@/lib/auth";

// Cabecera común para las páginas con sesión.
export default function Nav({ session }: { session: Session }) {
  return (
    <header className="top">
      <nav style={{ display: "flex", gap: 16, alignItems: "center", flexWrap: "wrap" }}>
        <strong>GMNL Logistic</strong>
        <Link href="/">Mapa</Link>
        <Link href="/cuenta">Mi cuenta</Link>
        {session.role === "admin" && <Link href="/usuarios">Usuarios</Link>}
      </nav>
      <form method="post" action="/api/auth/logout" style={{ display: "flex", gap: 12, alignItems: "center" }}>
        <span className="muted">{session.email} · {session.role}</span>
        <button className="ghost" type="submit">Salir</button>
      </form>
    </header>
  );
}
