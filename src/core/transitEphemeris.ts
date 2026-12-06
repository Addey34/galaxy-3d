/**
 * Éphémérides de transit (GAL-TRANSIT-PHASE-001) : calculs PURS, sans DOM ni réseau.
 *
 * Ce que ce module sait faire, et RIEN d'autre :
 *  - dire si une planète a une éphéméride de transit défendable (T0, période, référentiel, incertitudes, MÊME
 *    publication pour T0 et période), sinon pourquoi non (`buildEphemeris`) ;
 *  - donner la phase orbitale et les instants de transit autour d'une date, avec l'incertitude qui CROÎT avec le nombre
 *    de périodes écoulées (`phaseAt`, `transitTime`, `transitsAround`) ;
 *  - décrire la forme d'un transit à partir de la profondeur, de la durée, du rapport des rayons et du paramètre
 *    d'impact PUBLIÉS (`transitModel`) : un MODÈLE trapézoïdal, jamais un relevé.
 *
 * Ce que la phase de transit n'est PAS : une position orbitale 3D. Elle dit où la planète est sur son orbite par rapport à
 * la ligne de visée ; elle ne dit rien de l'orientation de l'orbite dans le ciel (le nœud ascendant n'est pas publié).
 *
 * Référentiels. L'archive range des « milieux de transit » en BJD_TDB, en BJD sans échelle dite, en JD ou HJD en UTC…
 * `classifyFrame` les range en deux choses : l'échelle de temps (TDB ou UTC, ramenée à TDB), et un PLANCHER SYSTÉMATIQUE
 * (secondes) qui reste quand le référentiel n'est pas dit en entier. Un référentiel absent rend l'éphéméride non
 * calculable.
 *
 * Incertitudes. L'incertitude du temps de transit à l'époque n est σ(n) = σ_T0 + |n| σ_P au PIRE (covariance inconnue,
 * corrélation parfaite et de même signe) et sqrt(σ_T0² + (n σ_P)²) si T0 et P sont INDÉPENDANTS. La publication ne donne
 * pas la covariance : les DEUX sont rendues, et le verdict « phase connue » s'appuie sur la borne, la plus prudente. Une
 * incertitude asymétrique est ramenée à la plus grande des deux.
 */
import { jdTdbFromDate } from './timeScale';

const DAY_S = 86_400;
const UNIX_EPOCH_JD = 2_440_587.5;
/** Seconde-lumière par unité astronomique : 499,004 784 s (distance Terre-Soleil en temps de lumière). */
export const LIGHT_SECONDS_PER_AU = 499.004_784;

/** Phase connue à mieux que cette fraction de la période (borne prudente) : au-delà, la vue DIT « phase non connue ». */
export const PHASE_KNOWN_FRACTION = 0.05;

export type TimeScaleName = 'tdb' | 'utc';
export interface FrameClass {
  /** Libellé de l'archive, tel quel. */
  label: string;
  scale: TimeScaleName;
  origin: 'barycentric' | 'heliocentric' | 'unstated';
  /** L'échelle ou l'origine est SUPPOSÉE (l'archive ne la dit pas en entier). */
  assumed: boolean;
  /**
   * Vrai : le temps est BARYCENTRIQUE (`BJD*`), l'origine est exacte et seule l'échelle (UTC ou TDB) se convertit. Faux :
   * l'origine (Soleil, Terre, inconnue) n'est PAS corrigée vers le barycentre, elle est couverte par le plancher
   * systématique : une approximation prudente, jamais une conversion exacte.
   */
  originExact: boolean;
  /** Erreur systématique résiduelle, en jours, ajoutée à l'incertitude de T0. */
  systematicDays: number;
}

/** Plancher d'un écart d'origine (centre de masse, Soleil, Terre) : au plus 499 s ; un HJD vs BJD n'excède pas ~5 s. */
const GEOCENTRIC_FLOOR_S = 500;
const HELIOCENTRIC_FLOOR_S = 5;
/** Un BJD dont l'échelle n'est pas dite : s'il était UTC, l'écart au TDB serait TDB - UTC (~69 s). */
const SCALE_FLOOR_S = 70;

export function classifyFrame(label: string | null): FrameClass | null {
  if (!label) return null;
  const d = (
    scale: TimeScaleName,
    origin: FrameClass['origin'],
    assumed: boolean,
    floorS: number
  ): FrameClass => ({
    label,
    scale,
    origin,
    assumed,
    originExact: origin === 'barycentric',
    systematicDays: floorS / DAY_S,
  });
  switch (label) {
    case 'BJD-TDB':
      return d('tdb', 'barycentric', false, 0);
    // TT - TDB < 2 ms : même échelle à l'échelle d'un temps de transit.
    case 'BJD-TT':
      return d('tdb', 'barycentric', false, 0.002);
    case 'BJD-UTC':
      return d('utc', 'barycentric', false, 0);
    case 'BJD':
      return d('tdb', 'barycentric', true, SCALE_FLOOR_S);
    case 'HJD-TDB':
      return d('tdb', 'heliocentric', false, HELIOCENTRIC_FLOOR_S);
    case 'HJD-UTC':
      return d('utc', 'heliocentric', false, HELIOCENTRIC_FLOOR_S);
    case 'HJD':
      return d(
        'utc',
        'heliocentric',
        true,
        HELIOCENTRIC_FLOOR_S + SCALE_FLOOR_S
      );
    case 'JD':
      return d('utc', 'unstated', true, GEOCENTRIC_FLOOR_S + SCALE_FLOOR_S);
    default:
      return null;
  }
}

/** Jour julien UTC d'un instant. */
export function jdUtcFromDate(date: Date): number {
  return date.getTime() / (DAY_S * 1000) + UNIX_EPOCH_JD;
}
export function dateFromJdUtc(jd: number): Date {
  return new Date((jd - UNIX_EPOCH_JD) * DAY_S * 1000);
}
/** TDB - UTC en jours à un jour julien UTC. */
export function tdbMinusUtcDays(jdUtc: number): number {
  return jdTdbFromDate(dateFromJdUtc(jdUtc)) - jdUtc;
}

/** Une grandeur publiée avec ses incertitudes (haute positive, basse négative, comme l'archive). */
export interface Measured {
  value: number;
  errUpper: number | null;
  errLower: number | null;
}
/** La plus grande des deux incertitudes, en valeur absolue ; null si aucune n'est publiée. */
export function sigmaOf(
  m: Pick<Measured, 'errUpper' | 'errLower'>
): number | null {
  const a = m.errUpper === null ? null : Math.abs(m.errUpper);
  const b = m.errLower === null ? null : Math.abs(m.errLower);
  if (a === null && b === null) return null;
  return Math.max(a ?? 0, b ?? 0);
}

export interface EphemerisInput {
  t0: Measured | null;
  /** Indice de la publication de T0 (celle de `refs` du paquet), ou null. */
  t0Ref: number | null;
  frame: string | null;
  period: Measured | null;
  periodRef: number | null;
  /**
   * L'archive classe-t-elle la planète « détectée en transit » ? Sinon `t0` est un temps de CONJONCTION déduit d'un ajustement
   * (vitesses radiales…), PAS un transit observé : la vue le dit. Défaut : vrai.
   */
  transiting?: boolean;
  /** Libellés lisibles des deux publications (pour les dire quand elles diffèrent). */
  t0RefLabel?: string | null;
  periodRefLabel?: string | null;
}

export type EphemerisRefusal =
  'noT0' | 'noPeriod' | 'noFrame' | 'mixedReferences';

export interface TransitEphemeris {
  /** T0 ramené en jours juliens TDB (barycentre du système solaire). */
  t0Jd: number;
  sigmaT0Days: number | null;
  periodDays: number;
  sigmaPeriodDays: number | null;
  frame: FrameClass;
  /** Faux : `t0` est un temps de conjonction inféré, la planète n'a pas de transit détecté. */
  transiting: boolean;
  /** Erreur systématique du référentiel, en jours. */
  systematicDays: number;
}

/**
 * Trois états, jamais confondus :
 *  - `propagable` : T0 et période ont chacun une incertitude publiée, on propage ;
 *  - `nominal` : l'éphéméride se calcule mais une incertitude manque : la phase est NOMINALE, aucune borne, rien à dessiner
 *    comme une prédiction ;
 *  - `refused` : pas d'éphéméride (voir `EphemerisRefusal`).
 */
export type EphemerisStatus = 'propagable' | 'nominal' | 'refused';
export function ephemerisStatus(r: EphemerisResult): EphemerisStatus {
  if (!r.ok) return 'refused';
  return r.ephemeris.sigmaT0Days !== null &&
    r.ephemeris.sigmaPeriodDays !== null
    ? 'propagable'
    : 'nominal';
}

export type EphemerisResult =
  | { ok: true; ephemeris: TransitEphemeris }
  | {
      ok: false;
      reason: EphemerisRefusal;
      /** Pour `mixedReferences` : les deux publications. */
      t0RefLabel?: string | null;
      periodRefLabel?: string | null;
    };

/**
 * Construit l'éphéméride, ou REFUSE avec la raison. T0 et période doivent venir de la MÊME publication : les mêler
 * (T0 d'un article, période d'un autre) ignore leur corrélation et peut décaler un transit lointain de plusieurs
 * incertitudes ; la composite de l'archive le fait parfois, la vue ne le prolonge pas.
 */
export function buildEphemeris(input: EphemerisInput): EphemerisResult {
  if (!input.t0) return { ok: false, reason: 'noT0' };
  if (!input.period || !(input.period.value > 0))
    return { ok: false, reason: 'noPeriod' };
  const frame = classifyFrame(input.frame);
  if (!frame) return { ok: false, reason: 'noFrame' };
  if (
    input.t0Ref === null ||
    input.periodRef === null ||
    input.t0Ref !== input.periodRef
  )
    return {
      ok: false,
      reason: 'mixedReferences',
      t0RefLabel: input.t0RefLabel ?? null,
      periodRefLabel: input.periodRefLabel ?? null,
    };
  const t0Jd =
    frame.scale === 'utc'
      ? input.t0.value + tdbMinusUtcDays(input.t0.value)
      : input.t0.value;
  return {
    ok: true,
    ephemeris: {
      t0Jd,
      sigmaT0Days: sigmaOf(input.t0),
      periodDays: input.period.value,
      sigmaPeriodDays: sigmaOf(input.period),
      frame,
      transiting: input.transiting !== false,
      systematicDays: frame.systematicDays,
    },
  };
}

/** Une date (jours juliens TDB) à l'époque n d'un transit : n = (t - T0) / P. */
export function epochAt(e: TransitEphemeris, jdTdb: number): number {
  return (jdTdb - e.t0Jd) / e.periodDays;
}

export interface Timing {
  jdTdb: number;
  /** Nombre de périodes depuis T0 (signé, entier pour un transit). */
  cycles: number;
  /** Incertitude si T0 et P sont indépendants (quadratique), jours ; null sans σ publiées. */
  sigmaIndependentDays: number | null;
  /** Borne : corrélation parfaite et de même signe (linéaire), jours ; null sans σ publiées. */
  sigmaBoundDays: number | null;
}

function sigmas(
  e: TransitEphemeris,
  cycles: number
): Pick<Timing, 'sigmaIndependentDays' | 'sigmaBoundDays'> {
  // À l'époque de T0 elle-même, la période n'intervient pas.
  const atT0 = cycles === 0;
  if (e.sigmaT0Days === null || (!atT0 && e.sigmaPeriodDays === null))
    return { sigmaIndependentDays: null, sigmaBoundDays: null };
  const sp = atT0 ? 0 : (e.sigmaPeriodDays as number);
  const n = Math.abs(cycles);
  return {
    sigmaIndependentDays: Math.hypot(e.sigmaT0Days, n * sp, e.systematicDays),
    sigmaBoundDays: e.sigmaT0Days + n * sp + e.systematicDays,
  };
}

/** L'instant du transit d'époque entière n, avec son incertitude. */
export function transitTime(e: TransitEphemeris, n: number): Timing {
  return {
    jdTdb: e.t0Jd + n * e.periodDays,
    cycles: n,
    ...sigmas(e, n),
  };
}

export type TransitKind = 'reference' | 'calculated' | 'predicted';

/**
 * La nature d'un instant de transit. Galaxy ne détient AUCUN transit individuel observé, seulement l'éphéméride publiée :
 *  - `reference` : l'époque T0 elle-même (le milieu de transit ajusté que la publication donne) ;
 *  - `calculated` : un transit PASSÉ calculé par l'éphéméride (pas une observation retrouvée) ;
 *  - `predicted` : un transit à venir.
 * Le passé et l'avenir se jugent à `nowJdTdb`.
 */
export function transitKind(
  n: number,
  jdTdb: number,
  nowJdTdb: number
): TransitKind {
  if (n === 0) return 'reference';
  return jdTdb > nowJdTdb ? 'predicted' : 'calculated';
}

export interface Phase {
  /** Phase en [0, 1), 0 = milieu de transit. */
  phase: number;
  /** Époque (réelle) n = (t - T0) / P. */
  epoch: number;
  /** Incertitudes de la phase (fraction de période) ; null sans σ publiées. */
  sigmaIndependent: number | null;
  sigmaBound: number | null;
  /** Phase connue à mieux que PHASE_KNOWN_FRACTION (borne prudente) ; faux sans σ. */
  known: boolean;
}

export function phaseAt(e: TransitEphemeris, jdTdb: number): Phase {
  const epoch = epochAt(e, jdTdb);
  const phase = epoch - Math.floor(epoch);
  // L'incertitude se propage avec l'époque FRACTIONNAIRE (la distance réelle à T0), pas avec l'entier le plus proche.
  const s = sigmas(e, Math.abs(epoch));
  const frac = (d: number | null) => (d === null ? null : d / e.periodDays);
  const sigmaBound = frac(s.sigmaBoundDays);
  return {
    phase,
    epoch,
    sigmaIndependent: frac(s.sigmaIndependentDays),
    sigmaBound,
    known: sigmaBound !== null && sigmaBound < PHASE_KNOWN_FRACTION,
  };
}

/** Les transits qui encadrent une date : `before` avant elle, `after` après (époques entières, les plus proches). */
export function transitsAround(
  e: TransitEphemeris,
  jdTdb: number,
  before: number,
  after: number
): Timing[] {
  const epoch = epochAt(e, jdTdb);
  const first = Math.floor(epoch) - before + 1;
  const last = Math.floor(epoch) + after;
  const out: Timing[] = [];
  for (let n = first; n <= last; n++) out.push(transitTime(e, n));
  return out;
}

/**
 * Le décalage, en jours, à AJOUTER à un instant barycentrique pour avoir celui de la lumière à la Terre :
 * t_Terre = t_bary - (r_Terre · n) / c, avec r la position de la Terre au barycentre (UA, équatorial J2000) et n la
 * direction de l'étoile. Au plus 499 s, selon la saison.
 */
export function earthArrivalShiftDays(
  earthBaryAu: readonly [number, number, number],
  raDeg: number,
  decDeg: number
): number {
  const ra = (raDeg * Math.PI) / 180;
  const dec = (decDeg * Math.PI) / 180;
  const n = [
    Math.cos(dec) * Math.cos(ra),
    Math.cos(dec) * Math.sin(ra),
    Math.sin(dec),
  ];
  const along =
    earthBaryAu[0] * n[0]! + earthBaryAu[1] * n[1]! + earthBaryAu[2] * n[2]!;
  return (-along * LIGHT_SECONDS_PER_AU) / DAY_S;
}

/**
 * Les deux sens de la conversion « instant à la Terre (ms UTC) » <-> « jours TDB au barycentre » ; `shiftDays(jdUtc)` donne
 * le décalage de lumière `earthArrivalShiftDays` à ce jour (la Terre bouge, il dépend de la date). Deux corrections
 * DISTINCTES : l'échelle de temps (TDB - UTC, ~69 s) et l'origine spatiale (Terre -> barycentre, jusqu'à 499 s). Le sens
 * retour itère une fois : le décalage varie de moins d'une milliseconde sur la correction elle-même.
 */
export function barycentricJdFromEarthMs(
  ms: number,
  shiftDays: (jdUtc: number) => number
): number {
  const jdUtc = jdUtcFromDate(new Date(ms));
  return jdUtc + tdbMinusUtcDays(jdUtc) - shiftDays(jdUtc);
}
export function earthMsFromBarycentricJd(
  jdTdb: number,
  shiftDays: (jdUtc: number) => number
): number {
  let jdUtc = jdTdb - tdbMinusUtcDays(jdTdb);
  jdUtc = jdTdb - tdbMinusUtcDays(jdUtc);
  // jdUtc approche l'instant à la Terre ; son décalage de lumière s'ajoute.
  jdUtc += shiftDays(jdUtc);
  return dateFromJdUtc(jdUtc).getTime();
}

/* ------------------------------------------------------------------ forme d'un transit */

export interface ShapeInput {
  /** Rapport des rayons planète / étoile publié (k), ou null. */
  ratio: number | null;
  /** Profondeur publiée, en POUR CENT, ou null. */
  depthPercent: number | null;
  /** Durée publiée, premier au dernier contact, en HEURES, ou null. */
  durationHours: number | null;
  /** Paramètre d'impact publié, ou null. */
  impact: number | null;
}

export type DepthSource = 'published' | 'ratioSquared';
export type Contacts = 'trapezoid' | 'vShaped' | 'boxNoIngress';

export interface TransitModel {
  /** Profondeur (fraction du flux) et d'où elle vient. */
  depth: number;
  depthSource: DepthSource;
  /** Durée totale T14 en jours, et durée d'une entrée/sortie τ (jours) ; null si non modélisable. */
  durationDays: number;
  ingressDays: number | null;
  contacts: Contacts;
  /** Profondeur publiée et k² publiés mutuellement compatibles (à un facteur 2 près) ? null si l'un manque. */
  depthConsistent: boolean | null;
  /**
   * Transit rasant (b > 1 - k) : le disque de la planète n'est qu'en partie devant l'étoile ; k² SURESTIME alors la
   * profondeur. Une profondeur tirée de k² est une BORNE HAUTE (`depthSource` = `ratioSquared`), la publiée reste la valeur.
   */
  grazing: boolean;
  /** Ce que le modèle ne contient pas : toujours dit à l'écran. */
  limbDarkening: false;
}

/**
 * Le modèle trapézoïdal simplifié (Winn 2010, éqs. 14-19) : T14 et δ publiés ; l'entrée/sortie τ = T14 k / (1 - b² + k)
 * (b < 1 - k), sinon forme en V (τ = T14 / 2) ; sans k ou sans b, une BOÎTE sans entrée (dite). La profondeur est la
 * valeur publiée quand elle existe (elle contient l'assombrissement centre-bord que k² ignore), sinon k². Sans durée, ou
 * sans profondeur NI rapport des rayons, il n'y a pas de modèle (null) : rien n'est inventé.
 */
export function transitModel(input: ShapeInput): TransitModel | null {
  const finite = (v: number | null): v is number =>
    v !== null && Number.isFinite(v);
  const durationHours = finite(input.durationHours)
    ? input.durationHours
    : null;
  if (durationHours === null || !(durationHours > 0)) return null;
  const ratio = finite(input.ratio) && input.ratio > 0 ? input.ratio : null;
  const impact =
    finite(input.impact) && input.impact >= 0 ? input.impact : null;
  // Pas de transit possible : le disque de la planète ne touche jamais celui de l'étoile.
  if (ratio !== null && impact !== null && impact >= 1 + ratio) return null;
  // Une profondeur physique est dans ]0, 1[ (une étoile entièrement masquée n'est pas un transit).
  const depthPct = finite(input.depthPercent) ? input.depthPercent : null;
  const published =
    depthPct !== null && depthPct > 0 && depthPct < 100 ? depthPct / 100 : null;
  const fromRatio = ratio !== null && ratio < 1 ? ratio * ratio : null;
  const depth = published ?? fromRatio;
  if (depth === null) return null;
  const durationDays = durationHours / 24;
  const grazing = ratio !== null && impact !== null && impact > 1 - ratio;
  let contacts: Contacts = 'boxNoIngress';
  let ingressDays: number | null = null;
  if (ratio !== null && ratio > 0 && impact !== null && impact >= 0) {
    if (grazing) {
      contacts = 'vShaped';
      ingressDays = durationDays / 2;
    } else {
      contacts = 'trapezoid';
      ingressDays = Math.min(
        durationDays / 2,
        (durationDays * ratio) / (1 - impact * impact + ratio)
      );
    }
  }
  return {
    depth,
    depthSource: published !== null ? 'published' : 'ratioSquared',
    durationDays,
    ingressDays,
    contacts,
    depthConsistent:
      published !== null && fromRatio !== null
        ? published / fromRatio > 0.5 && published / fromRatio < 2
        : null,
    grazing,
    limbDarkening: false,
  };
}

/**
 * Le transit est-il GÉOMÉTRIQUEMENT impossible avec ces paramètres publiés (b >= 1 + k) ? Distinct d'un modèle absent
 * faute de données : ici les données existent et se contredisent avec un transit détecté.
 */
export function transitImpossible(
  ratio: number | null,
  impact: number | null
): boolean {
  return (
    ratio !== null &&
    impact !== null &&
    Number.isFinite(ratio) &&
    Number.isFinite(impact) &&
    ratio > 0 &&
    impact >= 1 + ratio
  );
}

/** Flux relatif (1 = hors transit) à `dtDays` du milieu du transit. */
export function modelFlux(m: TransitModel, dtDays: number): number {
  const x = Math.abs(dtDays);
  const half = m.durationDays / 2;
  if (x >= half) return 1;
  if (m.ingressDays === null) return 1 - m.depth;
  const flatHalf = half - m.ingressDays;
  if (x <= flatHalf) return 1 - m.depth;
  return 1 - (m.depth * (half - x)) / m.ingressDays;
}

/* ------------------------------------------------------------------ cohérence géométrique */

export interface GeometryInput {
  periodDays: number;
  /** Demi-grand axe en UA et rayon de l'étoile en rayons solaires (a / R*), ou null. */
  semiMajorAxisAu: number | null;
  starRadiusSun: number | null;
  ratio: number | null;
  impact: number | null;
  eccentricity: number | null;
  /** Argument du périastre, degrés. */
  omegaDeg: number | null;
}
const AU_PER_SOLAR_RADIUS = 6.957e8 / 1.495_978_707e11;

/** a / R* ; null si l'un manque. */
export function axisOverStarRadius(
  g: Pick<GeometryInput, 'semiMajorAxisAu' | 'starRadiusSun'>
): number | null {
  if (
    g.semiMajorAxisAu === null ||
    g.starRadiusSun === null ||
    !(g.starRadiusSun > 0)
  )
    return null;
  return g.semiMajorAxisAu / (g.starRadiusSun * AU_PER_SOLAR_RADIUS);
}

/**
 * La durée T14 que la géométrie PUBLIÉE implique (Winn 2010, éq. 14 avec le facteur d'excentricité de l'éq. 16), en
 * heures, ou null si une donnée manque ou si le transit n'a pas lieu (b > 1 + k). Un contrôle de COHÉRENCE avec la durée
 * publiée, pas une source de durée : l'archive mêle parfois des publications.
 */
export interface ImpliedDuration {
  hours: number;
  /** Vrai : l'excentricité n'est pas publiée, l'orbite est SUPPOSÉE circulaire (dit à l'écran). */
  assumedCircular: boolean;
}
export function impliedDuration(g: GeometryInput): ImpliedDuration | null {
  const ar = axisOverStarRadius(g);
  if (ar === null || g.ratio === null || g.impact === null) return null;
  if (![g.periodDays, g.ratio, g.impact].every(Number.isFinite)) return null;
  // Excentricité publiée non nulle sans argument du périastre : la durée ne se calcule pas, on ne suppose rien.
  if (g.eccentricity !== null && g.eccentricity > 0 && g.omegaDeg === null)
    return null;
  const eccentric = g.eccentricity !== null && g.omegaDeg !== null;
  // b = (a/R*) cos i (1 - e²) / (1 + e sin ω) (Winn 2010, éq. 7) ; circulaire sans e.
  const e = eccentric ? (g.eccentricity as number) : 0;
  const w = eccentric ? ((g.omegaDeg as number) * Math.PI) / 180 : 0;
  const shape = (1 - e * e) / (1 + e * Math.sin(w));
  const cosI = g.impact / (ar * shape);
  if (!(cosI >= 0 && cosI < 1)) return null;
  const sinI = Math.sqrt(1 - cosI * cosI);
  const chord = Math.sqrt(Math.max(0, (1 + g.ratio) ** 2 - g.impact ** 2));
  if (chord === 0) return null;
  const arg = chord / (ar * sinI);
  if (!(arg < 1)) return null;
  let t = (g.periodDays / Math.PI) * Math.asin(arg);
  if (eccentric) t *= Math.sqrt(1 - e * e) / (1 + e * Math.sin(w));
  return { hours: t * 24, assumedCircular: g.eccentricity === null };
}
