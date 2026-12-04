export interface SeamPolygon {
  bbox: number[];
  rings: Array<Array<[number, number]>>;
  [key: string]: unknown;
}
export function readDbf(buffer: Buffer): Array<Record<string, string>>;
export function readPolygons(buffer: Buffer): SeamPolygon[];
export function polygonTouchesRect(
  polygon: SeamPolygon,
  rect: { west: number; east: number; south: number; north: number }
): boolean;
export function seamProvenance(
  file: string,
  quad: string,
  window: { west: number; east: number; south: number; north: number }
): Record<string, unknown>;
