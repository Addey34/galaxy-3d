/**
 * FAÇADE D'EXÉCUTION DES CALOTTES POLAIRES (lot 10) : la fiche (`registry/products/polarcaps/`) dit l'image, les droits et la distance où la
 * calotte cède la place au globe ; le manifeste écrit par `pnpm polar:heights` dit la grille, les niveaux et l'adresse des hauteurs. Chargé avec le
 * moteur de surface, jamais au démarrage.
 */
import type { PolarCapProduct } from '@/registry/schema/product';
import type { AcquiredBasis } from '@/core/imageryProvenance';
import type { TimeInterval } from '@/core/temporal';
import {
  polarTileNearestKm,
  serviceIndex,
  type PolarGrid,
} from '@/core/polarGrid';
import type { TileIndex } from '@/core/tilePyramid';

const FICHES = Object.values(
  import.meta.glob('../registry/products/polarcaps/*.json', {
    eager: true,
    import: 'default',
  })
) as PolarCapProduct[];

interface CapSource {
  title: string;
  instrument: string;
  acquired: TimeInterval;
  acquiredBasis: AcquiredBasis | null;
}

export interface PolarCapSet {
  id: string;
  body: string;
  /** Celui de la fiche ; le manifeste doit dire le même. */
  pole: PolarGrid['pole'];
  mission: string;
  toneRadiusKm: number;
  innerRadiusKm: number;
  outerRadiusKm: number;
  imagery: CapSource & {
    /** `null` : l'image est la mosaïque du globe, cuite à côté du relief (`imageBase` du manifeste). */
    template: string | null;
    tileSizePx: number;
    maxLevel: number;
    gain: number;
  };
  relief: CapSource & { manifestPath: string };
  credit: string;
}

export interface PolarHeights {
  grid: PolarGrid;
  /** Pas par côté d'une tuile, sans la couronne. */
  intervals: number;
  /** Pas par côté d'un carreau d'image : ce qui rend tout le relief publié à la finesse de l'image. */
  segments: number;
  /** Distance au pôle jusqu'où chaque niveau existe. */
  withinKm: ReadonlyMap<number, number>;
  coarsest: number;
  finest: number;
  /** Rapport local des deux images près du bord, en log2 sur 8 bits (128 vaut 1), ligne 0 en haut. */
  tone: {
    size: number;
    spanKm: number;
    stepsPerOctave: number;
    gains: Uint8Array;
  };
  tileUrl(index: TileIndex): string;
  /** L'image cuite avec le relief, quand le manifeste en annonce une. */
  imageUrl: ((index: TileIndex) => string) | null;
}

/** Même image que le globe, même luminosité partout : un seul point, qui vaut 1. */
const SAME_TONE = {
  size: 1,
  spanKm: 1,
  stepsPerOctave: 32,
  gains: new Uint8Array([128]),
};

const sourceOf = (
  part: PolarCapProduct['imagery'] | PolarCapProduct['relief']
): CapSource => ({
  title: part.title,
  instrument: part.instrument,
  acquired: {
    from: Date.parse(part.acquired.interval[0]![0]!),
    to: Date.parse(part.acquired.interval[0]![1]!),
  },
  acquiredBasis: part.acquired.basis ?? null,
});

export const POLAR_CAPS: readonly PolarCapSet[] = FICHES.map((fiche) => ({
  id: fiche.id,
  body: fiche.body,
  pole: fiche.pole,
  mission: fiche.mission,
  toneRadiusKm: fiche.toneRadiusKm,
  innerRadiusKm: fiche.innerRadiusKm,
  outerRadiusKm: fiche.outerRadiusKm,
  imagery: {
    ...sourceOf(fiche.imagery),
    template: fiche.imagery.template ?? null,
    tileSizePx: fiche.imagery.tileSizePx,
    maxLevel: fiche.imagery.maxLevel,
    gain: fiche.imagery.tone?.gain ?? 1,
  },
  relief: {
    ...sourceOf(fiche.relief),
    manifestPath: fiche.relief.manifest,
  },
  credit: fiche.providers.map((provider) => provider.name).join(' / '),
}));

/** L'adresse d'une tuile d'image : l'indice de la calotte ramené à celui de la grille publiée. */
export function polarImageUrl(
  cap: PolarCapSet,
  heights: PolarHeights,
  index: TileIndex
): string {
  if (!cap.imagery.template) {
    if (!heights.imageUrl) throw new Error(`calotte ${cap.id} sans image`);
    return heights.imageUrl(index);
  }
  const at = serviceIndex(heights.grid, index);
  return cap.imagery.template
    .replace('{TileMatrix}', String(at.level))
    .replace('{TileRow}', String(at.row))
    .replace('{TileCol}', String(at.column));
}

/** Lit et vérifie le manifeste : à moitié lu, il poserait un relief faux. */
export function parsePolarHeights(raw: unknown): PolarHeights {
  const data = raw as {
    directory?: unknown;
    tileOrigin?: unknown;
    intervals?: unknown;
    segments?: number;
    images?: { finest: number };
    apron?: unknown;
    grid?: Partial<PolarGrid>;
    levels?: { level: number; withinKm: number }[];
    tone?: {
      size: number;
      spanKm: number;
      stepsPerOctave: number;
      gains: string;
    };
  };
  const grid = data?.grid;
  if (
    typeof data?.directory !== 'string' ||
    !data.directory.startsWith('assets/') ||
    typeof data.tileOrigin !== 'string' ||
    !/^(https:\/\/[a-z0-9.-]+)?$/.test(data.tileOrigin) ||
    typeof data.intervals !== 'number' ||
    data.apron !== 1 ||
    !grid ||
    (grid.pole !== 'south' && grid.pole !== 'north') ||
    !(grid.radiusKm! > 0) ||
    !(grid.rootSpanKm! > 0) ||
    !(grid.baseLevel! > 0) ||
    !data.levels?.length
  )
    throw new Error('manifeste de calotte polaire invalide');
  const tone = data.tone;
  const gains = Uint8Array.from(atob(tone?.gains ?? ''), (c) =>
    c.charCodeAt(0)
  );
  if (tone && (!(tone.size > 0) || gains.length !== tone.size ** 2))
    throw new Error('manifeste de calotte polaire : accord de tons invalide');
  const withinKm = new Map(data.levels.map((l) => [l.level, l.withinKm]));
  const base = `${data.tileOrigin}/${data.directory}`;
  return {
    grid: grid as PolarGrid,
    intervals: data.intervals,
    segments: data.segments ?? 64,
    withinKm,
    coarsest: Math.min(...withinKm.keys()),
    finest: Math.max(...withinKm.keys()),
    tone: tone ? { ...tone, gains } : SAME_TONE,
    tileUrl: (index) =>
      `${base}/${index.level}/${index.row}/${index.column}.hgt`,
    imageUrl: data.images
      ? (index) => `${base}/${index.level}/${index.row}/${index.column}.jpg`
      : null,
  };
}

/** Cette tuile de hauteurs a-t-elle été cuite ? Même règle que le cuiseur. */
export function hasPolarHeights(
  heights: PolarHeights,
  index: TileIndex
): boolean {
  const within = heights.withinKm.get(index.level);
  return (
    within !== undefined && polarTileNearestKm(heights.grid, index) < within
  );
}
