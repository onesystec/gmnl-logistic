import type { VehiclePosition } from "./gps/types";
import type { Chofer, Uso } from "./trasporti";

// Cruce de fuentes: marca incoherencias entre el GPS, la lista de Flota, Trasporti y Trabajadores. NO modifica nada: solo mira.

export type Severidad = "alta" | "media" | "baja";

export type Hallazgo = {
  id: string; // estable: sirve para "marcar revisado"
  tipo: string;
  severidad: Severidad;
  titulo: string;
  detalle: string;
  fuentes: { fuente: string; dice: string }[];
};

export type GpsFuente = { proveedor: string; ok: boolean; posiciones: VehiclePosition[] };
export type VehiculoFlota = { targa: string; activo: boolean; apps: string[]; gpsProvider: string | null; docs?: { tipo: string; vence: string | null }[] };
export type TrabajadorFuente = {
  id: number; nombre: string; apellidos: string | null; telefono: string | null; email: string | null;
  trasportiId: string | null; activo: boolean; vehiculoHabitual: string | null;
  docs?: { tipo: string; vence: string | null }[]; // documentos personales (solo tipo y vencimiento)
};
export type Entrada = {
  ahora: Date;
  gps: GpsFuente[];
  flota: VehiculoFlota[];
  trasporti: { choferes: Chofer[]; servicios: Uso[] } | null; // null: no conectado, no se cruza con Trasporti
  trabajadores: TrabajadorFuente[];
  km?: { targa: string; dia: string; km: number; prueba: boolean }[]; // km de los últimos días (opcional)
};

export const KM_MAX_DIA = 1500;
export const UMBRALES = { distanciaKm: 2, diferenciaMinutos: 15, antiguaHoras: 24, futuroMinutos: 10 };

// Matrícula "canónica": solo letras y números en mayúsculas. Así "ab-123 cd" y "AB123CD" son la misma.
export const canon = (t: string | null | undefined) => String(t ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");

export function kmEntre(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const R = 6371;
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

const sinAcentos = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "");
export const nombreCanon = (s: string | null | undefined) => sinAcentos(String(s ?? "")).toLowerCase().replace(/\s+/g, " ").trim();
// Teléfono: solo dígitos y los últimos 9, para que "+39 333 123 4567" y "3331234567" coincidan.
export const telCanon = (s: string | null | undefined) => {
  const d = String(s ?? "").replace(/\D/g, "");
  return d.length >= 9 ? d.slice(-9) : d;
};

const SEV: Record<Severidad, number> = { alta: 0, media: 1, baja: 2 };
const fmtMin = (ms: number) => `${Math.round(ms / 60000)} min`;

export function verificar(e: Entrada): Hallazgo[] {
  const out: Hallazgo[] = [];
  const add = (h: Hallazgo) => out.push(h);
  const ahora = e.ahora.getTime();

  // ---- Matrículas por fuente (clave canónica -> formas tal cual vienen) ----
  type Presencia = { gps: Map<string, VehiclePosition>; flota: boolean; trasporti: boolean; formas: Set<string> };
  const mapa = new Map<string, Presencia>();
  const entrada = (t: string) => {
    const k = canon(t);
    if (!k) return null;
    if (!mapa.has(k)) mapa.set(k, { gps: new Map(), flota: false, trasporti: false, formas: new Set() });
    return mapa.get(k)!;
  };
  for (const f of e.gps) for (const p of f.posiciones) {
    const x = entrada(p.targa);
    if (x) { if (!x.gps.has(f.proveedor)) x.gps.set(f.proveedor, p); x.formas.add(`${f.proveedor}: ${p.targa}`); }
  }
  for (const v of e.flota) { const x = entrada(v.targa); if (x) { x.flota = true; x.formas.add(`Flota: ${v.targa}`); } }
  if (e.trasporti) {
    for (const s of e.trasporti.servicios) for (const t of [s.placa, s.placaFinal]) {
      if (!t) continue;
      const x = entrada(t);
      if (x) { x.trasporti = true; x.formas.add(`Trasporti: ${t}`); }
    }
    for (const c of e.trasporti.choferes) if (c.vehiculoHabitual) {
      const x = entrada(c.vehiculoHabitual);
      if (x) { x.trasporti = true; x.formas.add(`Trasporti: ${c.vehiculoHabitual}`); }
    }
  }

  for (const [k, p] of mapa) {
    // 1. Formato distinto de la misma matrícula
    const distintas = new Set([...p.formas].map((s) => s.slice(s.indexOf(": ") + 2)));
    if (distintas.size > 1) {
      add({
        id: `placa_formato:${k}`, tipo: "placa_formato", severidad: "media",
        titulo: `La matrícula ${k} se escribe distinto según la fuente`,
        detalle: "Puede hacer que el mismo vehículo se cuente dos veces o no se encuentre. Conviene unificar cómo se escribe.",
        fuentes: [...p.formas].map((f) => ({ fuente: f.slice(0, f.indexOf(": ")), dice: f.slice(f.indexOf(": ") + 2) })),
      });
    }
    // 2. En unas fuentes sí y en otras no
    const hayGps = p.gps.size > 0;
    const faltas: string[] = [];
    if (hayGps && !p.flota) faltas.push("No está en la lista de Flota");
    if (p.flota && !hayGps) faltas.push("Está en Flota pero ningún GPS la da");
    if (e.trasporti && p.trasporti && !p.flota) faltas.push("Trasporti la usa y no está en Flota");
    if (e.trasporti && p.flota && !p.trasporti) faltas.push("Está en Flota y Trasporti no la usa");
    if (faltas.length) {
      add({
        id: `placa_en_una_fuente:${k}`, tipo: "placa_en_una_fuente", severidad: "baja",
        titulo: `La matrícula ${k} no coincide entre fuentes`,
        detalle: faltas.join(". ") + ".",
        fuentes: [
          { fuente: "GPS", dice: hayGps ? `Sí (${[...p.gps.keys()].join(", ")})` : "No" },
          { fuente: "Flota", dice: p.flota ? "Sí" : "No" },
          ...(e.trasporti ? [{ fuente: "Trasporti", dice: p.trasporti ? "Sí" : "No" }] : []),
        ],
      });
    }
    // 3. Mismo vehículo en varios proveedores de GPS: posiciones o horas que no cuadran
    if (p.gps.size > 1) {
      const lista = [...p.gps.entries()];
      let maxKm = 0;
      let maxMs = 0;
      for (let i = 0; i < lista.length; i++) for (let j = i + 1; j < lista.length; j++) {
        maxKm = Math.max(maxKm, kmEntre(lista[i][1], lista[j][1]));
        const ta = lista[i][1].updatedAt ? Date.parse(lista[i][1].updatedAt as string) : NaN;
        const tb = lista[j][1].updatedAt ? Date.parse(lista[j][1].updatedAt as string) : NaN;
        if (!Number.isNaN(ta) && !Number.isNaN(tb)) maxMs = Math.max(maxMs, Math.abs(ta - tb));
      }
      const fuentes = lista.map(([prov, pos]) => ({
        fuente: prov, dice: `${pos.lat.toFixed(4)}, ${pos.lng.toFixed(4)} · ${pos.updatedAt ?? "sin hora"}`,
      }));
      if (maxKm > UMBRALES.distanciaKm) {
        add({
          id: `gps_distancia:${k}`, tipo: "gps_distancia", severidad: "alta",
          titulo: `${k}: dos GPS la sitúan a ${maxKm.toFixed(1)} km de distancia`,
          detalle: `Más de ${UMBRALES.distanciaKm} km entre proveedores para el mismo vehículo: puede ser una matrícula cruzada entre dos vehículos o un GPS mal instalado.`,
          fuentes,
        });
      }
      if (maxMs > UMBRALES.diferenciaMinutos * 60000) {
        add({
          id: `gps_hora:${k}`, tipo: "gps_hora", severidad: "media",
          titulo: `${k}: los GPS tienen horas distintas (${fmtMin(maxMs)})`,
          detalle: `Más de ${UMBRALES.diferenciaMinutos} minutos de diferencia entre proveedores: uno de los dos puede estar sin actualizar.`,
          fuentes,
        });
      }
    }
  }

  // 4. Posiciones imposibles, antiguas o en el futuro
  for (const f of e.gps) for (const p of f.posiciones) {
    const fuente = [{ fuente: f.proveedor, dice: `${p.targa}: ${p.lat}, ${p.lng} · ${p.updatedAt ?? "sin hora"}` }];
    const k = canon(p.targa);
    if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng) || Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180 || (p.lat === 0 && p.lng === 0)) {
      add({ id: `gps_fuera_rango:${f.proveedor}:${k}`, tipo: "gps_fuera_rango", severidad: "alta", titulo: `${k}: posición imposible en ${f.proveedor}`, detalle: "Coordenadas fuera de rango o (0, 0).", fuentes: fuente });
      continue;
    }
    const t = p.updatedAt ? Date.parse(p.updatedAt) : NaN;
    if (Number.isNaN(t)) {
      add({ id: `gps_sin_hora:${f.proveedor}:${k}`, tipo: "gps_sin_hora", severidad: "media", titulo: `${k}: ${f.proveedor} no da la hora de la posición`, detalle: "Sin hora no se puede saber si el dato es reciente.", fuentes: fuente });
    } else if (t - ahora > UMBRALES.futuroMinutos * 60000) {
      add({ id: `gps_futuro:${f.proveedor}:${k}`, tipo: "gps_futuro", severidad: "media", titulo: `${k}: hora en el futuro en ${f.proveedor}`, detalle: "La hora del GPS va adelantada: puede dar falsas alertas.", fuentes: fuente });
    } else if (ahora - t > UMBRALES.antiguaHoras * 3600_000) {
      add({ id: `gps_antigua:${f.proveedor}:${k}`, tipo: "gps_antigua", severidad: "baja", titulo: `${k}: última posición de ${f.proveedor} de hace más de ${UMBRALES.antiguaHoras} h`, detalle: "El equipo lleva más de un día sin comunicar.", fuentes: fuente });
    }
  }

  // 5. Flota: asignado a una app sin GPS, o proveedor elegido que no da su posición
  const conPos = new Map<string, Set<string>>();
  for (const f of e.gps) for (const p of f.posiciones) {
    const k = canon(p.targa);
    if (!conPos.has(k)) conPos.set(k, new Set());
    conPos.get(k)!.add(f.proveedor);
  }
  for (const v of e.flota) {
    if (!v.activo) continue;
    const k = canon(v.targa);
    const provs = conPos.get(k);
    if (v.apps.length > 0 && !provs && !v.gpsProvider) {
      add({
        id: `asignado_sin_gps:${k}`, tipo: "asignado_sin_gps", severidad: "media",
        titulo: `${k} está activado en ${v.apps.length} app(s) y no tiene GPS`,
        detalle: "Las apps lo reciben sin posición. Elige un proveedor de GPS en su ficha o quítalo de las apps.",
        fuentes: [{ fuente: "Flota", dice: `Visible en: ${v.apps.join(", ")}` }, { fuente: "GPS", dice: "Ningún proveedor lo da" }],
      });
    }
    if (v.gpsProvider && provs && !provs.has(v.gpsProvider)) {
      add({
        id: `proveedor_sin_posicion:${k}`, tipo: "proveedor_sin_posicion", severidad: "media",
        titulo: `${k}: el proveedor elegido (${v.gpsProvider}) no tiene su posición`,
        detalle: `Se usa otro porque ${v.gpsProvider} no la da (la dan: ${[...provs].join(", ")}).`,
        fuentes: [{ fuente: "Flota", dice: `Proveedor elegido: ${v.gpsProvider}` }, { fuente: "GPS", dice: `Lo dan: ${[...provs].join(", ")}` }],
      });
    }
  }

  // 6. Servicios de Trasporti con un vehículo que no existe en Flota ni en el GPS
  if (e.trasporti) {
    const conocidas = new Set<string>([...e.flota.map((v) => canon(v.targa)), ...conPos.keys()]);
    const vistas = new Set<string>();
    for (const s of e.trasporti.servicios) for (const t of [s.placa, s.placaFinal]) {
      const k = canon(t);
      if (!k || conocidas.has(k) || vistas.has(k)) continue;
      vistas.add(k);
      add({
        id: `servicio_vehiculo_desconocido:${k}`, tipo: "servicio_vehiculo_desconocido", severidad: "media",
        titulo: `Servicios con la matrícula ${k}, que no está en Flota ni en el GPS`,
        detalle: "Puede ser un vehículo que falta en la lista o una matrícula mal escrita en el servicio.",
        fuentes: [{ fuente: "Trasporti", dice: `Servicio ${s.servicioId}: ${t}` }, { fuente: "Flota / GPS", dice: "No aparece" }],
      });
    }
  }

  // 7. Personal: duplicados y datos que no coinciden con Trasporti
  const porNombre = new Map<string, TrabajadorFuente[]>();
  for (const w of e.trabajadores) {
    const n = nombreCanon(`${w.nombre} ${w.apellidos ?? ""}`);
    if (!n) continue;
    porNombre.set(n, [...(porNombre.get(n) ?? []), w]);
  }
  for (const [n, lista] of porNombre) if (lista.length > 1) {
    add({
      id: `trabajador_duplicado:${n}`, tipo: "trabajador_duplicado", severidad: "media",
      titulo: `Hay ${lista.length} trabajadores con el mismo nombre: ${lista[0].nombre}${lista[0].apellidos ? " " + lista[0].apellidos : ""}`,
      detalle: "Puede ser la misma persona dada de alta dos veces (por ejemplo, una importada de Trasporti y otra a mano).",
      fuentes: lista.map((w) => ({ fuente: "Trabajadores", dice: `#${w.id} · ${w.email ?? "sin correo"} · ${w.telefono ?? "sin teléfono"}${w.trasportiId ? " · de Trasporti" : ""}` })),
    });
  }
  if (e.trasporti) {
    const porId = new Map(e.trasporti.choferes.map((c) => [String(c.id), c]));
    const choferesPorNombre = new Map<string, Chofer[]>();
    for (const c of e.trasporti.choferes) {
      const n = nombreCanon(c.nombre);
      choferesPorNombre.set(n, [...(choferesPorNombre.get(n) ?? []), c]);
    }
    for (const [n, lista] of choferesPorNombre) if (n && lista.length > 1) {
      add({
        id: `chofer_duplicado_trasporti:${n}`, tipo: "chofer_duplicado_trasporti", severidad: "media",
        titulo: `Trasporti tiene ${lista.length} choferes con el mismo nombre: ${lista[0].nombre}`,
        detalle: "Puede ser un duplicado en Trasporti.",
        fuentes: lista.map((c) => ({ fuente: "Trasporti", dice: `#${c.id} · ${c.telefono ?? "sin teléfono"}` })),
      });
    }
    for (const w of e.trabajadores) {
      if (!w.trasportiId) continue;
      const c = porId.get(w.trasportiId);
      const nombre = `${w.nombre}${w.apellidos ? " " + w.apellidos : ""}`;
      if (!c) {
        add({
          id: `trabajador_sin_chofer:${w.id}`, tipo: "trabajador_sin_chofer", severidad: "baja",
          titulo: `${nombre} viene de Trasporti pero ya no figura allí`,
          detalle: "Importado como chofer de Trasporti #" + w.trasportiId + ", que Trasporti ya no devuelve.",
          fuentes: [{ fuente: "Trabajadores", dice: `Chofer Trasporti #${w.trasportiId}` }, { fuente: "Trasporti", dice: "No aparece" }],
        });
        continue;
      }
      if (telCanon(w.telefono) && telCanon(c.telefono) && telCanon(w.telefono) !== telCanon(c.telefono)) {
        add({
          id: `telefono_distinto:${w.id}`, tipo: "telefono_distinto", severidad: "media",
          titulo: `${nombre}: el teléfono no coincide con Trasporti`,
          detalle: "El perfil del hub y la ficha del chofer en Trasporti tienen teléfonos distintos.",
          fuentes: [{ fuente: "Trabajadores", dice: w.telefono ?? "—" }, { fuente: "Trasporti", dice: c.telefono ?? "—" }],
        });
      }
      if (nombreCanon(w.nombre) && nombreCanon(c.nombre) !== nombreCanon(`${w.nombre} ${w.apellidos ?? ""}`) && nombreCanon(c.nombre) !== nombreCanon(w.nombre)) {
        add({
          id: `nombre_distinto:${w.id}`, tipo: "nombre_distinto", severidad: "baja",
          titulo: `${nombre}: el nombre no coincide con el chofer de Trasporti`,
          detalle: "Mismo chofer enlazado, nombres distintos.",
          fuentes: [{ fuente: "Trabajadores", dice: nombre }, { fuente: "Trasporti", dice: c.nombre }],
        });
      }
      if (canon(w.vehiculoHabitual) && canon(c.vehiculoHabitual) && canon(w.vehiculoHabitual) !== canon(c.vehiculoHabitual)) {
        add({
          id: `vehiculo_habitual_distinto:${w.id}`, tipo: "vehiculo_habitual_distinto", severidad: "media",
          titulo: `${nombre}: el vehículo habitual no coincide con Trasporti`,
          detalle: "Dos fuentes dicen que el chofer usa vehículos distintos.",
          fuentes: [{ fuente: "Trabajadores", dice: w.vehiculoHabitual ?? "—" }, { fuente: "Trasporti", dice: c.vehiculoHabitual ?? "—" }],
        });
      }
    }
  }

  // ---- Documentos personales vencidos o por vencer (30 días): solo tipo y fecha, nunca números ni archivos ----
  for (const w of e.trabajadores) {
    if (!w.activo) continue;
    const nombre = [w.nombre, w.apellidos].filter(Boolean).join(" ");
    for (const d of w.docs ?? []) {
      if (!d.vence) continue;
      const dias = Math.floor((Date.parse(`${d.vence}T00:00:00Z`) - Date.UTC(e.ahora.getUTCFullYear(), e.ahora.getUTCMonth(), e.ahora.getUTCDate())) / 86_400_000);
      if (Number.isNaN(dias) || dias > 30) continue;
      add({
        id: `pdoc_${dias < 0 ? "vencido" : "por_vencer"}:${d.tipo}:${w.id}`, tipo: dias < 0 ? "pdoc_vencido" : "pdoc_por_vencer", severidad: dias < 0 ? "alta" : "media",
        titulo: `${nombre}: ${d.tipo.replace(/_/g, " ")} ${dias < 0 ? `vencido hace ${-dias} día(s)` : dias === 0 ? "vence hoy" : `vence en ${dias} día(s)`}`,
        detalle: "Sube el documento nuevo en la ficha del trabajador: se lee solo y el anterior queda en el historial.",
        fuentes: [{ fuente: "Trabajadores", dice: `${d.tipo}: ${d.vence}` }],
      });
    }
  }

  // ---- Documentos del vehículo vencidos o por vencer (30 días) ----
  for (const v of e.flota) {
    if (!v.activo) continue;
    for (const d of v.docs ?? []) {
      if (!d.vence) continue;
      const dias = Math.floor((Date.parse(`${d.vence}T00:00:00Z`) - Date.UTC(e.ahora.getUTCFullYear(), e.ahora.getUTCMonth(), e.ahora.getUTCDate())) / 86_400_000);
      if (Number.isNaN(dias) || dias > 30) continue;
      add({
        id: `doc_${dias < 0 ? "vencido" : "por_vencer"}:${d.tipo}:${canon(v.targa)}`, tipo: dias < 0 ? "doc_vencido" : "doc_por_vencer", severidad: dias < 0 ? "alta" : "media",
        titulo: `${v.targa}: ${d.tipo} ${dias < 0 ? `vencido hace ${-dias} día(s)` : dias === 0 ? "vence hoy" : `vence en ${dias} día(s)`}`,
        detalle: "Sube el documento nuevo en la ficha del vehículo: se lee solo y se guarda el anterior en el historial.",
        fuentes: [{ fuente: "Flota", dice: `${d.tipo}: ${d.vence}` }],
      });
    }
  }

  // ---- Km por día (solo datos reales; los de prueba no se cruzan) ----
  if (e.km?.length) {
    const fichas = new Set(e.flota.map((v) => canon(v.targa)));
    const sinFicha = new Map<string, number>();
    for (const f of e.km) {
      if (f.prueba) continue;
      const k = canon(f.targa);
      if (!fichas.has(k)) sinFicha.set(k, (sinFicha.get(k) ?? 0) + f.km);
      if (f.km > KM_MAX_DIA) {
        add({
          id: `km_absurdo:${k}:${f.dia}`, tipo: "km_absurdo", severidad: "alta",
          titulo: `${k}: ${Math.round(f.km)} km en un solo día (${f.dia})`,
          detalle: `Más de ${KM_MAX_DIA} km en un día no es posible: revisa el GPS o la matrícula.`,
          fuentes: [{ fuente: "OneTrack", dice: `${f.km} km el ${f.dia}` }],
        });
      }
    }
    for (const [k, total] of sinFicha) {
      add({
        id: `km_sin_ficha:${k}`, tipo: "km_sin_ficha", severidad: "media",
        titulo: `${k}: tiene km en OneTrack pero no tiene ficha en Flota`,
        detalle: "Crea el vehículo en Flota (o corrige la matrícula) para que sus km se vean en su ficha.",
        fuentes: [{ fuente: "OneTrack", dice: `${Math.round(total)} km` }, { fuente: "Flota", dice: "sin ficha" }],
      });
    }
  }

  return out.sort((a, b) => SEV[a.severidad] - SEV[b.severidad] || a.titulo.localeCompare(b.titulo));
}

export const contarPendientes = (hallazgos: Hallazgo[], revisadas: Set<string>) => hallazgos.filter((h) => !revisadas.has(h.id)).length;
