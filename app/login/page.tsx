import PasswordInput from "@/components/PasswordInput";
export default async function LoginPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return (
    <main className="login">
      <form method="post" action="/api/auth/login">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/logo.png" width={96} height={96} alt="GMNL Logística" style={{ alignSelf: "center" }} />
        <h1 style={{ textAlign: "center" }}>GMNL Logística</h1>
        <svg className="login-ilustracion" viewBox="0 0 240 70" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
          <path d="M6 58h228" opacity=".35" />
          <path d="M40 58V38l12-8h30v28" />
          <path d="M88 58V30h40l16 14v14" />
          <circle cx="62" cy="58" r="6" /><circle cx="126" cy="58" r="6" />
          <path d="M150 58V24l16-8 16 8v34M150 40h32M158 58V46h16v12" />
          <path d="M196 58V34l14-6 14 6v24" /><path d="M200 22l10-8 10 8" opacity=".5" />
        </svg>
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
