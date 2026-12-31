export interface GroundMap {
  width: number;
  height: number;
  step: number;
  west: number;
  north: number;
  values: Float32Array;
}
export function floatTiff(buffer: Buffer): GroundMap;
export function groundBlur(
  map: GroundMap,
  degrees: number
): { mean: Float32Array; share: Float32Array };
export function sampleAt(
  map: GroundMap,
  values: Float32Array,
  lat: number,
  lon: number
): number;
export function composeRyugu(
  maps: { albedo: GroundMap; mosaic: GroundMap; fine: GroundMap },
  width: number
): {
  values: Float32Array;
  width: number;
  height: number;
  seen: number;
  fine: number;
};
