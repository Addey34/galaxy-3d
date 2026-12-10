/**
 * LA GÉOMÉTRIE DU PROFIL ALTIMÉTRIQUE — module pur, testé (GAL-SURFACE-SCIENCE-001).
 *
 * Elle transforme un `MeasureOk` en coordonnées d'un cadre `width x height` : des TRAITS pour les suites
 * d'échantillons mesurés, des BANDES pour ce qui ne l'est pas (transition, sans mesure, indisponible), jamais un
 * trait à zéro. Le profil est plus étiré en hauteur qu'en longueur, toujours : l'EXAGÉRATION VERTICALE est
 * calculée et rendue, pour que l'écran la dise au lieu de laisser croire à des falaises.
 */
import type { MeasureOk, SampleKind } from './surfaceMeasure';

export interface ChartFrame {
  width: number;
  height: number;
  /** Marges en unités du cadre : gauche, droite, haut, bas. */
  pad: { left: number; right: number; top: number; bottom: number };
}

export interface ChartBand {
  kind: Exclude<SampleKind, 'measured'>;
  x0: number;
  x1: number;
}

export interface ChartModel {
  frame: ChartFrame;
  /** Un tracé par suite d'échantillons mesurés consécutifs (chemin SVG : `M x y L x y …`). */
  runs: string[];
  bands: ChartBand[];
  /** Abscisse de chaque échantillon. */
  xs: number[];
  /** Ordonnée de chaque échantillon mesuré, `null` sinon. */
  ys: (number | null)[];
  yMinM: number;
  yMaxM: number;
  /** Rapport de l'échelle verticale à l'échelle horizontale (1 = profil à l'échelle). `null` : indéfini. */
  exaggeration: number | null;
  /** Graduations de l'axe vertical, en mètres, de bas en haut. */
  ticksM: number[];
}

/** Un pas « rond » (1, 2, 5 x 10^n) pour viser `count` graduations sur `range`. */
export function niceStep(range: number, count: number): number {
  if (!(range > 0)) return 1;
  const raw = range / Math.max(1, count);
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const normalized = raw / magnitude;
  const factor =
    normalized < 1.5 ? 1 : normalized < 3.5 ? 2 : normalized < 7.5 ? 5 : 10;
  return factor * magnitude;
}

/**
 * Étendue verticale minimale du cadre, en mètres : un profil plat (une plaine, ou des hauteurs égales au quantum près)
 * ne s'étire pas sur toute la hauteur, ce qui ferait lire du relief là où il n'y en a pas et afficherait une
 * exagération verticale sans signification.
 */
export const MIN_SPAN_M = 20;

export function buildChart(result: MeasureOk, frame: ChartFrame): ChartModel {
  const { samples } = result;
  const heights = samples
    .map((sample) => sample.heightM)
    .filter((h): h is number => h !== null);
  let low = heights.length ? Math.min(...heights) : 0;
  let high = heights.length ? Math.max(...heights) : 1;
  if (high - low < MIN_SPAN_M) {
    const middle = (high + low) / 2;
    low = middle - MIN_SPAN_M / 2;
    high = middle + MIN_SPAN_M / 2;
  }
  const step = niceStep(high - low, 4);
  const yMinM = Math.floor(low / step) * step;
  const yMaxM = Math.ceil(high / step) * step;
  const innerW = frame.width - frame.pad.left - frame.pad.right;
  const innerH = frame.height - frame.pad.top - frame.pad.bottom;
  const length = result.distance.referenceKm || 1;
  const xOf = (km: number): number => frame.pad.left + (km / length) * innerW;
  const yOf = (m: number): number =>
    frame.pad.top + (1 - (m - yMinM) / (yMaxM - yMinM)) * innerH;

  const xs = samples.map((sample) => xOf(sample.distanceKm));
  const ys = samples.map((sample) =>
    sample.heightM === null ? null : yOf(sample.heightM)
  );

  const runs: string[] = [];
  let current: string[] = [];
  const flush = (): void => {
    if (current.length > 0) runs.push(current.join(' '));
    current = [];
  };
  samples.forEach((sample, index) => {
    const y = ys[index];
    if (sample.kind !== 'measured' || y === null || y === undefined) {
      flush();
      return;
    }
    current.push(
      `${current.length === 0 ? 'M' : 'L'}${round(xs[index]!)} ${round(y)}`
    );
  });
  flush();

  // Bandes : de la mi-distance à l'échantillon précédent à la mi-distance au suivant.
  const bands: ChartBand[] = [];
  samples.forEach((sample, index) => {
    if (sample.kind === 'measured') return;
    const x0 = index === 0 ? xs[0]! : (xs[index - 1]! + xs[index]!) / 2;
    const x1 =
      index === samples.length - 1
        ? xs[index]!
        : (xs[index]! + xs[index + 1]!) / 2;
    const last = bands[bands.length - 1];
    if (last && last.kind === sample.kind && Math.abs(last.x1 - x0) < 1e-6)
      last.x1 = x1;
    else bands.push({ kind: sample.kind, x0, x1 });
  });

  const horizontalPerM = innerW / (length * 1000);
  const verticalPerM = innerH / (yMaxM - yMinM);
  const ticksM: number[] = [];
  for (let m = yMinM; m <= yMaxM + step / 2; m += step) ticksM.push(m);

  return {
    frame,
    runs,
    bands,
    xs,
    ys,
    yMinM,
    yMaxM,
    exaggeration:
      horizontalPerM > 0 && verticalPerM > 0
        ? verticalPerM / horizontalPerM
        : null,
    ticksM,
  };
}

const round = (value: number): number => Math.round(value * 100) / 100;

/** L'échantillon le plus proche d'une abscisse du cadre (le curseur suit la souris et le doigt). */
export function nearestSample(model: ChartModel, x: number): number {
  let best = 0;
  let bestGap = Infinity;
  model.xs.forEach((sampleX, index) => {
    const gap = Math.abs(sampleX - x);
    if (gap < bestGap) {
      bestGap = gap;
      best = index;
    }
  });
  return best;
}
