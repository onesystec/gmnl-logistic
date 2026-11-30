import type { GpsProvider, VehiclePosition } from "./types";

// Datos ficticios alrededor de Pioltello (Milán) para probar sin credenciales.
const BASE: Omit<VehiclePosition, "lat" | "lng" | "speed" | "updatedAt">[] = [
  { targa: "AB123CD", speedUnit: "km/h", ignition: true, direction: 90, provider: "mock" },
  { targa: "EF456GH", speedUnit: "km/h", ignition: true, direction: 180, provider: "mock" },
  { targa: "IJ789KL", speedUnit: "km/h", ignition: false, direction: 0, provider: "mock" },
];

export class MockProvider implements GpsProvider {
  readonly name = "mock";
  async listPositions(): Promise<VehiclePosition[]> {
    const t = Date.now() / 60000;
    return BASE.map((v, i) => ({
      ...v,
      lat: 45.4955 + Math.sin(t + i) * 0.02,
      lng: 9.3262 + Math.cos(t + i) * 0.03,
      speed: v.ignition ? 40 + i * 10 : 0,
      updatedAt: new Date().toISOString(),
    }));
  }
}
