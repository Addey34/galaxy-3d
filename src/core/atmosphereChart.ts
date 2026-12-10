/**
 * LA GÉOMÉTRIE DES COURBES D'ATMOSPHÈRE (GAL-ATMOSPHERE-SCIENCE-002). Module PUR : échelles, graduations, tracés, couleur de
 * la colonne. L'interface (`ui/labAtmosphereView`) ne fait que poser ces nombres dans un SVG.
 *
 * Les graduations se calculent dans l'unité AFFICHÉE (milles, psi) puis se reportent dans l'unité de la donnée : un axe
 * gradué à 62,1 mi n'est pas un axe gradué à 100 km. `factor` est « unité affichée par unité de donnée ».
 */

export interface Scale {
  readonly log: boolean;
  readonly domain: readonly [number, number];
  readonly range: readonly [number, number];
  toPx(value: number): number;
  fromPx(px: number): number;
}

/**
 * Dix puissance un exposant entier, EXACT : `10 ** -5` rend 0,000009999999999999999 sur certaines plateformes (Linux, CI de
 * GAL-ATMOSPHERE-SCIENCE-002), la lecture de « 1e-5 » rend toujours la valeur la plus proche. Un exposant non entier (le
 * retour d'un pixel vers une pression, `fromPx`) garde la puissance.
 */
function pow10(exponent: number): number {
  return Number.isInteger(exponent) ? Number(`1e${exponent}`) : 10 ** exponent;
}

/** Une échelle affine (`log` faux) ou logarithmique décimale (`log` vrai : le domaine et les valeurs sont des pressions). */
export function makeScale(
  domain: readonly [number, number],
  range: readonly [number, number],
  log = false
): Scale {
  const [d0, d1] = log
    ? [Math.log10(domain[0]), Math.log10(domain[1])]
    : domain;
  const span = d1 - d0 || 1;
  const [r0, r1] = range;
  return {
    log,
    domain,
    range,
    toPx: (value) => {
      const v = log ? Math.log10(value) : value;
      return r0 + ((v - d0) / span) * (r1 - r0);
    },
    fromPx: (px) => {
      const v = d0 + ((px - r0) / (r1 - r0 || 1)) * span;
      return log ? pow10(v) : v;
    },
  };
}

/** Des graduations « rondes » (1, 2, 5 × 10ⁿ) entre deux bornes, au plus `target` environ. */
export function niceLinearTicks(
  min: number,
  max: number,
  target = 5
): number[] {
  const low = Math.min(min, max);
  const high = Math.max(min, max);
  const span = high - low;
  if (!(span > 0)) return [low];
  const rough = span / target;
  const magnitude = pow10(Math.floor(Math.log10(rough)));
  const residual = rough / magnitude;
  // Les seuils de d3 (racines de 2, 10 et 50) : le pas le plus proche du pas voulu, pas toujours le plus petit.
  const step =
    (residual >= Math.sqrt(50)
      ? 10
      : residual >= Math.sqrt(10)
        ? 5
        : residual >= Math.sqrt(2)
          ? 2
          : 1) * magnitude;
  const ticks: number[] = [];
  for (let v = Math.ceil(low / step) * step; v <= high + step * 1e-9; v += step)
    ticks.push(Math.abs(v) < step * 1e-9 ? 0 : Number(v.toPrecision(12)));
  return ticks;
}

/** Les décades entières comprises dans `[min, max]` (valeurs, pas exposants), au plus une sur `every`. */
export function logDecadeTicks(
  min: number,
  max: number,
  maxTicks = 7
): number[] {
  const low = Math.min(min, max);
  const high = Math.max(min, max);
  const first = Math.ceil(Math.log10(low) - 1e-9);
  const last = Math.floor(Math.log10(high) + 1e-9);
  const out: number[] = [];
  const stride = Math.max(1, Math.ceil((last - first + 1) / maxTicks));
  for (let e = first; e <= last; e += stride) out.push(pow10(e));
  return out;
}

/** Les valeurs 1, 2 et 5 × 10ⁿ comprises dans `[min, max]` : les graduations d'un axe logarithmique étroit (une décade). */
export function logSubTicks(min: number, max: number): number[] {
  const low = Math.min(min, max);
  const high = Math.max(min, max);
  const out: number[] = [];
  for (
    let e = Math.floor(Math.log10(low)) - 1;
    e <= Math.ceil(Math.log10(high));
    e++
  )
    for (const m of [1, 2, 5]) {
      const v = m * pow10(e);
      if (v >= low * (1 - 1e-9) && v <= high * (1 + 1e-9)) out.push(v);
    }
  return out;
}

/** Les graduations d'un axe dans l'unité de la DONNÉE, calculées dans l'unité affichée. */
export function axisTicks(
  domain: readonly [number, number],
  log: boolean,
  factor: number,
  target = 5
): number[] {
  const shown: [number, number] = [domain[0] * factor, domain[1] * factor];
  const ticks = log
    ? logDecadeTicks(shown[0], shown[1], target + 2)
    : niceLinearTicks(shown[0], shown[1], target);
  return ticks.map((tick) => tick / factor);
}

export interface PlotPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * Un tracé SVG (`M…L…`) d'une suite de points, allégé : au plus un point par `bin` pixels verticaux, en gardant le
 * premier, le dernier et les extrêmes horizontaux de chaque case, pour qu'un pic étroit ne disparaisse pas. Le tracé est
 * un dessin ; la lecture d'un échantillon ne passe jamais par lui.
 */
export function linePath(points: readonly PlotPoint[], bin = 1): string {
  if (points.length === 0) return '';
  const kept: PlotPoint[] = [];
  let bucket: PlotPoint[] = [];
  let bucketKey = Math.floor((points[0] as PlotPoint).y / bin);
  const flush = (): void => {
    if (bucket.length === 0) return;
    const first = bucket[0] as PlotPoint;
    const last = bucket.at(-1) as PlotPoint;
    let min = first;
    let max = first;
    for (const p of bucket) {
      if (p.x < min.x) min = p;
      if (p.x > max.x) max = p;
    }
    const picked = [first, min, max, last].filter(
      (p, i, all) => all.indexOf(p) === i
    );
    picked.sort((a, b) => bucket.indexOf(a) - bucket.indexOf(b));
    kept.push(...picked);
    bucket = [];
  };
  for (const point of points) {
    const key = Math.floor(point.y / bin);
    if (key !== bucketKey) {
      flush();
      bucketKey = key;
    }
    bucket.push(point);
  }
  flush();
  return kept
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)} ${p.y.toFixed(1)}`)
    .join('');
}

/**
 * La couleur d'une température dans la colonne : une rampe sombre-chaude, à luminosité croissante (lisible en niveaux de
 * gris et pour les daltonismes courants), sur une échelle LOGARITHMIQUE de la température du profil (Jupiter va de 107 à
 * 900 K, un partage linéaire n'en distinguerait que le haut). La couleur n'est jamais seule : la valeur est écrite.
 */
const RAMP: readonly (readonly [number, number, number])[] = [
  [28, 20, 82],
  [96, 36, 130],
  [170, 52, 112],
  [232, 104, 62],
  [250, 176, 54],
  [252, 236, 150],
];

export function temperatureFraction(
  kelvin: number,
  min: number,
  max: number
): number {
  if (!(max > min)) return 0;
  const f =
    (Math.log(kelvin) - Math.log(min)) / (Math.log(max) - Math.log(min));
  return Math.min(1, Math.max(0, f));
}

export function rampColor(fraction: number): string {
  const f = Math.min(1, Math.max(0, fraction)) * (RAMP.length - 1);
  const i = Math.min(RAMP.length - 2, Math.floor(f));
  const k = f - i;
  const a = RAMP[i] as readonly [number, number, number];
  const b = RAMP[i + 1] as readonly [number, number, number];
  const channel = (n: 0 | 1 | 2): number =>
    Math.round(a[n] + (b[n] - a[n]) * k);
  return `rgb(${channel(0)} ${channel(1)} ${channel(2)})`;
}
