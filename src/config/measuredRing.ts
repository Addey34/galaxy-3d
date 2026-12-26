/** Les anneaux dessinés depuis des mesures : profil d'opacité et albédo, pour la scène ET pour les vignettes de partage. */
import saturnProfile from '@/config/ringProfileSaturn.json';
import { GLOBE_DISPLAY_RATIO, ringAlbedos } from '@/config/ringPhotometry';
import {
  HAUMEA_OCCULTATION,
  HAUMEA_RING,
  QUAOAR_OCCULTATION,
  QUAOAR_RINGS,
} from '@/config/ringStructures';
import {
  bandedProfile,
  decodeProfile,
  denseRingIoverF,
  particlePhase,
  uniformProfile,
  type RingProfile,
} from '@/core/denseRing';
import { DISPLAY_LUMINANCE_PER_ALBEDO } from '@/core/displayAlbedo';
import { KM_PER_AU } from '@/core/ScaleService';

export interface MeasuredRing {
  readonly profile: RingProfile;
  /** Albédo linéaire (rouge, vert, bleu) à un rayon en km. */
  readonly albedoAt: ReturnType<typeof ringAlbedos>;
  /**
   * Luminance affichée du globe sur celle qu'aurait une sphère de Lambert de son albédo : l'anneau reçoit le même rapport, sinon il
   * paraîtrait trop clair à côté de lui.
   */
  readonly displayRatio: number;
  /** Demi-angle sous lequel le corps voit le Soleil : largeur de la pénombre. */
  readonly sunHalfAngle: number;
  /** Par combien l'aide d'instrument multiplie la lumière de l'anneau (10 par défaut). */
  readonly assistedGain?: number;
}

const SUN_RADIUS_KM = 696_000;
const sunHalfAngle = (distanceAu: number): number =>
  SUN_RADIUS_KM / (distanceAu * KM_PER_AU);

function saturn(): MeasuredRing {
  const profile = decodeProfile(saturnProfile);
  return {
    profile,
    albedoAt: ringAlbedos(profile),
    displayRatio: GLOBE_DISPLAY_RATIO,
    sunHalfAngle: sunHalfAngle(9.58),
  };
}

/**
 * L'anneau d'Hauméa, dont on ne connaît que la largeur, l'opacité et la luminosité moyennes : le même partout, et gris (sa couleur
 * n'est pas mesurée). L'albédo est celui qui rend l'I/F publié, à l'opposition et sous l'inclinaison de l'occultation.
 */
function haumea(): MeasuredRing {
  const { span, bands } = HAUMEA_RING;
  const { tau } = bands[0]!;
  const mu = Math.sin((HAUMEA_OCCULTATION.openingDeg * Math.PI) / 180);
  const albedo =
    HAUMEA_OCCULTATION.ioverF /
    denseRingIoverF(1, tau, { phaseDeg: 0, mu, mu0: mu, lit: true });
  return {
    profile: uniformProfile(span, 10, tau),
    albedoAt: () => [albedo, albedo, albedo],
    // Sa surface est affichée à la clarté de référence (`core/displayAlbedo.ts`), pas à celle d'une carte.
    displayRatio: DISPLAY_LUMINANCE_PER_ALBEDO / 1.5,
    sunHalfAngle: sunHalfAngle(43.1),
  };
}

/**
 * Les deux anneaux de Quaoar, à leur opacité publiée. Leur clarté n'est pas mesurée : chaque grain est supposé renvoyer autant de
 * lumière que le sol de Quaoar, en gris. L'arc dense de l'anneau extérieur manque : ni sa longueur ni sa place ne sont connues.
 */
function quaoar(): MeasuredRing {
  const albedo = (4 * QUAOAR_OCCULTATION.albedo) / particlePhase(0);
  return {
    profile: bandedProfile(QUAOAR_RINGS.span, 1, QUAOAR_RINGS.bands, 64),
    albedoAt: () => [albedo, albedo, albedo],
    displayRatio: DISPLAY_LUMINANCE_PER_ALBEDO / 1.5,
    sunHalfAngle: sunHalfAngle(43.1),
    assistedGain: 100,
  };
}

const RINGS = { saturn, haumea, quaoar };

export function measuredRing(id: string): MeasuredRing {
  if (!(id in RINGS)) throw new Error(`profil d'anneau inconnu : ${id}`);
  return RINGS[id as keyof typeof RINGS]();
}
