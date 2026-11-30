import type { ModuleDef, ModuleStatus } from "@/lib/modules";

// Aviso de conexión de un módulo. Nunca muestra datos de ejemplo.
export default function ModuleStatusCard({ module: m, status }: { module: ModuleDef; status: ModuleStatus }) {
  if (status.estado === "conectado") return null;

  return (
    <section className="card" style={{ display: "grid", gap: 10, maxWidth: 640 }} role="status">
      {status.estado === "sin_conexion" ? (
        <>
          <h2 style={{ margin: 0, fontSize: 16 }}>Conectar con {m.fuente}</h2>
          <p style={{ margin: 0 }}>
            Este módulo todavía no recibe datos. Para conectarlo, en Vercel (Settings → Environment Variables)
            añade estas variables y vuelve a desplegar:
          </p>
          <ul style={{ margin: 0, paddingLeft: 18 }}>
            {status.faltan.map((v) => (
              <li key={v}><code>{v}</code></li>
            ))}
          </ul>
          <p className="muted" style={{ margin: 0 }}>
            Son de solo lectura. La clave se pone solo en Vercel: no la escribas en el chat ni en el código.
          </p>
        </>
      ) : (
        <>
          <h2 style={{ margin: 0, fontSize: 16 }}>Pendiente de conexión</h2>
          <p style={{ margin: 0 }}>{status.motivo}</p>
          <p className="muted" style={{ margin: 0 }}>
            Cuando exista esa API, este módulo se conectará a {m.fuente}. Mientras tanto no se muestran datos.
          </p>
        </>
      )}
    </section>
  );
}
