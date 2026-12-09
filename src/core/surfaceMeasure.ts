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
 *  - il est borné : au plus `MAX_SAMPLES` échantillons, `MAX_TILES` tuiles DISTINCTES demandées pour TOUTE la mesure
 *    (premières lectures ET replis : le niveau est abaissé pour y tenir, et si même le niveau le plus grossier
 *    n'y tient pas, les points non servis sont « indisponibles » et le résultat le dit), `MAX_PARALLEL_TILES`
 *    lectures simultanées ;
 *  - il n'annonce une pente locale que sur une base d'au moins la finesse des données EFFECTIVEMENT lues sous
 *    ses deux extrémités et sur tout ce qui les sépare, et dit la base réellement employée.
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
  /**
   * Finesse effective (m) de la tuile EFFECTIVEMENT lue sous cet échantillon (la plus grossière de la grille
   * servie et de la source), `null` sans tuile. Absente d'un profil écrit à la main : la finesse globale tient lieu.
   */
  pitchM?: number | null;
  /** Pourquoi un échantillon `unavailable` l'est : budget de tuiles épuisé, ou lecture en échec. */
  why?: 'budget' | 'read';
}

export type MeasureLimit =
  'underResolved' | 'levelReduced' | 'gaps' | 'filled' | 'noPitch' | 'budget';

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
    /**
     * Pente locale maximale, ou `null` (profil sous la résolution, aucune fenêtre mesurée assez longue). Prise entre
     * deux échantillons mesurés DONT TOUS LES INTERMÉDIAIRES le sont, sur une base d'au moins la finesse des
     * données lues dessous : un échantillon dont la finesse dépasse l'espacement élargit la fenêtre.
     */
    maxDeg: number | null;
    /** Premier échantillon de la fenêtre de la pente maximale. */
    maxIndex: number | null;
    /** Dernier échantillon de la fenêtre (`maxIndex + 1` quand l'espacement suffit). */
    maxEndIndex: number | null;
    /** Base RÉELLEMENT employée par la pente maximale, en mètres : la distance entre les deux bouts de la fenêtre. */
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
  /** Les tuiles DISTINCTES demandées pour cette mesure, le plafond, et les points refusés faute de budget. */
  tiles: { requested: number; max: number; deniedPoints: number };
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
function pitchAt(
  point: GeoPoint,
  model: ReliefModel,
  ceiling?: number
): number | null {
  const source = sourcesAt(point, model, ceiling)[0];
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
 * B) : un échantillon de plus ne serait pas une mesure de plus. Sous cette distance, A et B seuls. `ceiling` :
 * le niveau le plus fin lu, quand il a été abaissé pour tenir dans le budget de tuiles : la finesse est alors celle
 * de CE niveau, plus grossière, et le profil compte moins d'échantillons.
 * `null` : points confondus ou antipodaux (le grand cercle n'est pas défini).
 */
export function planProfile(
  a: GeoPoint,
  b: GeoPoint,
  model: ReliefModel,
  reference: VerticalReference,
  maxSamples: number = MAX_SAMPLES,
  ceiling?: number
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
    .map((point) => pitchAt(point, model, ceiling))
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
  const first = planProfile(a, b, model, reference, options.maxSamples);
  if (typeof first === 'string') return { status: 'error', reason: first };
  const maxTiles = options.maxTiles ?? MAX_TILES;
  let plan = first;
  let { ceiling, reduced } = chooseCeiling(plan.points, model, maxTiles);
  // Un niveau abaissé est plus GROSSIER : le profil planifié à la finesse du niveau le plus fin aurait des
  // échantillons plus serrés que ce qu'on lit. On replanifie à la finesse du niveau retenu (au plus trois fois :
  // moins d'échantillons, donc possiblement moins de tuiles, mais ce ne sont plus les mêmes points).
  for (let attempt = 0; reduced && attempt < 3; attempt += 1) {
    const replanned = planProfile(
      a,
      b,
      model,
      reference,
      options.maxSamples,
      ceiling
    );
    if (typeof replanned === 'string') break;
    plan = replanned;
    const check = chooseCeiling(plan.points, model, maxTiles);
    if (check.ceiling >= ceiling) break;
    ceiling = check.ceiling;
    reduced = check.reduced;
  }

  // LE BUDGET DE TUILES EST UNIQUE : toute tuile demandée, première lecture ou repli, y compte, qu'elle réussisse
  // ou non. Les tuiles les plus PARTAGÉES passent d'abord (ce qui sert le plus de points), les deux extrémités
  // avant tout ; un point dont aucune tuile ne tient dans le budget est « indisponible » et le dit.
  const candidates = plan.points.map((point) =>
    sourcesAt(point, model, ceiling)
  );
  const lastRank = plan.points.length - 1;
  const tiles = new Map<string, HeightTile | null>();
  const readOf = (rank: number) => {
    for (const candidate of candidates[rank]!) {
      const tile = tiles.get(keyOf(candidate.index));
      if (tile) return { tile, source: candidate };
    }
    return null;
  };
  /** La première tuile candidate du point qui n'a pas encore été demandée (celles qui ont échoué sont sautées). */
  const nextWanted = (rank: number) =>
    candidates[rank]!.find((candidate) => !tiles.has(keyOf(candidate.index))) ??
    null;
  for (;;) {
    if (!alive()) throw new MeasureAborted();
    const wants = new Map<string, { index: TileIndex; ranks: number[] }>();
    for (let rank = 0; rank <= lastRank; rank += 1) {
      if (readOf(rank)) continue;
      const next = nextWanted(rank);
      if (!next) continue;
      const key = keyOf(next.index);
      const want = wants.get(key) ?? { index: next.index, ranks: [] };
      want.ranks.push(rank);
      wants.set(key, want);
    }
    const room = maxTiles - tiles.size;
    if (wants.size === 0 || room <= 0) break;
    const weight = (ranks: number[]): number =>
      ranks.length + (ranks.includes(0) || ranks.includes(lastRank) ? 1e6 : 0);
    const chosen = [...wants.values()]
      .sort((p, q) => weight(q.ranks) - weight(p.ranks))
      .slice(0, room)
      .map((want) => want.index);
    for (const [key, tile] of await readTiles(
      chosen,
      source,
      MAX_PARALLEL_TILES,
      alive
    ))
      tiles.set(key, tile);
  }
  if (!alive()) throw new MeasureAborted();
  let deniedPoints = 0;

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
    const read = readOf(rank);
    if (!read) {
      // Aucune tuile ne l'a servi : le budget s'est épuisé avant sa tuile, ou toutes les siennes ont échoué.
      const denied = nextWanted(rank) !== null;
      if (denied) deniedPoints += 1;
      samples.push({
        distanceKm: 0,
        latitudeDeg: point.latitudeDeg,
        longitudeDeg: point.longitudeDeg,
        kind: 'unavailable',
        level: null,
        radiusKm: null,
        heightM: null,
        pitchM: null,
        why: denied ? 'budget' : 'read',
      });
      continue;
    }
    const { tile, source: hit } = read;
    const level = hit.index.level;
    usedLevels.push(level);
    servedM = Math.max(servedM, servedPitchM(level, model));
    const native = nativePitchM(hit.entry, model);
    if (native !== null) nativeM = Math.max(nativeM ?? 0, native);
    const pitchM = effectivePitchM(servedPitchM(level, model), native);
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
      pitchM,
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
    tiles: { requested: tiles.size, max: maxTiles, deniedPoints },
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
  /** Absent d'un profil écrit à la main : aucune tuile demandée, aucun point refusé. */
  tiles?: { requested: number; max: number; deniedPoints: number };
}

/** Les grandeurs d'un profil déjà lu. Pure : testée sur des profils écrits à la main. */
export function summarize(
  samples: ProfileSample[],
  input: SummaryInput
): MeasureOk {
  const { reference, plan } = input;
  const tiles = input.tiles ?? {
    requested: 0,
    max: MAX_TILES,
    deniedPoints: 0,
  };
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
  if (tiles.deniedPoints > 0) limits.push('budget');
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

  // Pentes LOCALES. Chaque portion du profil (l'intervalle entre deux échantillons voisins) reçoit la PLUS PETITE
  // fenêtre légitime qui la contient : des échantillons mesurés de bout en bout, sur une base d'au moins la finesse
  // effective des données lues sous CHACUN des échantillons de la fenêtre (un repli vers une tuile plus grossière, un
  // niveau abaissé ou un profil de résolution mixte élargissent la fenêtre jusqu'à ce que la base suffise). La pente
  // maximale est la plus raide de ces fenêtres, et la base annoncée est la sienne, pas l'espacement théorique.
  // Un profil plus court que la finesse n'a pas de pente à dire. La pente NETTE A-B reste à part, plus bas.
  let maxDeg: number | null = null;
  let maxIndex: number | null = null;
  let maxEndIndex: number | null = null;
  let maxBaselineM: number | null = null;
  if (!underResolved) {
    const count = samples.length;
    // valid[i][j] : la fenêtre [i, j] est mesurée de bout en bout et sa base atteint la finesse de ce qu'elle lit.
    const valid: boolean[][] = Array.from({ length: count }, () =>
      new Array<boolean>(count).fill(false)
    );
    for (let i = 0; i + 1 < count; i += 1) {
      const p = samples[i]!;
      if (p.heightM === null) continue;
      let needed = p.pitchM ?? input.effectiveM;
      for (let j = i + 1; j < count; j += 1) {
        const q = samples[j]!;
        if (q.heightM === null) break;
        needed = Math.max(needed, q.pitchM ?? input.effectiveM);
        valid[i]![j] =
          (q.distanceKm - p.distanceKm) * 1000 >= needed * (1 - 1e-9);
      }
    }
    for (let k = 0; k + 1 < count; k += 1) {
      for (let size = 1; size < count; size += 1) {
        let found = false;
        for (
          let i = Math.max(0, k + 1 - size);
          i <= Math.min(k, count - 1 - size);
          i += 1
        ) {
          const j = i + size;
          if (!valid[i]![j]) continue;
          found = true;
          const p = samples[i]!;
          const q = samples[j]!;
          const run = (q.distanceKm - p.distanceKm) * 1000;
          const deg =
            (Math.atan2(q.heightM! - p.heightM!, run) * 180) / Math.PI;
          if (maxDeg === null || Math.abs(deg) > Math.abs(maxDeg)) {
            maxDeg = deg;
            maxIndex = i;
            maxEndIndex = j;
            maxBaselineM = run;
          }
        }
        if (found) break;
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
      maxEndIndex,
      baselineM: maxBaselineM,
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
    tiles,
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
