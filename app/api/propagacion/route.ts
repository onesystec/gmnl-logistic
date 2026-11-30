import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { dbEnabled } from "@/lib/db";
import { parseRegla } from "@/lib/propagation";
import { addRule, deleteRule, procesarPendientes, reintentar, setRuleActive } from "@/lib/propagationDb";

// Reglas de propagación y cola de entregas: solo administradores.
export async function POST(req: Request) {
  const session = await getSession();
  if (!session) return NextResponse.redirect(new URL("/login", req.url), 303);
  const back = (code: string) => NextResponse.redirect(new URL(`/propagacion?m=${code}`, req.url), 303);
  if (session.role !== "admin") return back("sin_permiso");
  if (!dbEnabled()) return back("sin_bd");
  const form = await req.formData();
  const accion = String(form.get("accion") ?? "");
  const id = Number(form.get("id"));
  try {
    if (accion === "crear") {
      const r = parseRegla(String(form.get("entidad") ?? ""), String(form.get("origen") ?? ""), String(form.get("destino") ?? ""));
      if (!r) return back("datos");
      await addRule(r.entidad, r.origen, r.destino, session.email);
      return back("creada");
    }
    if (accion === "procesar") {
      const r = await procesarPendientes(50);
      return back(`procesado_${r.ok}_${r.fallo}_${r.conflicto}`);
    }
    if (!Number.isInteger(id) || id <= 0) return back("datos");
    if (accion === "activar" || accion === "desactivar") {
      await setRuleActive(id, accion === "activar", session.email);
      return back("ok");
    }
    if (accion === "borrar") {
      await deleteRule(id, session.email);
      return back("ok");
    }
    if (accion === "reintentar") {
      await reintentar(id);
      const r = await procesarPendientes(50);
      return back(`procesado_${r.ok}_${r.fallo}_${r.conflicto}`);
    }
  } catch (e) {
    return back(String((e as { message?: string })?.message ?? "").includes("duplicate") ? "existe" : "error");
  }
  return back("datos");
}
