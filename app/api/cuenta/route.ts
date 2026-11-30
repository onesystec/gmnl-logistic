import { NextResponse } from "next/server";
import { createToken, getSession, sessionCookie } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { authenticate, avatarValido, changeEmail, getUser, IDIOMAS, saveProfile, setAvatar } from "@/lib/users";
import { emailValido } from "@/lib/workers";

const texto = (v: FormDataEntryValue | null, max: number) => {
  const s = String(v ?? "").trim().slice(0, max);
  return s || null;
};

// Perfil del propio usuario: datos personales, foto y correo. Cada uno edita solo el suyo.
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), 303);
  const back = (code: string) => NextResponse.redirect(new URL(`/cuenta?m=${code}`, req.url), 303);
  if (!dbEnabled()) return back("sin_bd");
  const form = await req.formData();
  const acciones = form.getAll("accion").map(String);
  const accion = acciones[acciones.length - 1] ?? "";

  try {
    if (accion === "perfil") {
      const idioma = String(form.get("idioma") ?? "es");
      if (!IDIOMAS.some((i) => i.codigo === idioma)) return back("datos");
      await saveProfile(session.email, {
        nombre: texto(form.get("nombre"), 80), apellidos: texto(form.get("apellidos"), 80),
        telefono: texto(form.get("telefono"), 40), cargo: texto(form.get("cargo"), 80), idioma,
      });
      return back("perfil_ok");
    }
    if (accion === "avatar") {
      const foto = String(form.get("avatar") ?? "");
      if (!avatarValido(foto)) return back("foto_mala");
      await setAvatar(session.email, foto);
      return back("foto_ok");
    }
    if (accion === "quitar_avatar") {
      await setAvatar(session.email, null);
      return back("foto_quitada");
    }
    if (accion === "correo") {
      const nuevo = String(form.get("correo") ?? "").trim().toLowerCase();
      if (!emailValido(nuevo)) return back("correo_mal");
      if (nuevo === session.email.toLowerCase()) return back("correo_igual");
      // Cambiar el correo pide la contraseña actual.
      if (!(await authenticate(session.email, String(form.get("actual") ?? "")))) return back("actual_mal");
      if (await getUser(nuevo)) return back("correo_existe");
      await changeEmail(session.email, nuevo);
      const res = back("correo_ok");
      res.cookies.set(sessionCookie(createToken(nuevo, session.role))); // la sesión pasa a llevar el correo nuevo
      return res;
    }
  } catch {
    return back("error");
  }
  return back("datos");
}
