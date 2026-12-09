/**
 * MESURER UN PROFIL SUR UNE SURFACE À RELIEF — module sans DOM ni Three.js, testé (GAL-SURFACE-SCIENCE-001).
 *
 * Deux points A et B d'un corps dont le relief est LIVRÉ (`SURFACE_HEIGHT_SETS`) donnent un profil : des
 * échantillons posés le long du grand cercle qui les joint, chacun lu dans la tuile de hauteurs la plus
 * fine qui le couvre (`core/heightSample`), puis des grandeurs : distance, longueur du profil, différence
 * d'altitude, extrêmes, pentes. Le module ne connaît ni l'écran ni le réseau : la lecture des tuiles lui
 * est INJECTÉE (`ReliefSource`), c'est le cache et l'annulation que le moteur de surface possède déjà.
 *
 * CE QUE LE MODULE REFUSE DE FAIRE, écrit une fois :
 *  - il n'invente aucune finesse : les échantillons sont espacés d'AU MOINS la finesse effective (la plus
 *    grossière de la grille servie et de la source) ; sous cette distance, les pentes sont retenues ;
 *  - il ne rend jamais la valeur de repli d'un point sans mesure comme une altitude : un échantillon
 *    `none`, `transition` ou `unavailable` n'a pas de hauteur, et les grandeurs qui en dépendent sont
 *    `null` ou limitées aux échantillons mesurés, avec la limite DITE (`limits`) ;
 *  - il est borné : au plus `MAX_SAMPLES` échantillons, `MAX_TILES` tuiles demandées (le niveau est abaissé
 *    pour y tenir, et le résultat le dit), `MAX_PARALLEL_TILES` lectures simultanées.
 */
import type { HeightTile } from './heightTile';
import {
  effectivePitchM,
  finestLevel,
  groundRadiusKm,
  heightAboveReferenceM,
  interpolateTileM,
  measurementAt,
  nativePitchM,
  referenceSurfaceKm,
  servedPitchM,
  sourcesAt,
  verticalReferenceOf,
  type ReliefModel,
  type VerticalReference,
} from './heightSample';
import {
  centralAngle,
  pointAlong,
  positionKm,
  referenceDistanceKm,
  straightLineKm,
  type GeoPoint,
} from './surfaceGeodesy';
import type { TileIndex } from './tilePyramid';

export const MAX_SAMPLES = 200;
export const MAX_TILES = 16;
export const MAX_PARALLEL_TILES = 4;
/** Segments d'intégration entre deux échantillons voisins, sur une figure aplatie. */
const SEGMENT_STEPS = 12;

/** Ce que la mesure demande au moteur de surface : lire une tuile (cache, dédoublonnage, abandon compris). */
export interface ReliefSource {
  model: ReliefModel;
  /** La tuile, ou `null` si elle a échoué ou si le relief a changé entre-temps. */
  tile(index: TileIndex): Promise<HeightTile | null>;
  /** La tuile si elle est DÉJÀ en mémoire, sans requête. */
  peek(index: TileIndex): HeightTile | undefined;
  /** Faux dès que le relief attaché n'est plus celui de la mesure (changement de corps, détachement). */
  isCurrent(): boolean;
}

export type SampleKind = 'measured' | 'transition' | 'none' | 'unavailable';

export interface ProfileSample {
  /** Distance depuis A le long de la surface de référence, en km. */
  distanceKm: number;
  latitudeDeg: number;
  longitudeDeg: number;
  kind: SampleKind;
  /** Niveau de la tuile lue, `null` si aucune ne l'a été. */
  level: number | null;
  /** Rayon du sol, en km (rayon du produit + valeur de la tuile), `null` sans mesure. */
  radiusKm: number | null;
  /** Hauteur au-dessus de la surface de référence, en mètres, `null` sans mesure. */
  heightM: number | null;
}

export type MeasureLimit =
  'underResolved' | 'levelReduced' | 'gaps' | 'filled' | 'noPitch';

export interface MeasureOk {
  status: 'ok';
  reference: VerticalReference;
  a: GeoPoint;
  b: GeoPoint;
  samples: ProfileSample[];
  distance: {
    /** Distance sur la surface de référence (sphère : arc exact ; ellipsoïde : ligne brisée sur la figure). */
    referenceKm: number;
    /** Ligne droite 3D entre les deux points du sol, ou `null` si l'un n'est pas mesuré. */
    straightLineKm: number | null;
    /** Longueur de la ligne brisée qui suit le relief, ou `null` si un échantillon n'est pas mesuré. */
    profileKm: number | null;
  };
  elevation: {
    aM: number | null;
    bM: number | null;
    /** B moins A, ou `null` si un des deux points n'est pas mesuré. */
    deltaM: number | null;
    min: { heightM: number; index: number } | null;
    max: { heightM: number; index: number } | null;
  };
  slope: {
    /** Pente nette de A vers B (angle), ou `null`. */
    netDeg: number | null;
    /** Pente maximale entre deux échantillons voisins mesurés, ou `null` (profil sous la résolution, aucune paire). */
    maxDeg: number | null;
    maxIndex: number | null;
    /** Base de la pente maximale, en mètres : l'espacement des échantillons. */
    baselineM: number | null;
  };
  resolution: {
    nativeM: number | null;
    servedM: number;
    effectiveM: number;
    quantumM: number;
    levelMin: number | null;
    levelMax: number | null;
  };
  coverage: Record<SampleKind, number> & { total: number };
  /** Part comblée faute de mesure déclarée par le produit pour les entrées lues (non localisée), ou `null`. */
  filledFraction: number | null;
  limits: MeasureLimit[];
}

export type MeasureFailure = 'samePoint' | 'antipodal' | 'noRelief';
export interface MeasureError {
  status: 'error';
  reason: MeasureFailure;
}
export type MeasureResult = MeasureOk | MeasureError;

/** Une mesure qui n'est plus d'actualité : abandonnée par l'appelant, ou relief changé. */
export class MeasureAborted extends Error {
  constructor() {
    super('mesure abandonnée');
    this.name = 'AbortError';
  }
}

const keyOf = (index: TileIndex): string =>
  `${index.level}/${index.row}/${index.column}`;

/** Finesse effective (m) au point visé, à la tuile la plus fine qui le couvre. */
function pitchAt(point: GeoPoint, model: ReliefModel): number | null {
  const source = sourcesAt(point, model)[0];
  if (!source) return null;
  return effectivePitchM(
    servedPitchM(source.index.level, model),
    nativePitchM(source.entry, model)
  );
}

export interface ProfilePlan {
  /** Points du profil, A et B compris. */
  points: GeoPoint[];
  /** Distance A-B sur la surface de référence, en km. */
  distanceKm: number;
  /** Espacement des échantillons, en km. */
  stepKm: number;
  /** Finesse effective retenue pour l'espacement, en mètres. */
  pitchM: number;
}

/**
 * Où échantillonner. L'espacement est d'AU MOINS la finesse effective (la plus grossière de A, du milieu et de
 * B) : un échantillon de plus ne serait pas une mesure de plus. Sous cette distance, A et B seuls.
 * `null` : points confondus ou antipodaux (le grand cercle n'est pas défini).
 */
export function planProfile(
  a: GeoPoint,
  b: GeoPoint,
  model: ReliefModel,
  reference: VerticalReference,
  maxSamples: number = MAX_SAMPLES
): ProfilePlan | MeasureFailure {
  const angle = centralAngle(a, b);
  if (angle < 1e-9) return 'samePoint';
  const distanceKm = referenceDistanceKm(
    a,
    b,
    reference.radiiKm,
    reference.datumRadiusKm
  );
  if (distanceKm === null) return 'antipodal';
  const middle = pointAlong(a, b, 0.5);
  if (!middle) return 'antipodal';
  const pitches = [a, middle, b]
    .map((point) => pitchAt(point, model))
    .filter((pitch): pitch is number => pitch !== null);
  if (pitches.length === 0) return 'noRelief';
  const pitchM = Math.max(...pitches);
  const count = Math.max(
    2,
    Math.min(maxSamples, Math.floor((distanceKm * 1000) / pitchM) + 1)
  );
  const points: GeoPoint[] = [];
  for (let i = 0; i < count; i += 1) {
    const point =
      i === 0
        ? { ...a }
        : i === count - 1
          ? { ...b }
          : pointAlong(a, b, i / (count - 1));
    if (!point) return 'antipodal';
    points.push(point);
  }
  return { points, distanceKm, stepKm: distanceKm / (count - 1), pitchM };
}

/** Niveaux déclarés par le manifeste, du plus fin au plus grossier. */
function levelsDescending(model: ReliefModel): number[] {
  const levels = new Set<number>();
  for (const entry of model.coverage)
    for (const level of entry.levels) levels.add(level);
  return [...levels].sort((p, q) => q - p);
}

/**
 * Le plafond de niveau qui tient dans `maxTiles` tuiles : le plus fin possible. Un profil continental à la
 * finesse de l'aire la plus fine demanderait des centaines de tuiles ; le plafond est abaissé, et le résultat
 * le dit (`levelReduced`).
 */
export function chooseCeiling(
  points: readonly GeoPoint[],
  model: ReliefModel,
  maxTiles: number = MAX_TILES
): { ceiling: number; reduced: boolean } {
  const levels = levelsDescending(model);
  const finest = finestLevel(model);
  for (const ceiling of levels) {
    const keys = new Set<string>();
    for (const point of points) {
      const source = sourcesAt(point, model, ceiling)[0];
      if (source) keys.add(keyOf(source.index));
    }
    if (keys.size <= maxTiles) return { ceiling, reduced: ceiling < finest };
  }
  return { ceiling: levels[levels.length - 1] ?? finest, reduced: true };
}

/** Lit des tuiles avec au plus `parallel` lectures simultanées ; s'arrête dès que `alive()` est faux. */
async function readTiles(
  indices: readonly TileIndex[],
  source: ReliefSource,
  parallel: number,
  alive: () => boolean
): Promise<Map<string, HeightTile | null>> {
  const out = new Map<string, HeightTile | null>();
  const queue = [...indices];
  const worker = async (): Promise<void> => {
    while (queue.length > 0) {
      if (!alive()) throw new MeasureAborted();
      const index = queue.shift()!;
      const tile = await source.tile(index);
      if (!alive()) throw new MeasureAborted();
      out.set(keyOf(index), tile);
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(parallel, queue.length) }, worker)
  );
  return out;
}

export interface MeasureOptions {
  signal?: AbortSignal;
  maxSamples?: number;
  maxTiles?: number;
}

/**
 * Mesure le profil entre A et B. Lève `MeasureAborted` si l'appelant abandonne ou si le relief change : le
 * résultat d'une mesure périmée n'est jamais rendu.
 */
export async function measureProfile(
  source: ReliefSource,
  a: GeoPoint,
  b: GeoPoint,
  options: MeasureOptions = {}
): Promise<MeasureResult> {
  const { model } = source;
  const reference = verticalReferenceOf(model);
  const alive = (): boolean =>
    source.isCurrent() && !(options.signal?.aborted ?? false);
  const plan = planProfile(a, b, model, reference, options.maxSamples);
  if (typeof plan === 'string') return { status: 'error', reason: plan };
  const maxTiles = options.maxTiles ?? MAX_TILES;
  const { ceiling, reduced } = chooseCeiling(plan.points, model, maxTiles);

  // Première passe : la tuile la plus fine de chaque point. Seconde passe : le REPLI (la suivante, plus
  // grossière) des seuls points dont la première a échoué, avec le même plafond de tuiles.
  const candidates = plan.points.map((point) =>
    sourcesAt(point, model, ceiling)
  );
  const tiles = new Map<string, HeightTile | null>();
  const wanted = new Map<string, TileIndex>();
  for (const list of candidates)
    if (list[0]) wanted.set(keyOf(list[0].index), list[0].index);
  for (const [key, tile] of await readTiles(
    [...wanted.values()],
    source,
    MAX_PARALLEL_TILES,
    alive
  ))
    tiles.set(key, tile);
  const fallback = new Map<string, TileIndex>();
  for (const list of candidates) {
    const first = list[0];
    if (first && tiles.get(keyOf(first.index)) === null) {
      const next = list[1];
      if (next && fallback.size < maxTiles)
        fallback.set(keyOf(next.index), next.index);
    }
  }
  for (const [key, tile] of await readTiles(
    [...fallback.values()].filter((index) => !tiles.has(keyOf(index))),
    source,
    MAX_PARALLEL_TILES,
    alive
  ))
    tiles.set(key, tile);
  if (!alive()) throw new MeasureAborted();

  const samples: ProfileSample[] = [];
  const usedLevels: number[] = [];
  let nativeM: number | null = null;
  let servedM = 0;
  let filledFraction: number | null = null;
  let cumulative = 0;
  let previous: GeoPoint | null = null;
  const cumulativeKm: number[] = [];
  for (const [rank, point] of plan.points.entries()) {
    if (previous)
      cumulative +=
        referenceDistanceKm(
          previous,
          point,
          reference.radiiKm,
          reference.datumRadiusKm,
          SEGMENT_STEPS
        ) ?? 0;
    cumulativeKm.push(cumulative);
    previous = point;
    const list = candidates[rank]!;
    let read: { tile: HeightTile; source: (typeof list)[number] } | null = null;
    for (const candidate of list.slice(0, 2)) {
      const tile = tiles.get(keyOf(candidate.index));
      if (tile) {
        read = { tile, source: candidate };
        break;
      }
    }
    if (!read) {
      samples.push({
        distanceKm: 0,
        latitudeDeg: point.latitudeDeg,
        longitudeDeg: point.longitudeDeg,
        kind: 'unavailable',
        level: null,
        radiusKm: null,
        heightM: null,
      });
      continue;
    }
    const { tile, source: hit } = read;
    const level = hit.index.level;
    usedLevels.push(level);
    servedM = Math.max(servedM, servedPitchM(level, model));
    const native = nativePitchM(hit.entry, model);
    if (native !== null) nativeM = Math.max(nativeM ?? 0, native);
    if (hit.entry.filledFraction)
      filledFraction = Math.max(filledFraction ?? 0, hit.entry.filledFraction);
    const state = measurementAt(model, point);
    const value = interpolateTileM(tile, hit.index, model, point);
    const measured = state === 'measured';
    samples.push({
      distanceKm: 0,
      latitudeDeg: point.latitudeDeg,
      longitudeDeg: point.longitudeDeg,
      kind: measured ? 'measured' : state === 'edge' ? 'transition' : 'none',
      level,
      // Un point sans mesure n'a PAS de rayon : la valeur de repli (la sphère de référence) n'est pas une altitude.
      radiusKm: measured ? groundRadiusKm(reference, value) : null,
      heightM: measured ? heightAboveReferenceM(reference, point, value) : null,
    });
  }
  // Distances cumulées remises à l'échelle de la distance A-B annoncée : l'axe du profil finit EXACTEMENT où
  // la distance affichée finit.
  const end = cumulativeKm[cumulativeKm.length - 1] || 1;
  for (const [rank, sample] of samples.entries())
    sample.distanceKm = (cumulativeKm[rank]! / end) * plan.distanceKm;

  const effectiveM = effectivePitchM(
    servedM > 0 ? servedM : plan.pitchM,
    nativeM
  );
  return summarize(samples, {
    reference,
    a,
    b,
    plan,
    nativeM,
    servedM: servedM > 0 ? servedM : plan.pitchM,
    effectiveM,
    quantumM: model.quantumMetres,
    levels: usedLevels,
    filledFraction,
    reduced,
  });
}

interface SummaryInput {
  reference: VerticalReference;
  a: GeoPoint;
  b: GeoPoint;
  plan: ProfilePlan;
  nativeM: number | null;
  servedM: number;
  effectiveM: number;
  quantumM: number;
  levels: number[];
  filledFraction: number | null;
  reduced: boolean;
}

/** Les grandeurs d'un profil déjà lu. Pure : testée sur des profils écrits à la main. */
export function summarize(
  samples: ProfileSample[],
  input: SummaryInput
): MeasureOk {
  const { reference, plan } = input;
  const first = samples[0]!;
  const last = samples[samples.length - 1]!;
  const coverage = {
    measured: 0,
    transition: 0,
    none: 0,
    unavailable: 0,
    total: samples.length,
  };
  for (const sample of samples) coverage[sample.kind] += 1;

  const limits: MeasureLimit[] = [];
  const underResolved = plan.distanceKm * 1000 < input.effectiveM;
  if (underResolved) limits.push('underResolved');
  if (input.reduced) limits.push('levelReduced');
  if (coverage.measured < coverage.total) limits.push('gaps');
  if (input.filledFraction !== null) limits.push('filled');

  // Extrêmes, sur les seuls échantillons mesurés.
  let min: { heightM: number; index: number } | null = null;
  let max: { heightM: number; index: number } | null = null;
  for (const [index, sample] of samples.entries()) {
    if (sample.heightM === null) continue;
    if (!min || sample.heightM < min.heightM)
      min = { heightM: sample.heightM, index };
    if (!max || sample.heightM > max.heightM)
      max = { heightM: sample.heightM, index };
  }

  const aM = first.heightM;
  const bM = last.heightM;
  const deltaM = aM !== null && bM !== null ? bM - aM : null;

  // Pentes : entre deux échantillons voisins MESURÉS, sur une base d'au moins la finesse effective. Un profil
  // plus court que la finesse n'a pas de pente à dire.
  let maxDeg: number | null = null;
  let maxIndex: number | null = null;
  if (!underResolved) {
    for (let i = 0; i + 1 < samples.length; i += 1) {
      const p = samples[i]!;
      const q = samples[i + 1]!;
      if (p.heightM === null || q.heightM === null) continue;
      const run = (q.distanceKm - p.distanceKm) * 1000;
      if (!(run > 0)) continue;
      const deg = (Math.atan2(q.heightM - p.heightM, run) * 180) / Math.PI;
      if (maxDeg === null || Math.abs(deg) > Math.abs(maxDeg)) {
        maxDeg = deg;
        maxIndex = i;
      }
    }
  }
  const netDeg =
    !underResolved && deltaM !== null
      ? (Math.atan2(deltaM, plan.distanceKm * 1000) * 180) / Math.PI
      : null;

  // Ligne droite 3D et longueur du profil, à partir des RAYONS du sol (jamais des hauteurs de repli).
  const radiiOf = (sample: ProfileSample): number | null => sample.radiusKm;
  let straight: number | null = null;
  if (first.radiusKm !== null && last.radiusKm !== null)
    straight = straightLineKm(
      positionKm(input.a, first.radiusKm),
      positionKm(input.b, last.radiusKm)
    );
  let profileKm: number | null = null;
  if (samples.every((sample) => radiiOf(sample) !== null)) {
    profileKm = 0;
    for (let i = 0; i + 1 < samples.length; i += 1)
      profileKm += straightLineKm(
        positionKm(
          {
            latitudeDeg: samples[i]!.latitudeDeg,
            longitudeDeg: samples[i]!.longitudeDeg,
          },
          samples[i]!.radiusKm!
        ),
        positionKm(
          {
            latitudeDeg: samples[i + 1]!.latitudeDeg,
            longitudeDeg: samples[i + 1]!.longitudeDeg,
          },
          samples[i + 1]!.radiusKm!
        )
      );
  }

  return {
    status: 'ok',
    reference,
    a: input.a,
    b: input.b,
    samples,
    distance: {
      referenceKm: plan.distanceKm,
      straightLineKm: straight,
      profileKm,
    },
    elevation: { aM, bM, deltaM, min, max },
    slope: {
      netDeg,
      maxDeg,
      maxIndex,
      baselineM: maxDeg === null ? null : plan.stepKm * 1000,
    },
    resolution: {
      nativeM: input.nativeM,
      servedM: input.servedM,
      effectiveM: input.effectiveM,
      quantumM: input.quantumM,
      levelMin: input.levels.length ? Math.min(...input.levels) : null,
      levelMax: input.levels.length ? Math.max(...input.levels) : null,
    },
    coverage,
    filledFraction: input.filledFraction,
    limits,
  };
}

/** Hauteur de référence du sol au point d'un échantillon : sert à poser le repère de la scène sur le sol. */
export function groundRadiusOfSample(
  sample: ProfileSample,
  reference: VerticalReference
): number {
  return (
    sample.radiusKm ??
    referenceSurfaceKm(reference, {
      latitudeDeg: sample.latitudeDeg,
      longitudeDeg: sample.longitudeDeg,
    })
  );
}
