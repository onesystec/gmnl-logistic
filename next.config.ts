import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["exceljs"], // se carga tal cual en el servidor, sin empaquetarlo
  // Identificador de esta versión dentro de la página, para compararlo con /api/version («Buscar actualizaciones»).
  env: { NEXT_PUBLIC_BUILD_ID: (process.env.VERCEL_GIT_COMMIT_SHA ?? "local").slice(0, 12) },
};

export default nextConfig;
