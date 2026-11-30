// Versión desplegada (commit de Vercel). La pantalla la compara con la suya para ofrecer «Actualizar ahora». No expone nada sensible.
export const dynamic = "force-dynamic";

export async function GET() {
  const version = process.env.VERCEL_GIT_COMMIT_SHA ?? process.env.NEXT_PUBLIC_BUILD_ID ?? "local";
  return new Response(JSON.stringify({ version: version.slice(0, 12) }), { headers: { "Content-Type": "application/json", "Cache-Control": "no-store, max-age=0" } });
}
