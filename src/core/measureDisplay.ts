/**
 * UNE MESURE (`MeasureOk`) → DES LIGNES PRÊTES À AFFICHER — module pur, testé (GAL-SURFACE-SCIENCE-001).
 *
 * Même contrat que `core/inspectDisplay` : résultat, unités, langue et traducteur entrent, du texte sort, sans DOM.
 * Tout ce que l'écran a le droit de DIRE est décidé ici :
 *
 *  - une grandeur sans valeur (`null`) s'écrit « indisponible » AVEC sa raison, jamais 0 ;
 *  - la distance dit SUR QUOI elle est comptée (la surface de référence), et la longueur du profil comme la ligne
 *    droite 3D sont des lignes à part : trois nombres, trois définitions ;
 *  - une hauteur dit par rapport à QUOI : une sphère de référence ou un ellipsoïde, jamais « niveau de la mer » ;
 *  - la finesse se dit en trois nombres (source, grille servie, pas des valeurs) et celui qui compte ;
 *  - ce qui n'est pas une mesure (transition, sans mesure, indisponible, comblé) est COMPTÉ et nommé.
 */
import type { MeasureLimit, MeasureOk, SampleKind } from './surfaceMeasure';
import type { UnitSystem } from './units';

export type Translate = (
  key: string,
  vars?: Record<string, string | number>
) => string;

export interface DisplayContext {
  t: Translate;
  locale: string;
  units: UnitSystem;
}

export interface MeasureRow {
  id:
    | 'distance'
    | 'straight'
    | 'profile'
    | 'delta'
    | 'min'
    | 'max'
    | 'slopeNet'
    | 'slopeMax';
  label: string;
  /** La valeur et son unité, ou « indisponible ». */
  value: string;
  /** Précision de la valeur, ou la RAISON de son absence. */
  detail: string | null;
  available: boolean;
}

export interface MeasureText {
  rows: MeasureRow[];
  /** Lignes de finesse (source, grille servie, pas des valeurs, effective). */
  resolution: string[];
  /** Par rapport à quoi les hauteurs sont comptées, et ce qu'elles contiennent encore. */
  reference: string[];
  /** Nature des échantillons comptés, une phrase par nature présente. */
  coverage: string[];
  /** Limites de la mesure, une phrase chacune. */
  limits: string[];
  /** Exagération verticale du profil dessiné, ou `null`. */
  exaggeration: string | null;
}

const NBSP = ' ';
const FT_PER_M = 1 / 0.3048;
const KM_PER_MI = 1.609344;

function number(locale: string, value: number, digits: number): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value);
}

/** Une longueur en km, écrite en m ou km (pi ou mi) selon son ordre de grandeur et les unités choisies. */
export function lengthText(km: number, ctx: DisplayContext): string {
  const sign = km < 0 ? '-' : '';
  const abs = Math.abs(km);
  if (ctx.units === 'metric') {
    if (abs < 1)
      return `${sign}${number(ctx.locale, abs * 1000, abs * 1000 < 10 ? 1 : 0)}${NBSP}m`;
    const digits = abs >= 100 ? 0 : abs >= 10 ? 1 : 2;
    return `${sign}${number(ctx.locale, abs, digits)}${NBSP}km`;
  }
  const mi = abs / KM_PER_MI;
  if (mi < 1) {
    const ft = abs * 1000 * FT_PER_M;
    return `${sign}${number(ctx.locale, ft, ft < 10 ? 1 : 0)}${NBSP}ft`;
  }
  const digits = mi >= 100 ? 0 : mi >= 10 ? 1 : 2;
  return `${sign}${number(ctx.locale, mi, digits)}${NBSP}mi`;
}

/** Une hauteur en mètres : toujours au mètre ou au pied près, la finesse des valeurs ne va pas plus loin. */
export function heightText(m: number, ctx: DisplayContext): string {
  // `|| 0` : Math.round(-0,2) vaut -0, que l'écriture localisée rendrait « -0 m ».
  if (ctx.units === 'metric')
    return `${number(ctx.locale, Math.round(m) || 0, 0)}${NBSP}m`;
  return `${number(ctx.locale, Math.round(m * FT_PER_M) || 0, 0)}${NBSP}ft`;
}

/** Une hauteur signée (une différence) : « +2 000 m », « −300 m ». */
export function signedHeightText(m: number, ctx: DisplayContext): string {
  const text = heightText(Math.abs(m), ctx);
  if (Math.round(m) === 0) return text;
  return `${m < 0 ? '−' : '+'}${text}`;
}

/** Un angle de pente, au dixième de degré, signé. */
export function slopeText(deg: number, ctx: DisplayContext): string {
  const text = `${number(ctx.locale, Math.abs(deg), 1)}°`;
  if (Math.round(deg * 10) === 0) return text;
  return `${deg < 0 ? '−' : '+'}${text}`;
}

/** Latitude / longitude écrites avec leurs points cardinaux (« 43,30° S, 11,22° O »). */
export function coordinateText(
  latitudeDeg: number,
  longitudeDeg: number,
  ctx: DisplayContext
): string {
  const ns = ctx.t(latitudeDeg >= 0 ? 'inspect.dir.N' : 'inspect.dir.S');
  const ew = ctx.t(longitudeDeg >= 0 ? 'inspect.dir.E' : 'inspect.dir.W');
  return `${number(ctx.locale, Math.abs(latitudeDeg), 2)}°${NBSP}${ns}, ${number(ctx.locale, Math.abs(longitudeDeg), 2)}°${NBSP}${ew}`;
}

const REASON: Record<string, string> = {
  gaps: 'measure.why.gaps',
  endpoint: 'measure.why.endpoint',
  none: 'measure.why.none',
  underResolved: 'measure.why.underResolved',
};

export function describeMeasure(
  result: MeasureOk,
  ctx: DisplayContext
): MeasureText {
  const { t } = ctx;
  const limits = new Set<MeasureLimit>(result.limits);
  const why = (key: keyof typeof REASON): string => t(REASON[key]!);
  const unavailable = t('measure.unavailable');

  const row = (
    id: MeasureRow['id'],
    value: string | null,
    detail: string | null,
    reason: string
  ): MeasureRow => ({
    id,
    label: t(`measure.row.${id}`),
    value: value ?? unavailable,
    detail: value === null ? reason : detail,
    available: value !== null,
  });

  const { distance, elevation, slope } = result;
  const rows: MeasureRow[] = [
    row(
      'distance',
      lengthText(distance.referenceKm, ctx),
      result.reference.flattening > 1e-3
        ? t('measure.row.distance.form', {
            pct: number(ctx.locale, result.reference.flattening * 100, 1),
          })
        : null,
      ''
    ),
    row(
      'straight',
      distance.straightLineKm === null
        ? null
        : lengthText(distance.straightLineKm, ctx),
      null,
      why('endpoint')
    ),
    row(
      'profile',
      distance.profileKm === null ? null : lengthText(distance.profileKm, ctx),
      null,
      why('gaps')
    ),
    row(
      'delta',
      elevation.deltaM === null
        ? null
        : signedHeightText(elevation.deltaM, ctx),
      elevation.aM !== null && elevation.bM !== null
        ? t('measure.row.delta.detail', {
            a: heightText(elevation.aM, ctx),
            b: heightText(elevation.bM, ctx),
          })
        : null,
      why('endpoint')
    ),
    row(
      'min',
      elevation.min ? heightText(elevation.min.heightM, ctx) : null,
      elevation.min
        ? t('measure.row.at', {
            distance: lengthText(
              result.samples[elevation.min.index]!.distanceKm,
              ctx
            ),
          })
        : null,
      why('none')
    ),
    row(
      'max',
      elevation.max ? heightText(elevation.max.heightM, ctx) : null,
      elevation.max
        ? t('measure.row.at', {
            distance: lengthText(
              result.samples[elevation.max.index]!.distanceKm,
              ctx
            ),
          })
        : null,
      why('none')
    ),
    row(
      'slopeNet',
      slope.netDeg === null ? null : slopeText(slope.netDeg, ctx),
      null,
      limits.has('underResolved') ? why('underResolved') : why('endpoint')
    ),
    row(
      'slopeMax',
      slope.maxDeg === null ? null : slopeText(slope.maxDeg, ctx),
      slope.baselineM === null
        ? null
        : t('measure.row.slopeMax.detail', {
            baseline: lengthText(slope.baselineM / 1000, ctx),
          }),
      limits.has('underResolved') ? why('underResolved') : why('gaps')
    ),
  ];

  const res = result.resolution;
  const resolution = [
    res.nativeM === null
      ? t('measure.res.nativeUnknown')
      : t('measure.res.native', { value: lengthText(res.nativeM / 1000, ctx) }),
    t('measure.res.served', { value: lengthText(res.servedM / 1000, ctx) }),
    t('measure.res.quantum', { value: lengthText(res.quantumM / 1000, ctx) }),
    t('measure.res.effective', {
      value: lengthText(res.effectiveM / 1000, ctx),
      step:
        result.samples.length > 1
          ? lengthText(result.samples[1]!.distanceKm, ctx)
          : unavailable,
    }),
  ];

  const ref = result.reference;
  const reference: string[] = [
    ref.kind === 'sphere'
      ? t('measure.ref.sphere', {
          radius: lengthText(ref.datumRadiusKm, ctx),
        })
      : t('measure.ref.ellipsoid', {
          axes: ref
            .radiiKm!.map((radius) => number(ctx.locale, radius, 1))
            .join(' × '),
        }),
  ];
  if (ref.relative) reference.push(t('measure.ref.relative'));
  if (ref.geoidUndulationM)
    reference.push(
      t('measure.ref.geoid', {
        low: heightText(ref.geoidUndulationM.min, ctx),
        high: heightText(ref.geoidUndulationM.max, ctx),
      })
    );

  const coverage: string[] = [];
  const kinds: SampleKind[] = ['measured', 'transition', 'none', 'unavailable'];
  for (const kind of kinds) {
    const count = result.coverage[kind];
    // « Tout mesuré » ne demande aucune phrase : seules les natures qui ne le sont pas sont nommées.
    if (count === 0 || kind === 'measured') continue;
    coverage.push(
      t(`measure.cov.${kind}`, { count: number(ctx.locale, count, 0) })
    );
  }

  const notes: string[] = [];
  if (limits.has('underResolved')) notes.push(t('measure.limit.underResolved'));
  if (limits.has('levelReduced')) notes.push(t('measure.limit.levelReduced'));
  if (limits.has('budget'))
    notes.push(
      t('measure.limit.budget', {
        count: number(ctx.locale, result.tiles.deniedPoints, 0),
        total: number(ctx.locale, result.coverage.total, 0),
        max: number(ctx.locale, result.tiles.max, 0),
      })
    );
  if (limits.has('filled') && result.filledFraction !== null)
    notes.push(
      t('measure.limit.filled', {
        pct: number(ctx.locale, result.filledFraction * 100, 1),
      })
    );

  return {
    rows,
    resolution,
    reference,
    coverage,
    limits: notes,
    exaggeration: null,
  };
}

/** « ×12 » : l'exagération verticale du profil dessiné, une décimale sous 10. */
export function exaggerationText(
  factor: number | null,
  ctx: DisplayContext
): string | null {
  if (factor === null || !Number.isFinite(factor)) return null;
  return ctx.t('measure.exaggeration', {
    factor: number(ctx.locale, factor, factor < 10 ? 1 : 0),
  });
}
