import PasswordInput from "@/components/PasswordInput";
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="login">
      <form method="post" action="/api/auth/login">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" width={96} height={96} alt="GMNL Logística" style={{ alignSelf: "center" }} />
        <h1 style={{ textAlign: "center" }}>GMNL Logística</h1>
        <label htmlFor="email">Correo
          <input id="email" name="email" type="email" autoComplete="username" required />
        </label>
        <label htmlFor="password">Contraseña
          <PasswordInput id="password" name="password" autoComplete="current-password" required />
        </label>
        {error && <p className="err" role="alert">Correo o contraseña incorrectos.</p>}
        <button type="submit">Entrar</button>
      </form>
    </main>
  );
}
