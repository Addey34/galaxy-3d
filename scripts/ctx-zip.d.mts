export const MARGIN_PX: number;
export const MARS_EQUATORIAL_RADIUS_M: number;
export interface ZipEntry {
  name: string;
  method: number;
  compressed: number;
  uncompressed: number;
  [key: string]: unknown;
}
export function readZipEntries(file: string): ZipEntry[];
export function parseTiffTags(
  buffer: Buffer,
  ifdOffset: number
): Record<string, unknown> | null;
export function ctxQuadGeometry(
  tags: Record<string, unknown>,
  quad: string
): Record<string, unknown>;
export function sha256File(file: string): Promise<string> | string;
export interface CtxWindow {
  width: number;
  height: number;
  firstRow: number;
  firstColumn: number;
  data: Float32Array;
  lonWest: number;
  latTop: number;
  pixelsPerDegree: number;
  pixelsPerDegreeLon?: number;
  validSamples: number;
  nullSamples: number;
  [key: string]: unknown;
}
export function readCtxWindow(
  file: string,
  options: {
    quad: string;
    window: { west: number; east: number; south: number; north: number };
    stride?: number;
  }
): Promise<CtxWindow>;
