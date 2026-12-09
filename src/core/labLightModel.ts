/**
 * LUMIÈRE ET ÉCLIPSES : le modèle géométrique Soleil, Terre, Lune (GAL-SCIENCE-LAB-002). Module PUR (ni DOM, ni
 * Three.js, ni i18n), testé par des références calculées à part.
 *
 * Ce que c'est : la géométrie de TROIS SPHÈRES vues du centre de la Terre. Deux angles libres décrivent la Lune :
 * `elongationDeg` (la différence de longitude écliptique Lune − Soleil : 0 = nouvelle Lune, 180 = pleine Lune) et
 * `argumentOfLatitudeDeg` (la distance de la Lune à son nœud, qui fixe sa latitude écliptique sin β = sin i · sin u).
 * Ce que ce n'est PAS : une éphéméride. Dans le ciel réel ces deux angles ne sont pas libres, ils avancent avec les
 * dates ; le modèle les laisse libres exprès, pour montrer ce que chacun change. Il ne prédit AUCUNE éclipse datée.
 *
 * Quatre grandeurs que le texte ne confond jamais :
 *   - la FRACTION ÉCLAIRÉE de la Lune (phase) : géométrie Soleil-Lune-Terre, (1 + cos i) / 2 avec i l'angle de phase ;
 *   - la FRACTION OCCULTÉE du disque solaire : aire de recouvrement des deux disques, divisée par l'aire du Soleil
 *     (« obscuration ») ; la MAGNITUDE d'une éclipse, elle, est une fraction du DIAMÈTRE : les deux diffèrent ;
 *   - la profondeur dans l'OMBRE de la Terre (éclipse de Lune), en fraction du diamètre lunaire immergé ;
 *   - un éclat apparent : jamais calculé ici (assombrissement centre-bord, couronne, adaptation de l'œil). La courbe
 *     perceptuelle de `core/eclipse.ts` (`SHADOW_GAMMA`) sert au rendu de la scène, PAS à mesurer un éclairement.
 *
 * Réutilise `core/discGeometry` (rayon angulaire, recouvrement de deux disques), extrait de `core/eclipse.ts` sans
 * changer son comportement. Observateur au CENTRE de la Terre : la parallaxe d'un lieu est ignorée, sauf dans la
 * limite d'éclipse « visible quelque part sur Terre » (`solarEarthLimitDeg`).
 *
 * Références : Meeus, Astronomical Algorithms, 2e éd. (1998), ch. 48 (angle de phase : tan i = R sin ψ / (Δ − R cos ψ)) ;
 * NASA NSSDCA Moon Fact Sheet (inclinaison 5,145°, périgée et apogée moyens 363 300 et 405 500 km, mise à jour du
 * 2024-01-11). Les rayons et distances moyennes viennent du catalogue, jamais d'ici.
 */
import { angularRadius, occultationFraction } from './discGeometry';

const RAD = Math.PI / 180;
const DEG = 180 / Math.PI;

/** Inclinaison de l'orbite lunaire sur l'écliptique (°) : NSSDCA Moon Fact Sheet. Constante de RÉFÉRENCE, hors catalogue. */
export const MOON_INCLINATION_DEG = 5.145;
/** Périgée et apogée MOYENS de l'orbite lunaire (km) : NSSDCA Moon Fact Sheet. Les extrêmes d'une date donnée vont au-delà. */
export const MOON_MEAN_PERIGEE_KM = 363_300;
export const MOON_MEAN_APOGEE_KM = 405_500;

/** Périhélie et aphélie de la Terre (km) : NSSDCA Earth Fact Sheet (147,095 et 152,100 millions de km, 2024-11-15). Référence, hors catalogue. */
export const EARTH_PERIHELION_KM = 147_095_000;
export const EARTH_APHELION_KM = 152_100_000;

export interface LightBodies {
  readonly sunRadiusKm: number;
  readonly earthRadiusKm: number;
  readonly moonRadiusKm: number;
}

export interface LightState {
  /** Différence de longitude écliptique Lune − Soleil (°) : 0 nouvelle Lune, 180 pleine Lune. */
  readonly elongationDeg: number;
  /** Distance de la Lune à son nœud sur son orbite (°) : 0 ou 180 = dans l'écliptique. */
  readonly argumentOfLatitudeDeg: number;
  readonly moonDistanceKm: number;
  readonly sunDistanceKm: number;
  readonly inclinationDeg: number;
}

const clamp = (v: number, lo: number, hi: number): number =>
  Math.min(hi, Math.max(lo, v));

/** Latitude écliptique de la Lune (°), exacte : sin β = sin i · sin u. */
export function moonLatitudeDeg(
  argumentOfLatitudeDeg: number,
  inclinationDeg: number
): number {
  return (
    Math.asin(
      clamp(
        Math.sin(inclinationDeg * RAD) * Math.sin(argumentOfLatitudeDeg * RAD),
        -1,
        1
      )
    ) * DEG
  );
}

/** Élongation géocentrique ψ (°, de 0 à 180) : l'angle ciel entre Soleil et Lune, cos ψ = cos β · cos E. */
export function geocentricElongationDeg(
  elongationDeg: number,
  latitudeDeg: number
): number {
  return (
    Math.acos(
      clamp(Math.cos(latitudeDeg * RAD) * Math.cos(elongationDeg * RAD), -1, 1)
    ) * DEG
  );
}

/**
 * Angle de phase i (°) : l'angle Soleil-Lune-Terre vu de la Lune (Meeus, ch. 48). Il n'est PAS exactement 180° − ψ : le
 * Soleil n'est pas à l'infini. À ψ = 90° il vaut 89,85°, donc la Lune est un peu plus qu'à moitié éclairée au quadrant.
 */
export function phaseAngleDeg(
  psiDeg: number,
  sunDistanceKm: number,
  moonDistanceKm: number
): number {
  const psi = psiDeg * RAD;
  return (
    Math.atan2(
      sunDistanceKm * Math.sin(psi),
      moonDistanceKm - sunDistanceKm * Math.cos(psi)
    ) * DEG
  );
}

/** Fraction du disque lunaire qui est éclairée : (1 + cos i) / 2. */
export function illuminatedFraction(phaseAngle: number): number {
  return (1 + Math.cos(phaseAngle * RAD)) / 2;
}

export type PhaseName =
  | 'new'
  | 'waxingCrescent'
  | 'firstQuarter'
  | 'waxingGibbous'
  | 'full'
  | 'waningGibbous'
  | 'lastQuarter'
  | 'waningCrescent';

/**
 * Le nom conventionnel de la phase, d'après la fraction éclairée (nouvelle sous 2 %, pleine au-dessus de 98 %, quartier
 * entre 48 et 52 %) et le sens : la Lune croît quand son élongation est entre 0 et 180°. Les seuils sont ceux DU
 * LABORATOIRE, une convention d'affichage, pas une définition de l'UAI.
 */
export function phaseName(elongationDeg: number, fraction: number): PhaseName {
  const e = ((elongationDeg % 360) + 360) % 360;
  const waxing = e > 0 && e < 180;
  if (fraction < 0.02) return 'new';
  if (fraction >= 0.98) return 'full';
  if (fraction >= 0.48 && fraction <= 0.52)
    return waxing ? 'firstQuarter' : 'lastQuarter';
  if (fraction < 0.5) return waxing ? 'waxingCrescent' : 'waningCrescent';
  return waxing ? 'waxingGibbous' : 'waningGibbous';
}

/** Diamètre angulaire (°) d'une sphère de rayon `radiusKm` vue de `distanceKm`. */
export function angularDiameterDeg(
  radiusKm: number,
  distanceKm: number
): number {
  return 2 * angularRadius(radiusKm, distanceKm) * DEG;
}

/** Parallaxe horizontale équatoriale (°) : le rayon de la Terre vu de `distanceKm`. */
export function horizontalParallaxDeg(
  earthRadiusKm: number,
  distanceKm: number
): number {
  return angularRadius(earthRadiusKm, distanceKm) * DEG;
}

export interface Geometry {
  readonly latitudeDeg: number;
  /** Séparation ciel Soleil-Lune (°) = élongation géocentrique. */
  readonly separationDeg: number;
  readonly sunRadiusDeg: number;
  readonly moonRadiusDeg: number;
  readonly phaseAngleDeg: number;
  readonly illuminated: number;
  readonly phase: PhaseName;
}

/** Tout ce que la géométrie donne pour un état : latitude, séparation, rayons apparents, phase. */
export function geometry(state: LightState, bodies: LightBodies): Geometry {
  const latitudeDeg = moonLatitudeDeg(
    state.argumentOfLatitudeDeg,
    state.inclinationDeg
  );
  const separationDeg = geocentricElongationDeg(
    state.elongationDeg,
    latitudeDeg
  );
  const angle = phaseAngleDeg(
    separationDeg,
    state.sunDistanceKm,
    state.moonDistanceKm
  );
  const illuminated = illuminatedFraction(angle);
  return {
    latitudeDeg,
    separationDeg,
    sunRadiusDeg: angularRadius(bodies.sunRadiusKm, state.sunDistanceKm) * DEG,
    moonRadiusDeg:
      angularRadius(bodies.moonRadiusKm, state.moonDistanceKm) * DEG,
    phaseAngleDeg: angle,
    illuminated,
    phase: phaseName(state.elongationDeg, illuminated),
  };
}

export type SolarEclipseKind = 'none' | 'partial' | 'annular' | 'total';

export interface SolarEclipse {
  readonly kind: SolarEclipseKind;
  /** Part de l'AIRE du disque solaire cachée (obscuration), 0 à 1. Le disque est supposé uniforme. */
  readonly obscuration: number;
  /** Part du DIAMÈTRE solaire couverte (magnitude) ; d'une éclipse centrale, le rapport Lune / Soleil (au-dessus de 1 en totalité). */
  readonly magnitude: number;
  /** Rapport des diamètres apparents Lune / Soleil : au-dessus de 1 la totalité est possible. */
  readonly sizeRatio: number;
}

/** L'éclipse de Soleil vue du centre de la Terre pour cette géométrie : le type, l'obscuration et la magnitude. */
export function solarEclipse(g: Geometry): SolarEclipse {
  const s = g.sunRadiusDeg;
  const m = g.moonRadiusDeg;
  const sep = g.separationDeg;
  const sizeRatio = s > 0 ? m / s : 0;
  if (!(sep < s + m))
    return { kind: 'none', obscuration: 0, magnitude: 0, sizeRatio };
  const obscuration = occultationFraction(s * RAD, m * RAD, sep * RAD);
  let kind: SolarEclipseKind = 'partial';
  if (m >= s && sep <= m - s) kind = 'total';
  else if (m < s && sep <= s - m) kind = 'annular';
  // Magnitude (NASA, Meeus) : la part du DIAMÈTRE solaire couverte ; d'une éclipse centrale, le rapport des diamètres.
  const magnitude = kind === 'partial' ? (s + m - sep) / (2 * s) : m / s;
  return { kind, obscuration, magnitude, sizeRatio };
}

export interface EarthShadow {
  /** Rayon angulaire (°) de l'ombre de la Terre à la distance de la Lune, vu du centre de la Terre. */
  readonly umbraRadiusDeg: number;
  /** Idem pour la pénombre. */
  readonly penumbraRadiusDeg: number;
}

/**
 * Le cône d'ombre de la Terre à la distance de la Lune : demi-angles asin((R☉ ∓ R⊕) / D) (ombre : Soleil moins Terre ;
 * pénombre : Soleil plus Terre), rayon du cône atan2(R⊕ ∓ Δ tan α, Δ). Sphères parfaites, ni atmosphère ni
 * aplatissement : l'ombre réelle paraît un peu plus large à cause de l'atmosphère, NON modélisé et dit.
 */
export function earthShadow(
  state: LightState,
  bodies: LightBodies
): EarthShadow {
  const ratioU =
    (bodies.sunRadiusKm - bodies.earthRadiusKm) / state.sunDistanceKm;
  const ratioP =
    (bodies.sunRadiusKm + bodies.earthRadiusKm) / state.sunDistanceKm;
  const alphaU = Math.asin(clamp(ratioU, -1, 1));
  const alphaP = Math.asin(clamp(ratioP, -1, 1));
  const d = state.moonDistanceKm;
  return {
    umbraRadiusDeg:
      Math.atan2(bodies.earthRadiusKm - d * Math.tan(alphaU), d) * DEG,
    penumbraRadiusDeg:
      Math.atan2(bodies.earthRadiusKm + d * Math.tan(alphaP), d) * DEG,
  };
}

export type LunarEclipseKind = 'none' | 'penumbral' | 'partial' | 'total';

export interface LunarEclipse {
  readonly kind: LunarEclipseKind;
  /** Distance (°) entre le centre de la Lune et l'axe de l'ombre (le point opposé au Soleil). */
  readonly axisSeparationDeg: number;
  /** Part de l'AIRE du disque lunaire dans l'ombre. */
  readonly umbralCoverage: number;
  /** Part de l'AIRE dans la pénombre (ombre comprise). */
  readonly penumbralCoverage: number;
  /** Magnitude de l'ombre (Meeus) : part du DIAMÈTRE lunaire immergée dans l'ombre, négative avant d'y entrer. */
  readonly umbralMagnitude: number;
}

/** L'éclipse de Lune pour cette géométrie : la Lune est comparée au cône d'ombre de la Terre. */
export function lunarEclipse(g: Geometry, shadow: EarthShadow): LunarEclipse {
  const m = g.moonRadiusDeg;
  const axis = 180 - g.separationDeg;
  const umbra = shadow.umbraRadiusDeg;
  const penumbra = shadow.penumbraRadiusDeg;
  const umbralCoverage = occultationFraction(m * RAD, umbra * RAD, axis * RAD);
  const penumbralCoverage = occultationFraction(
    m * RAD,
    penumbra * RAD,
    axis * RAD
  );
  let kind: LunarEclipseKind = 'none';
  if (axis < penumbra + m) kind = 'penumbral';
  if (axis < umbra + m) kind = 'partial';
  if (axis + m <= umbra) kind = 'total';
  return {
    kind,
    axisSeparationDeg: axis,
    umbralCoverage,
    penumbralCoverage,
    umbralMagnitude: (umbra + m - axis) / (2 * m),
  };
}

export interface EclipseLimits {
  /** Latitude lunaire maximale (°) d'une éclipse de Soleil vue DU CENTRE de la Terre : s☉ + sL. */
  readonly solarGeocentricDeg: number;
  /** Limite d'une éclipse partielle visible QUELQUE PART sur Terre : s☉ + sL + (π_L − π☉), la parallaxe relative. */
  readonly solarEarthDeg: number;
  /** Limites d'une éclipse de Lune : pénombrale, partielle (ombre touchée), totale. */
  readonly lunarPenumbralDeg: number;
  readonly lunarPartialDeg: number;
  readonly lunarTotalDeg: number;
}

/**
 * Les latitudes lunaires (°) au-delà desquelles il n'y a plus d'éclipse, À LA SYZYGIE (là, la séparation est la latitude).
 * Plus la limite est large, plus l'éclipse est fréquente : c'est tout l'argument de la rareté.
 */
export function eclipseLimits(
  state: LightState,
  bodies: LightBodies
): EclipseLimits {
  const g = geometry({ ...state, elongationDeg: 0 }, bodies);
  const shadow = earthShadow(state, bodies);
  const m = g.moonRadiusDeg;
  const parallaxMoon = horizontalParallaxDeg(
    bodies.earthRadiusKm,
    state.moonDistanceKm
  );
  const parallaxSun = horizontalParallaxDeg(
    bodies.earthRadiusKm,
    state.sunDistanceKm
  );
  return {
    solarGeocentricDeg: g.sunRadiusDeg + m,
    solarEarthDeg: g.sunRadiusDeg + m + parallaxMoon - parallaxSun,
    lunarPenumbralDeg: shadow.penumbraRadiusDeg + m,
    lunarPartialDeg: shadow.umbraRadiusDeg + m,
    lunarTotalDeg: shadow.umbraRadiusDeg - m,
  };
}

/**
 * La distance maximale (°) au nœud, de part et d'autre, pour que la latitude reste sous `limitDeg` : sin u = sin β / sin i.
 * Au-delà de l'inclinaison elle-même, la Lune ne s'éloigne jamais assez de l'écliptique : 90° (toute l'orbite).
 */
export function nodeWindowDeg(
  limitDeg: number,
  inclinationDeg: number
): number {
  if (limitDeg <= 0) return 0;
  const x = Math.sin(limitDeg * RAD) / Math.sin(inclinationDeg * RAD);
  return x >= 1 ? 90 : Math.asin(x) * DEG;
}

/**
 * La part des syzygies qui donnent une éclipse si la Lune est à une distance au nœud ÉQUIRÉPARTIE : (2 / π) · asin(sin β_lim /
 * sin i). C'est une hypothèse de MODÈLE (les angles du ciel réel ne sont pas tirés au hasard) ; elle donne un ordre
 * de grandeur, jamais un calendrier.
 */
export function eclipseShare(limitDeg: number, inclinationDeg: number): number {
  if (limitDeg <= 0) return 0;
  return (2 / Math.PI) * (nodeWindowDeg(limitDeg, inclinationDeg) * RAD);
}

/** Mois synodique (jours) : 1 / (1/P_Lune − 1/P_Terre), à partir des périodes SIDÉRALES publiées. */
export function synodicMonthDays(
  moonSiderealDays: number,
  earthSiderealDays: number
): number {
  return 1 / (1 / moonSiderealDays - 1 / earthSiderealDays);
}

/** Un nombre de syzygies de chaque sorte par année : année sidérale / mois synodique (une nouvelle Lune par mois). */
export function lunationsPerYear(
  earthSiderealDays: number,
  synodicDays: number
): number {
  return earthSiderealDays / synodicDays;
}

/** Les états de départ pédagogiques : un clic les pose. */
export const LIGHT_PRESETS = {
  /** Une nouvelle Lune dans l'écliptique : éclipse de Soleil. */
  solarAtNode: { elongationDeg: 0, argumentOfLatitudeDeg: 0 },
  /** La même nouvelle Lune loin de son nœud : le disque lunaire passe au-dessus du Soleil, pas d'éclipse. */
  solarOffNode: { elongationDeg: 0, argumentOfLatitudeDeg: 90 },
  /** Pleine Lune dans l'écliptique : éclipse de Lune. */
  lunarAtNode: { elongationDeg: 180, argumentOfLatitudeDeg: 0 },
  /** Pleine Lune loin du nœud : la Lune passe à côté de l'ombre. */
  lunarOffNode: { elongationDeg: 180, argumentOfLatitudeDeg: 90 },
  firstQuarter: { elongationDeg: 90, argumentOfLatitudeDeg: 90 },
} as const;

/**
 * La longitude du nœud ascendant, MESURÉE depuis le Soleil (°), déduite des deux angles de l'état : la Lune est à `E` du
 * Soleil et à `u` de son nœud, donc tan(E − Ω) = cos i · tan u. Sert à dessiner l'orbite inclinée vue par la tranche.
 */
export function nodeElongationDeg(
  elongationDeg: number,
  argumentOfLatitudeDeg: number,
  inclinationDeg: number
): number {
  const u = argumentOfLatitudeDeg * RAD;
  return (
    elongationDeg -
    Math.atan2(Math.cos(inclinationDeg * RAD) * Math.sin(u), Math.cos(u)) * DEG
  );
}

/** La latitude (°) de l'orbite à l'élongation `E`, pour un nœud donné : sin β = sin i · sin u', tan u' = tan(E − Ω) / cos i. */
export function orbitLatitudeAtDeg(
  elongationDeg: number,
  nodeElongation: number,
  inclinationDeg: number
): number {
  const d = (elongationDeg - nodeElongation) * RAD;
  const u = Math.atan2(
    Math.sin(d) / Math.cos(inclinationDeg * RAD),
    Math.cos(d)
  );
  return (
    Math.asin(clamp(Math.sin(inclinationDeg * RAD) * Math.sin(u), -1, 1)) * DEG
  );
}
