import PasswordInput from "@/components/PasswordInput";

// Apps que GMNL une. Solo se muestran como dibujo en la portada; no se conecta nada desde aquí.
const NODOS = [
  { nombre: "One Driver Salute", icono: "/apps/farmacia.png", clase: "n1" },
  { nombre: "ONE DRIVER Express", icono: "/apps/trasporti.png", clase: "n2" },
  { nombre: "OneTrack", icono: "/apps/onetrack.png", clase: "n3" },
  { nombre: "Gamonal Finanzas", icono: "/apps/finanzas.png", clase: "n4" },
];

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="acceso">
      {/* Mitad izquierda: la marca y la idea de «todas las apps en un solo lugar» */}
      <section className="acceso-marca" aria-label="GMNL Logística">
        <div className="acceso-marca-top">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" width={44} height={44} alt="" />
          <span>GMNL Logística</span>
        </div>

        <div className="hub" aria-hidden="true">
          <svg className="hub-lineas" viewBox="0 0 320 320" fill="none">
            <circle cx="160" cy="160" r="118" className="hub-orbita" />
            <circle cx="160" cy="160" r="74" className="hub-orbita tenue" />
            <path d="M160 160 L52 52" /><path d="M160 160 L268 52" /><path d="M160 160 L52 268" /><path d="M160 160 L268 268" />
          </svg>
          <div className="hub-centro">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.png" alt="" />
          </div>
          {NODOS.map((n) => (
            <div key={n.nombre} className={`hub-nodo ${n.clase}`}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={n.icono} alt="" />
              <span>{n.nombre}</span>
            </div>
          ))}
        </div>

        <div className="acceso-texto">
          <h2>Todas tus operaciones, en un solo lugar.</h2>
          <p>Flota, trabajadores, GPS y finanzas conectados. Lo que registras aquí llega a cada aplicación.</p>
          <ul>
            <li>Choferes y vehículos con sus documentos</li>
            <li>Posición GPS en vivo de toda la flota</li>
            <li>Una sola fuente para Salute, Express y OneTrack</li>
          </ul>
        </div>
      </section>

      {/* Mitad derecha: iniciar sesión */}
      <section className="acceso-form-lado">
        <form method="post" action="/api/auth/login" className="acceso-form">
          <div>
            <h1>Iniciar sesión</h1>
            <p className="muted" style={{ margin: "4px 0 0" }}>Entra con tu correo de la empresa.</p>
          </div>
          <label htmlFor="email">Correo
            <input id="email" name="email" type="email" autoComplete="username" placeholder="nombre@gamonaltrasporti.com" required />
          </label>
          <label htmlFor="password">Contraseña
            <PasswordInput id="password" name="password" autoComplete="current-password" required />
          </label>
          {error && <p className="err acceso-error" role="alert">Correo o contraseña incorrectos.</p>}
          <button type="submit" className="acceso-boton">Entrar</button>
          <p className="muted acceso-pie">¿Olvidaste tu contraseña? Pide a un administrador que la restablezca.</p>
        </form>
        <p className="muted acceso-firma">GMNL Logística · OneSystec</p>
      </section>
    </main>
  );
}
