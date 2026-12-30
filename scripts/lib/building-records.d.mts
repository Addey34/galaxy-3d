type Box = readonly number[];
interface Geometry {
  type: string;
  coordinates: unknown[];
}
interface HeightRule {
  field: string;
  scale?: number;
  minus?: string[];
  methodField?: string;
  storeyM?: number;
}
interface BuildingRecord<G = Geometry> {
  geometry: G;
  properties: { hauteur: number | null; methode: string };
}
export function numberOf(value: unknown): number | null;
export function heightOf(
  properties: Record<string, unknown>,
  rule: HeightRule
): number | null;
export function isStoreyCount(
  height: number,
  storeyM: number | undefined
): boolean;
export function passes(
  properties: Record<string, unknown>,
  keep?: Record<string, unknown[]>
): boolean;
export function touchesBox(geometry: Geometry | null, box: Box): boolean;
export function toRecord(
  feature: { properties?: object | null; geometry: Geometry },
  record: { keep?: Record<string, unknown[]>; height: HeightRule },
  box: Box
): BuildingRecord | null;
export function meshCodes(box: Box): string[];
export function parsePlateau(xml: string): {
  features: BuildingRecord<{ type: 'Polygon'; coordinates: number[][][] }>[];
  withoutGround: number;
};
export function linesOf(
  stream: AsyncIterable<Uint8Array>
): AsyncGenerator<string>;
export function featureOfLine(line: string): {
  type: string;
  [key: string]: unknown;
} | null;
