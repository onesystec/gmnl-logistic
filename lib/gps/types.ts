// Formato único de posición que el hub entrega a todas las apps, venga el GPS de donde venga.
export type VehiclePosition = {
  targa: string; // matrícula normalizada: sin espacios y en mayúsculas
  lat: number;
  lng: number;
  speed: number | null;
  speedUnit: string | null;
  ignition: boolean;
  direction: number | null;
  updatedAt: string | null; // ISO 8601
  provider: string; // "velocity" | "onetrack" | "mock"
};

export interface GpsProvider {
  readonly name: string;
  listPositions(): Promise<VehiclePosition[]>;
}

export const normalizeTarga = (targa: string | null | undefined) =>
  (targa ?? "").replace(/\s+/g, "").toUpperCase();
