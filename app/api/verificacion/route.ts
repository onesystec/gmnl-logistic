import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { markReviewed, unmarkReviewed } from "@/lib/verificationDb";

// "Marcar revisado": solo anota que alguien miró el hallazgo. No cambia ningún dato de las fuentes.
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), 303);
  const back = (q = "") => NextResponse.redirect(new URL(`/verificacion${q}`, req.url), 303);
  if (session.role !== "admin" || !dbEnabled()) return back("?m=sin_permiso");
  const form = await req.formData();
  const id = String(form.get("id") ?? "").slice(0, 200);
  const titulo = String(form.get("titulo") ?? "").slice(0, 200);
  const ver = String(form.get("ver") ?? "") === "1" ? "?revisadas=1" : "";
  if (!id) return back();
  try {
    if (String(form.get("accion")) === "desmarcar") await unmarkReviewed(id, session.email);
    else await markReviewed(id, titulo, session.email);
  } catch {
    return back("?m=error");
  }
  return back(ver);
}
