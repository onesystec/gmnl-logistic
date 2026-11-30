import { NextResponse } from "next/server";
import { createToken, getSession, sessionCookie } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { authenticate, passwordProblem, setPassword } from "@/lib/users";

// Cambio de contraseña del usuario con sesión: pide la actual y la nueva.
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), 303);
  const back = (code: string) => NextResponse.redirect(new URL(`/cuenta?m=${code}`, req.url), 303);

  if (!dbEnabled()) return back("sin_bd");
  const form = await req.formData();
  const actual = String(form.get("actual") ?? "");
  const nueva = String(form.get("nueva") ?? "");
  const repetir = String(form.get("repetir") ?? "");

  if (nueva !== repetir) return back("distintas");
  if (passwordProblem(nueva)) return back("corta");
  if (!(await authenticate(session.email, actual))) return back("actual_mal");
  await setPassword(session.email, nueva);
  const res = back("ok");
  res.cookies.set(sessionCookie(createToken(session.email, session.role))); // ya no hace falta cambiarla
  return res;
}
