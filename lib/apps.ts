// Las aplicaciones de Emerson que el hub enlaza. Solo enlaces: el hub no guarda sus datos.
export type GmnlApp = { id: string; nombre: string; descripcion: string; url: string; color: string; logo: string };

export const APPS: GmnlApp[] = [
  {
    id: "one-driver-salute",
    nombre: "One Driver Salute",
    descripcion: "Reparto de farmacia: pedidos, rutas y entregas.",
    url: "https://gamonal-dryver-farmacia-frontend.vercel.app/login",
    color: "#2f7d32",
    logo: "/apps/farmacia.png",
  },
  {
    id: "one-driver-express",
    nombre: "ONE DRIVER Express",
    descripcion: "Servicios de transporte: choferes, vehículos y seguimiento.",
    url: "https://app-gamonal-trasporti-front.vercel.app/choferes",
    color: "#0f6e64",
    logo: "/apps/trasporti.png",
  },
  {
    id: "onetrack",
    nombre: "OneTrack",
    descripcion: "Seguimiento GPS de la flota de OneSystem.",
    url: "https://one-system-front-two.vercel.app/vehiculos",
    color: "#14212b",
    logo: "/apps/onetrack.png",
  },
  {
    id: "gamonal-finanzas",
    nombre: "Gamonal Finanzas",
    descripcion: "Finanzas, planilla y facturación de Gamonal.",
    url: "https://gamonal-finanzas.vercel.app",
    color: "#9a6200",
    logo: "/apps/finanzas.png",
  },
  {
    id: "my-secretary",
    nombre: "MY SECRETARY",
    descripcion: "Asistente personal: agenda, avisos y tareas.",
    url: "https://one-assistant.vercel.app/",
    color: "#b3261e",
    logo: "/apps/secretary.png",
  },
];
