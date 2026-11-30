import { getSession } from "@/lib/auth";
import { plantillaFlota, plantillaTrabajadores } from "@/lib/importarXlsx";

// Plantilla .xlsx con ejemplo e instrucciones. Solo administradores.
export async function GET(_req: Request, ctx: { params: Promise<{ tipo: string }> }) {
  const session = await getSession();
  if (!session || session.role !== "admin") return new Response("No autorizado", { status: 401 });
  const { tipo } = await ctx.params;
  if (tipo !== "flota" && tipo !== "trabajadores") return new Response("No existe", { status: 404 });
  const buf = tipo === "flota" ? await plantillaFlota() : await plantillaTrabajadores();
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="plantilla-${tipo === "flota" ? "vehiculos" : "trabajadores"}.xlsx"`,
      "Cache-Control": "no-store",
    },
  });
}
