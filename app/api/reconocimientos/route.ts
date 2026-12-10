import { NextResponse } from "next/server";
import { getSession } from "@/lib/auth";
import { audit } from "@/lib/auditDb";
import { dbEnabled } from "@/lib/db";
import { addReconocimiento, deleteReconocimiento } from "@/lib/reconocimientosDb";
import { getWorker } from "@/lib/workersDb";

// Crear o borrar un reconocimiento (formulario). Solo administración. Vuelve al mes del reconocimiento.
export async function POST(req: Request) {
  const s = await getSession();
  const volver = (mes: string, m: string) => NextResponse.redirect(new URL(`/trabajadores/cumpleanos?mes=${mes}&m=${m}`, req.url), 303);
  const form = await req.formData();
  const fecha = String(form.get("fecha") ?? "");
  const mes = /^\d{4}-\d{2}/.test(fecha) ? fecha.slice(0, 7) : String(form.get("mes") ?? "").slice(0, 7);
  if (!s || s.mc || s.role !== "admin") return volver(mes, "sin_permiso");
  if (!dbEnabled()) return volver(mes, "sin_bd");
  try {
    if (form.get("accion") === "borrar") {
      const id = Number(form.get("id"));
      if (!Number.isInteger(id) || id <= 0) return volver(mes, "datos");
      const r = await deleteReconocimiento(id);
      if (r) await audit({ usuario: s.email, entidad: "reconocimiento", entidadId: String(r.trabajadorId), accion: "borrar", antes: { fecha: r.fecha, titulo: r.titulo } });
      return volver(mes, "rec_borrado");
    }
    const trabajadorId = Number(form.get("trabajador_id"));
    const titulo = String(form.get("titulo") ?? "").trim().slice(0, 80);
    const detalle = String(form.get("detalle") ?? "").trim().slice(0, 400) || null;
    if (!Number.isInteger(trabajadorId) || trabajadorId <= 0 || !/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !titulo) return volver(mes, "datos");
    if (!(await getWorker(trabajadorId))) return volver(mes, "datos");
    await addReconocimiento(trabajadorId, fecha, titulo, detalle, s.email);
    await audit({ usuario: s.email, entidad: "reconocimiento", entidadId: String(trabajadorId), accion: "crear", despues: { fecha, titulo } });
    return volver(mes, "rec_ok");
  } catch {
    return volver(mes, "error");
  }
}
