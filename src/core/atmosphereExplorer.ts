/**
 * L'EXPLORATEUR DE PROFILS ATMOSPHÉRIQUES (GAL-ATMOSPHERE-SCIENCE-002) : le calcul. Module PUR, testé.
 *
 * Il lit le profil que `core/atmosphereProfile` décrit (Galileo sur Jupiter, HASI sur Titan) et en tire ce que l'interface
 * montre : une SÉRIE ordonnée de haut en bas, les intervalles SANS échantillon, des repères, la recherche de l'échantillon
 * publié le plus proche d'une altitude ou d'une pression, et la comparaison de deux corps À PRESSION ÉGALE.
 *
 * Trois règles, chacune une décision de ce lot :
 *   - JAMAIS D'INTERPOLATION. Toute lecture rend l'INDEX d'un échantillon publié ; une pression qui tombe entre deux
 *     échantillons rend le plus proche avec son écart, une pression qui tombe dans un intervalle sans échantillon (entre
 *     l'entrée et la descente) rend « absent », jamais une valeur lissée ;
 *   - LA NATURE DE CHAQUE POINT EST CELLE DE SA SOURCE : profil de l'entrée réduit par l'équipe, descente AJUSTÉE à
 *     l'adiabatique sèche (Galileo : la source dit « not a list of measured points »), descente mesurée (Huygens), point de
 *     surface mesuré au sol ;
 *   - LES ALTITUDES NE SE COMPARENT PAS. Jupiter compte depuis le niveau de 1 bar (il n'a pas de sol), Titan depuis le sol :
 *     la comparaison se fait sur la PRESSION, la seule grandeur qui a le même sens des deux côtés.
 */
import {
  REFERENCE_PRESSURES_BAR,
  type AtmosphereProfile,
} from './atmosphereProfile';

export type SampleNature = 'entry' | 'fitted' | 'descent' | 'surface';

export interface SeriesPoint {
  /** Rang dans la série, de haut en bas : le point 0 est le plus haut échantillon publié. */
  readonly index: number;
  readonly altitudeKm: number;
  readonly pressureBar: number;
  readonly temperatureK: number;
  readonly nature: SampleNature;
  /** Le segment du profil dont le point vient (entrée, descente) ; le point de surface prolonge la descente. */
  readonly run: number;
}

/** Un intervalle où le profil n'a AUCUN échantillon publié, entre deux segments (entrée puis descente). */
export interface AbsentInterval {
  /** Le dernier échantillon avant l'intervalle, le premier après. */
  readonly fromIndex: number;
  readonly toIndex: number;
  readonly upperKm: number;
  readonly lowerKm: number;
  readonly upperBar: number;
  readonly lowerBar: number;
}

export interface Series {
  readonly body: string;
  /** D'où l'altitude se compte : `bar1` (le niveau de 1 bar, sans sol) ou `surface` (le sol). */
  readonly reference: 'bar1' | 'surface';
  readonly points: readonly SeriesPoint[];
  readonly gaps: readonly AbsentInterval[];
  readonly minPressureBar: number;
  readonly maxPressureBar: number;
  readonly minTemperatureK: number;
  readonly maxTemperatureK: number;
  /** L'échantillon le plus froid du profil (une donnée, pas une couche : aucun nom de couche n'en est déduit). */
  readonly coldestIndex: number;
}

/**
 * Le profil d'un corps en série. Refuse un profil dont l'altitude ne décroît pas ou dont la pression décroît vers le bas :
 * la recherche et les tracés en dépendent, et une régénération qui casserait cet ordre doit faire échouer le test, pas
 * dessiner une courbe fausse.
 */
export function buildSeries(profile: AtmosphereProfile): Series {
  const points: SeriesPoint[] = [];
  profile.segments.forEach((segment, run) => {
    const nature: SampleNature =
      segment.kind === 'entry'
        ? 'entry'
        : segment.method !== undefined
          ? 'fitted'
          : 'descent';
    for (const [altitudeKm, pressureBar, temperatureK] of segment.samples)
      points.push({
        index: points.length,
        altitudeKm,
        pressureBar,
        temperatureK,
        nature,
        run,
      });
  });
  const lastRun = profile.segments.length - 1;
  if (profile.surface)
    points.push({
      index: points.length,
      altitudeKm: profile.surface.altitudeKm,
      pressureBar: profile.surface.pressureBar,
      temperatureK: profile.surface.temperatureK,
      nature: 'surface',
      run: lastRun,
    });
  if (points.length === 0) throw new Error(`profil vide : ${profile.body}`);
  for (let i = 1; i < points.length; i++) {
    const above = points[i - 1] as SeriesPoint;
    const here = points[i] as SeriesPoint;
    if (here.altitudeKm > above.altitudeKm)
      throw new Error(`${profile.body} : altitude croissante au rang ${i}`);
    if (here.pressureBar < above.pressureBar * (1 - 1e-9))
      throw new Error(`${profile.body} : pression décroissante au rang ${i}`);
  }
  const gaps: AbsentInterval[] = [];
  for (let i = 1; i < points.length; i++) {
    const above = points[i - 1] as SeriesPoint;
    const here = points[i] as SeriesPoint;
    if (above.run !== here.run)
      gaps.push({
        fromIndex: above.index,
        toIndex: here.index,
        upperKm: above.altitudeKm,
        lowerKm: here.altitudeKm,
        upperBar: above.pressureBar,
        lowerBar: here.pressureBar,
      });
  }
  let coldest = points[0] as SeriesPoint;
  for (const point of points)
    if (point.temperatureK < coldest.temperatureK) coldest = point;
  return {
    body: profile.body,
    reference: profile.altitudeReference ?? 'bar1',
    points,
    gaps,
    minPressureBar: (points[0] as SeriesPoint).pressureBar,
    maxPressureBar: (points.at(-1) as SeriesPoint).pressureBar,
    minTemperatureK: Math.min(...points.map((p) => p.temperatureK)),
    maxTemperatureK: Math.max(...points.map((p) => p.temperatureK)),
    coldestIndex: coldest.index,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// L'axe vertical
// ---------------------------------------------------------------------------------------------------------------------

/** Ce que l'axe vertical des courbes mesure : l'altitude (km) ou la pression (échelle logarithmique, vers le bas). */
export type VerticalAxis = 'altitude' | 'pressure';

/** La valeur d'un point sur l'axe : des km, ou le LOGARITHME décimal de la pression en bar. */
export function axisValue(point: SeriesPoint, axis: VerticalAxis): number {
  return axis === 'altitude' ? point.altitudeKm : Math.log10(point.pressureBar);
}

/** Le domaine de l'axe, du haut du profil vers le bas : `[valeur en haut, valeur en bas]`. */
export function axisDomain(
  series: Series,
  axis: VerticalAxis,
  fromIndex = 0
): [number, number] {
  const top = series.points[fromIndex] as SeriesPoint;
  const bottom = series.points.at(-1) as SeriesPoint;
  return [axisValue(top, axis), axisValue(bottom, axis)];
}

/** L'échantillon publié le plus proche d'une valeur de l'axe. Une lecture, jamais une interpolation. */
export function nearestByAxis(
  series: Series,
  axis: VerticalAxis,
  value: number,
  fromIndex = 0
): number {
  let best = fromIndex;
  let bestDistance = Infinity;
  for (let i = fromIndex; i < series.points.length; i++) {
    const point = series.points[i] as SeriesPoint;
    const distance = Math.abs(axisValue(point, axis) - value);
    if (distance < bestDistance) {
      best = point.index;
      bestDistance = distance;
    }
  }
  return best;
}

/** La progression (0 en haut, 1 en bas) d'un échantillon sur l'axe : sert à la lecture animée et au curseur. */
export function progressOf(
  series: Series,
  axis: VerticalAxis,
  index: number,
  fromIndex = 0
): number {
  const [top, bottom] = axisDomain(series, axis, fromIndex);
  if (bottom === top) return 0;
  const value = axisValue(series.points[index] as SeriesPoint, axis);
  return Math.min(1, Math.max(0, (value - top) / (bottom - top)));
}

/** L'échantillon à une progression donnée de l'axe (la lecture animée avance à vitesse d'AFFICHAGE constante). */
export function indexAtProgress(
  series: Series,
  axis: VerticalAxis,
  progress: number,
  fromIndex = 0
): number {
  const [top, bottom] = axisDomain(series, axis, fromIndex);
  const clamped = Math.min(1, Math.max(0, progress));
  return nearestByAxis(series, axis, top + (bottom - top) * clamped, fromIndex);
}

// ---------------------------------------------------------------------------------------------------------------------
// Les repères
// ---------------------------------------------------------------------------------------------------------------------

export type LandmarkKind =
  'top' | 'pressure' | 'coldest' | 'bottom' | 'surface';

export interface Landmark {
  readonly index: number;
  /** Ce qui désigne ce point : le plus haut, le plus proche d'une pression repère, le plus froid, le plus bas, le sol. */
  readonly kinds: readonly LandmarkKind[];
  /** Les pressions repères (bar) dont ce point est l'échantillon le plus proche. */
  readonly referenceBar: readonly number[];
}

/**
 * Les repères d'un profil, de haut en bas : le plus haut échantillon, le plus proche de chaque pression repère (la règle
 * de `profileRows` : à moins d'un facteur deux), le plus froid, le plus bas (ou le sol). Dérivés des DONNÉES : aucun nom
 * de couche (tropopause, stratosphère) n'en est déduit, une source qui les nomme les nomme, ce module non.
 */
export function landmarks(series: Series): Landmark[] {
  const found = new Map<number, { kinds: Set<LandmarkKind>; bars: number[] }>();
  const mark = (index: number, kind: LandmarkKind, bar?: number): void => {
    const entry = found.get(index) ?? { kinds: new Set(), bars: [] };
    entry.kinds.add(kind);
    if (bar !== undefined) entry.bars.push(bar);
    found.set(index, entry);
  };
  mark(0, 'top');
  const last = series.points.at(-1) as SeriesPoint;
  mark(last.index, last.nature === 'surface' ? 'surface' : 'bottom');
  mark(series.coldestIndex, 'coldest');
  for (const target of REFERENCE_PRESSURES_BAR) {
    let best = series.points[0] as SeriesPoint;
    for (const point of series.points)
      if (
        Math.abs(Math.log10(point.pressureBar / target)) <
        Math.abs(Math.log10(best.pressureBar / target))
      )
        best = point;
    if (Math.abs(Math.log10(best.pressureBar / target)) <= Math.log10(2))
      mark(best.index, 'pressure', target);
  }
  return [...found.entries()]
    .sort((a, b) => a[0] - b[0])
    .map(([index, entry]) => ({
      index,
      kinds: [...entry.kinds],
      referenceBar: entry.bars,
    }));
}

// ---------------------------------------------------------------------------------------------------------------------
// La pression : localiser, comparer
// ---------------------------------------------------------------------------------------------------------------------

export type PressureLocation =
  | {
      readonly kind: 'sample';
      readonly index: number;
      /** L'écart relatif entre la pression de l'échantillon et celle demandée, en valeur absolue (0,02 = 2 %). */
      readonly offset: number;
    }
  | { readonly kind: 'gap'; readonly gap: AbsentInterval }
  | { readonly kind: 'outside'; readonly side: 'above' | 'below' };

/**
 * Où tombe une pression dans le profil. Elle tombe entre deux échantillons d'un même segment : on rend le plus proche (en
 * logarithme) avec son écart ; dans l'intervalle sans échantillon entre deux segments : `gap` ; hors du profil : `outside`.
 */
export function locatePressure(series: Series, bar: number): PressureLocation {
  const points = series.points;
  if (bar < series.minPressureBar) return { kind: 'outside', side: 'above' };
  if (bar > series.maxPressureBar) return { kind: 'outside', side: 'below' };
  for (const gap of series.gaps)
    if (bar > gap.upperBar && bar < gap.lowerBar) return { kind: 'gap', gap };
  let best = points[0] as SeriesPoint;
  for (const point of points)
    if (
      Math.abs(Math.log(point.pressureBar / bar)) <
      Math.abs(Math.log(best.pressureBar / bar))
    )
      best = point;
  return {
    kind: 'sample',
    index: best.index,
    offset: Math.abs(best.pressureBar / bar - 1),
  };
}

/**
 * Les pressions que DEUX profils couvrent ensemble : de la plus haute des deux pressions les plus basses à la plus basse
 * des deux pressions les plus hautes. `null` quand elles ne se recouvrent pas.
 */
export function commonPressureRange(
  a: Series,
  b: Series
): [number, number] | null {
  const low = Math.max(a.minPressureBar, b.minPressureBar);
  const high = Math.min(a.maxPressureBar, b.maxPressureBar);
  return low < high ? [low, high] : null;
}

export interface PressureComparison {
  readonly bar: number;
  readonly a: PressureLocation;
  readonly b: PressureLocation;
}

/** Les deux profils lus à la MÊME pression : chacun rend son échantillon le plus proche, ou dit qu'il n'en a pas. */
export function compareAtPressure(
  a: Series,
  b: Series,
  bar: number
): PressureComparison {
  return { bar, a: locatePressure(a, bar), b: locatePressure(b, bar) };
}

/** Une position (0 à 1) d'un curseur logarithmique, en pression sur un domaine. */
export function pressureAtFraction(
  range: readonly [number, number],
  fraction: number
): number {
  const [low, high] = range;
  const clamped = Math.min(1, Math.max(0, fraction));
  return (
    10 ** (Math.log10(low) + (Math.log10(high) - Math.log10(low)) * clamped)
  );
}

export function fractionOfPressure(
  range: readonly [number, number],
  bar: number
): number {
  const [low, high] = range;
  return (
    (Math.log10(bar) - Math.log10(low)) / (Math.log10(high) - Math.log10(low))
  );
}

/** La fenêtre de lignes autour d'un échantillon, pour le tableau (le tableau complet compterait des milliers de lignes). */
export function tableWindow(
  length: number,
  center: number,
  size: number
): [number, number] {
  const half = Math.floor(size / 2);
  let start = Math.max(0, center - half);
  const end = Math.min(length, start + size);
  start = Math.max(0, end - size);
  return [start, end];
}
