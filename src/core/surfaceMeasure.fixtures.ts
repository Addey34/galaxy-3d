/**
 * Fabrique de reliefs SYNTHÉTIQUES pour tester la mesure (GAL-SURFACE-SCIENCE-001) : une tuile de hauteurs
 * est une fonction de la latitude et de la longitude, quantifiée comme le cuiseur le fait. Un champ LINÉAIRE
 * est reproduit exactement par l'interpolation bilinéaire : l'attendu s'écrit sans passer par le module testé.
 */
import type { HeightTile } from './heightTile';
import type { ReliefModel } from './heightSample';
import type { ReliefSource } from './surfaceMeasure';
import { tileBounds, type TileIndex } from './tilePyramid';

export const GRID = {
  columnsAtLevelZero: 2,
  rowsAtLevelZero: 1,
  referenceLevel: 0,
  tileSizePx: 256,
};
export const QUANTUM = 0.25;
export const SAMPLES = 257;

export type Field = (latitudeDeg: number, longitudeDeg: number) => number;

/** Une tuile : la valeur du champ à chaque nœud, quantifiée (le cuiseur écrit des entiers). */
export function tileOf(index: TileIndex, field: Field): HeightTile {
  const bounds = tileBounds(index, GRID);
  const values = new Int16Array(SAMPLES * SAMPLES);
  for (let y = 0; y < SAMPLES; y += 1)
    for (let x = 0; x < SAMPLES; x += 1) {
      const lat =
        bounds.north - ((bounds.north - bounds.south) * y) / (SAMPLES - 1);
      const lon =
        bounds.west + ((bounds.east - bounds.west) * x) / (SAMPLES - 1);
      values[y * SAMPLES + x] = Math.round(field(lat, lon) / QUANTUM);
    }
  return {
    level: index.level,
    row: index.row,
    column: index.column,
    samples: SAMPLES,
    quantumMetres: QUANTUM,
    offsetMetres: 0,
    values,
  };
}

export function modelOf(overrides: Partial<ReliefModel> = {}): ReliefModel {
  return {
    matrix: GRID,
    samples: SAMPLES,
    quantumMetres: QUANTUM,
    datumRadiusKm: 1737.4,
    figure: { radiiKm: null },
    coverage: [
      { levels: [4], sourcePixelsPerDegree: 32 },
      {
        levels: [7, 8],
        sourcePixelsPerDegree: 1024,
        areaName: 'Aire fine',
        bounds: { west: 0, east: 2.8125, south: 0, north: 2.8125 },
      },
    ],
    ...overrides,
  };
}

export interface FakeSource extends ReliefSource {
  requested: string[];
  maxInFlight: number;
  /** Fait échouer ces tuiles (clés `niveau/ligne/colonne`). */
  fail: Set<string>;
  alive: boolean;
}

export function sourceOf(
  field: Field,
  model: ReliefModel = modelOf()
): FakeSource {
  let inFlight = 0;
  const source: FakeSource = {
    model,
    requested: [],
    maxInFlight: 0,
    fail: new Set(),
    alive: true,
    peek: () => undefined,
    isCurrent: () => source.alive,
    tile: async (index) => {
      const key = `${index.level}/${index.row}/${index.column}`;
      source.requested.push(key);
      inFlight += 1;
      source.maxInFlight = Math.max(source.maxInFlight, inFlight);
      await Promise.resolve();
      await Promise.resolve();
      inFlight -= 1;
      return source.fail.has(key) ? null : tileOf(index, field);
    },
  };
  return source;
}
