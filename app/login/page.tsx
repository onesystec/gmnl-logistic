export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="login">
      <form method="post" action="/api/auth/login">
        <h1>GMNL Logistic</h1>
        <label htmlFor="email">Correo
          <input id="email" name="email" type="email" autoComplete="username" required />
        </label>
        <label htmlFor="password">Contraseña
          <input id="password" name="password" type="password" autoComplete="current-password" required />
        </label>
        {error && <p className="err" role="alert">Correo o contraseña incorrectos.</p>}
        <button type="submit">Entrar</button>
      </form>
    </main>
  );
}
