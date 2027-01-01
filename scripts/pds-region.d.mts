export interface RegionSource {
  sha256: string;
  bytes: number;
  width: number;
  height: number;
  /** Taille du produit ENTIER quand une fenêtre n'en garde qu'une partie. */
  productWidth?: number;
  productHeight?: number;
  radiusKm: number;
  pixelsPerDegree: number;
  pixelsPerDegreeLon: number;
  latTop: number;
  lonWest: number;
  data: Float32Array;
  /** Une image en stéréographique polaire, et sa projection. */
  polar?: PolarFrame;
  /** Le format des échantillons, quand ce ne sont pas des flottants 32 bits. */
  sampleFormat?: string | null;
  /** Une image plus fine posée sur celle-ci, qui passe devant là où elle a une donnée. */
  inset?: RegionSource;
  deviations: Record<string, number>;
  label: {
    productId: string;
    version: string;
    created: string;
    standardParallel: number;
    centerLongitude: number;
  };
}
export interface PolarFrame {
  radiusM: number;
  scale: number;
  pole: number;
  lon0: number;
  originX: number;
  originY: number;
  scaleM: number;
}
export function sampleReader(label: {
  value(key: string): string;
  number(key: string): number;
}): {
  bytes: number;
  format: string | null;
  shadow?: number | null;
  read(buffer: Buffer, at: number): number;
};
export function fillEnclosedShadows(
  data: Float32Array,
  width: number,
  darkestRim?: number
): {
  filled: number;
  rims: { pixels: number; median: number; dark: number }[];
};
export function fillShadows(
  data: Float32Array,
  width: number,
  shadow: number
): Float32Array;
export function parsePds3Header(buffer: Buffer): {
  value(key: string): string;
  number(key: string): number;
};
export function readRegionSource(
  file: string,
  source: {
    productId: string;
    productVersion: string;
    window?: { west: number; east: number; south: number; north: number };
  }
): RegionSource;
export function sourceCoordinates(
  src:
    | Pick<
        RegionSource,
        'lonWest' | 'latTop' | 'pixelsPerDegreeLon' | 'pixelsPerDegree'
      >
    | { polar: PolarFrame },
  lat: number,
  lon: number
): { x: number; y: number };
export function resampleTile(
  src: RegionSource,
  level: number,
  row: number,
  column: number,
  tileSizePx: number,
  dnPerUnit: number
): Buffer | null;
export function resampleFilledTile(
  src: RegionSource,
  level: number,
  row: number,
  column: number,
  tileSizePx: number,
  dnPerUnit: number,
  baseAt: (lat: number, lon: number, out: number[]) => void
): { data: Buffer; share: number } | null;
export function photometryStats(
  src: RegionSource,
  dnPerUnit: number
): {
  validSamples: number;
  nullSamples: number;
  meanReflectance: number;
  maxReflectance: number;
  clippedHighFraction: number;
  zeroFraction: number;
};
export const isNull: (value: number) => boolean;
export function normalizeLongitude(lon: number): number;
