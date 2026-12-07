// Elementos del menú lateral según el rol. Parte pura: «Trabajadores» va justo debajo de «Flota».
export type ItemMenu = { href: string; label: string; icono: string };

export function itemsMenu(role: string): ItemMenu[] {
  const admin = role === "admin";
  return [
    { href: "/panel", label: "Panel", icono: "panel" },
    { href: "/flota", label: "Flota", icono: "flota" },
    ...(admin ? [{ href: "/trabajadores", label: "Trabajadores", icono: "trabajadores" }] : []),
    { href: "/modulos/envios", label: "Envíos", icono: "envios" },
    { href: "/modulos/almacen", label: "Almacén", icono: "almacen" },
    ...(admin ? [{ href: "/modulos/facturacion", label: "Gamonal Finanzas", icono: "facturacion" }, { href: "/modulos/farmacia", label: "One Driver Salute", icono: "farmacia" }, { href: "/modulos/express", label: "One Driver Express", icono: "express" }] : []),
    { href: "/aplicaciones", label: "Aplicaciones", icono: "aplicaciones" },
    ...(role !== "lectura" ? [{ href: "/actividad", label: "Actividad", icono: "actividad" }] : []),
    ...(admin ? [{ href: "/verificacion", label: "Verificación", icono: "verificacion" }, { href: "/propagacion", label: "Propagación", icono: "propagacion" }] : []),
    { href: "/cuenta", label: "Mi cuenta", icono: "cuenta" },
  ];
}
