import PestanasIntegraciones from "@/components/PestanasIntegraciones";
import { getSession } from "@/lib/auth";
import { pestanasIntegraciones } from "@/lib/menu";

// Integraciones: Verificación, Propagación y Actividad en un solo apartado, con sus pestañas arriba.
// Cada página sigue comprobando su propio permiso.
export default async function IntegracionesLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  return (
    <>
      <PestanasIntegraciones pestanas={pestanasIntegraciones(session?.role ?? "lectura")} />
      {children}
    </>
  );
}
