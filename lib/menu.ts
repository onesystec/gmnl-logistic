// Elementos del menú lateral según el rol. Parte pura: «Trabajadores» va justo debajo de «Flota».
// «Mi cuenta» no va en el menú: se abre desde el usuario, abajo. Envíos y Almacén quedan ocultos por ahora
// (sus datos ya llegan con las apps integradas); sus páginas siguen existiendo.
export type ItemMenu = { href: string; label: string; icono: string; match?: string[] };
export type Pestana = { href: string; label: string };

// Integraciones junta Verificación, Propagación y Actividad, con sus pestañas arriba.
export function pestanasIntegraciones(role: string): Pestana[] {
  const admin = role === "admin";
  return [
    ...(admin ? [{ href: "/verificacion", label: "Verificación" }, { href: "/propagacion", label: "Propagación" }] : []),
    ...(role !== "lectura" ? [{ href: "/actividad", label: "Actividad" }] : []),
  ];
}

export function itemsMenu(role: string): ItemMenu[] {
  const admin = role === "admin";
  const integraciones = pestanasIntegraciones(role);
  return [
    { href: "/panel", label: "Panel", icono: "panel" },
    { href: "/flota", label: "Flota", icono: "flota" },
    ...(admin ? [{ href: "/trabajadores", label: "Trabajadores", icono: "trabajadores" }] : []),
    ...(admin
      ? [
          { href: "/modulos/facturacion", label: "Gamonal Finanzas", icono: "facturacion" },
          { href: "/modulos/farmacia", label: "One Driver Salute", icono: "farmacia" },
          { href: "/modulos/express", label: "One Driver Express", icono: "express" },
          { href: "/modulos/onetrack", label: "OneTrack", icono: "onetrack" },
        ]
      : []),
    { href: "/aplicaciones", label: "Aplicaciones", icono: "aplicaciones" },
    ...(integraciones.length
      ? [{ href: integraciones[0].href, label: "Integraciones", icono: "verificacion", match: integraciones.map((p) => p.href) }]
      : []),
  ];
}
