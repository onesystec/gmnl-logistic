// Iconos del menú lateral (trazo simple, heredan el color del texto).
const P = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;

const wrap = (children: React.ReactNode) => (
  <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true" focusable="false" {...P}>{children}</svg>
);

export const ICONOS: Record<string, React.ReactNode> = {
  panel: wrap(<><rect x="3" y="3" width="7" height="9" rx="1.5" /><rect x="14" y="3" width="7" height="5" rx="1.5" /><rect x="14" y="12" width="7" height="9" rx="1.5" /><rect x="3" y="16" width="7" height="5" rx="1.5" /></>),
  flota: wrap(<><path d="M2 6h11v10H2z" /><path d="M13 9h4l3 3v4h-7z" /><circle cx="6.5" cy="17.5" r="1.8" /><circle cx="16.5" cy="17.5" r="1.8" /></>),
  envios: wrap(<><path d="M21 8 12 3 3 8l9 5z" /><path d="M3 8v8l9 5 9-5V8" /><path d="M12 13v8" /></>),
  almacen: wrap(<><path d="M3 10 12 4l9 6" /><path d="M5 10v10h14V10" /><path d="M9 20v-6h6v6" /></>),
  facturacion: wrap(<><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></>),
  aplicaciones: wrap(<><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>),
  actividad: wrap(<path d="M3 12h4l3-8 4 16 3-8h4" />),
  trabajadores: wrap(<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6" /><path d="M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.4c2 .8 3.5 2.6 3.5 5.6" /></>),
  propagacion: wrap(<><circle cx="6" cy="6" r="2.5" /><circle cx="18" cy="18" r="2.5" /><circle cx="18" cy="6" r="2.5" /><path d="M8.5 6h7M6 8.5v4a4 4 0 0 0 4 4h5.5" /></>),
  verificacion: wrap(<><path d="M12 3 4 6v6c0 4.5 3.3 7.6 8 9 4.7-1.4 8-4.5 8-9V6z" /><path d="m8.5 12 2.5 2.5 4.5-5" /></>),
  farmacia: wrap(<><rect x="3" y="3" width="18" height="18" rx="4" /><path d="M12 7.5v9M7.5 12h9" /></>),
  express: wrap(<><path d="M3 7h11v9H3z" /><path d="M14 10h4l3 3v3h-7" /><circle cx="7" cy="17.5" r="1.7" /><circle cx="17" cy="17.5" r="1.7" /><path d="M1 10h4M1 13h3" /></>),
  onetrack: wrap(<><circle cx="12" cy="11" r="3" /><path d="M12 21s-7-5.7-7-11a7 7 0 0 1 14 0c0 5.3-7 11-7 11z" /><path d="M4.5 4.5a10.5 10.5 0 0 0 0 13M19.5 4.5a10.5 10.5 0 0 1 0 13" opacity=".55" /></>),
  cuenta: wrap(<><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4 3.6-7 8-7s8 3 8 7" /></>),
};
