import Link from "next/link";

// Pestañas de Trabajadores: Personal, Asistencia, Pagos y Cumpleaños.
export default function TrabajadoresTabs({ active }: { active: "personal" | "asistencia" | "pagos" | "cumpleanos" }) {
  const t = (id: typeof active, href: string, texto: string) => <Link href={href} aria-current={active === id ? "page" : undefined}>{texto}</Link>;
  return (
    <div className="tabs" role="navigation" aria-label="Trabajadores">
      {t("personal", "/trabajadores", "Personal")}
      {t("asistencia", "/trabajadores/asistencia", "📅 Asistencia")}
      {t("pagos", "/trabajadores/pagos", "💶 Pagos")}
      {t("cumpleanos", "/trabajadores/cumpleanos", "🎂 Cumpleaños")}
    </div>
  );
}
