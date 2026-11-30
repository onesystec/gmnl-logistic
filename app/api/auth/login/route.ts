import { NextResponse } from "next/server";
import { createToken, sessionCookie } from "@/lib/auth";
import { authenticate } from "@/lib/users";

// Límite sencillo de intentos por IP (en memoria; suficiente para una sola instancia).
const attempts = new Map<string, { n: number; reset: number }>();
const WINDOW_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 10;

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0].trim() ?? "local";
  const now = Date.now();
  const rec = attempts.get(ip);
  if (rec && rec.reset > now && rec.n >= MAX_ATTEMPTS) {
    return NextResponse.json({ error: "Demasiados intentos. Espera unos minutos." }, { status: 429 });
  }

  const form = await req.formData();
  const user = await authenticate(String(form.get("email") ?? ""), String(form.get("password") ?? ""));
  if (!user) {
    attempts.set(ip, { n: (rec && rec.reset > now ? rec.n : 0) + 1, reset: rec && rec.reset > now ? rec.reset : now + WINDOW_MS });
    return NextResponse.redirect(new URL("/login?error=1", req.url), 303);
  }
  attempts.delete(ip);
  const res = NextResponse.redirect(new URL(user.mustChange ? "/cuenta?m=primer_ingreso" : "/", req.url), 303);
  res.cookies.set(sessionCookie(createToken(user.email, user.role, Date.now(), user.mustChange)));
  return res;
}
