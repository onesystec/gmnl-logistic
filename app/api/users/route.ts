import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { createUser, deleteUser, passwordProblem, ROLES, setRole } from "@/lib/users";
import type { Role } from "@/lib/auth";

// Gestión de usuarios: solo para administradores. Se envía desde los formularios de /usuarios.
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), 303);
  const back = (code: string) => NextResponse.redirect(new URL(`/usuarios?m=${code}`, req.url), 303);
  if (session.role !== "admin") return back("sin_permiso");
  if (!dbEnabled()) return back("sin_bd");

  const form = await req.formData();
  const accion = String(form.get("accion") ?? "");
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const role = String(form.get("role") ?? "") as Role;
  if (!email) return back("datos");

  try {
    if (accion === "crear") {
      const password = String(form.get("password") ?? "");
      if (!ROLES.includes(role)) return back("datos");
      if (passwordProblem(password)) return back("corta");
      await createUser(email, role, password);
      return back("creado");
    }
    if (accion === "rol") {
      if (!ROLES.includes(role)) return back("datos");
      if (email === session.email.toLowerCase() && role !== "admin") return back("tu_rol");
      await setRole(email, role);
      return back("rol_ok");
    }
    if (accion === "borrar") {
      if (email === session.email.toLowerCase()) return back("tu_usuario");
      await deleteUser(email);
      return back("borrado");
    }
  } catch (e) {
    const dup = String((e as { message?: string })?.message ?? "").includes("duplicate");
    return back(dup ? "existe" : "error");
  }
  return back("datos");
}
