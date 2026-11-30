// Resumen de la flota para el panel: cuántos camiones están en marcha, parados o sin señal, y qué alertas hay.
export type FleetPosition = {
  targa: string;
  speed: number | null;
  speedUnit?: string | null;
  stale: boolean;
};

export type Alert = {
  tipo: "sin_senal" | "exceso_velocidad";
  targa: string;
  mensaje: string;
};

export type FleetSummary = {
  total: number;
  enMarcha: number;
  parados: number;
  sinSenal: number;
  alertas: Alert[];
};

export const DEFAULT_SPEED_LIMIT_KMH = 90;

// Lee el límite de velocidad del entorno (SPEED_LIMIT_KMH). Si no es un número válido, usa 90.
export function speedLimit(raw: string | undefined = process.env.SPEED_LIMIT_KMH): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_SPEED_LIMIT_KMH;
}

export function summarizeFleet(positions: FleetPosition[], limitKmh: number = speedLimit()): FleetSummary {
  const out: FleetSummary = { total: positions.length, enMarcha: 0, parados: 0, sinSenal: 0, alertas: [] };
  for (const p of positions) {
    if (p.stale) {
      out.sinSenal += 1;
      out.alertas.push({ tipo: "sin_senal", targa: p.targa, mensaje: `${p.targa} sin señal GPS` });
      continue;
    }
    const speed = p.speed ?? 0;
    if (speed > 0) out.enMarcha += 1;
    else out.parados += 1;
    const unit = (p.speedUnit ?? "km/h").toLowerCase();
    if (unit === "km/h" && speed > limitKmh) {
      out.alertas.push({
        tipo: "exceso_velocidad",
        targa: p.targa,
        mensaje: `${p.targa} va a ${Math.round(speed)} km/h (límite ${limitKmh})`,
      });
    }
  }
  return out;
}
