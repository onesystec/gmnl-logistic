import type { Metadata, Viewport } from "next";
import "./globals.css";
import FormGuard from "@/components/FormGuard";
import { SCRIPT_TEMA } from "@/lib/tema";
import { Inter } from "next/font/google";

// Letra moderna y muy legible en tamaños pequeños (listas y tablas). Se descarga al compilar y se sirve desde la propia app.
const inter = Inter({ subsets: ["latin"], display: "swap", variable: "--fuente" });

export const metadata: Metadata = {
  title: "GMNL Logística",
  description: "Torre de control de la flota de Gamonal Trasporti",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, colorScheme: "light dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning className={inter.variable}>
      <head>
        {/* Pone el modo y el tema antes de pintar, para que no parpadee. Texto fijo, sin datos del usuario. */}
        <script dangerouslySetInnerHTML={{ __html: SCRIPT_TEMA }} />
      </head>
      <body>
        {children}
        <FormGuard />
      </body>
    </html>
  );
}
