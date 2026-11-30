import type { Metadata, Viewport } from "next";
import "./globals.css";
import FormGuard from "@/components/FormGuard";
import { SCRIPT_TEMA } from "@/lib/tema";

export const metadata: Metadata = {
  title: "GMNL Logística",
  description: "Torre de control de la flota de Gamonal Trasporti",
};
export const viewport: Viewport = { width: "device-width", initialScale: 1, colorScheme: "light dark" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" suppressHydrationWarning>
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
