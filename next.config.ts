import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  poweredByHeader: false,
  serverExternalPackages: ["exceljs"], // se carga tal cual en el servidor, sin empaquetarlo
};

export default nextConfig;
