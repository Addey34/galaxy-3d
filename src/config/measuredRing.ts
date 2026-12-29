/** Les anneaux dessinés depuis des mesures : profil d'opacité et albédo, pour la scène ET pour les vignettes de partage. */
import saturnProfile from '@/config/ringProfileSaturn.json';
import { GLOBE_DISPLAY_RATIO, ringAlbedos } from '@/config/ringPhotometry';
import {
  CHARIKLO_OCCULTATION,
  CHARIKLO_RINGS,
  CHIRON_OCCULTATION,
  CHIRON_RINGS,
  HAUMEA_OCCULTATION,
  HAUMEA_RING,
  NEPTUNE_ARCS,
  NEPTUNE_BRIGHTNESS,
  NEPTUNE_RINGS,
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
import type { ArcMotion } from '@/core/ringArcs';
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
  /** Lumière diffusée selon l'angle de phase, `facteur × (pi - phase)^exposant` : celle de Callisto par défaut. */
  readonly phaseLaw?: readonly [factor: number, exponent: number];
  /** Plusieurs anneaux étroits et bien opaques (Chariklo, Chiron) : la fiche en parle au pluriel. */
  readonly several?: true | 'changing' | undefined;
  /** Arcs denses d'un anneau mince, au-delà du rayon `innerKm`. */
  readonly arcs?: {
    readonly motion: ArcMotion;
    readonly since: number;
    readonly innerKm: number;
    /** Profondeur optique et lumière d'un arc, en multiples de celles de l'anneau : un pixel plus large que lui le garde. */
    readonly depthRatio: number;
    readonly arcs: readonly {
      readonly aheadDeg: number;
      readonly lengthDeg: number;
      readonly lightRatio: number;
    }[];
  };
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

/** Les anneaux de Chariklo, à l'I/F publié, comme celui d'Hauméa. */
function chariklo(): MeasuredRing {
  const { span, bands } = CHARIKLO_RINGS;
  const mu = Math.sin((CHARIKLO_OCCULTATION.openingDeg * Math.PI) / 180);
  const albedo =
    CHARIKLO_OCCULTATION.ioverF /
    denseRingIoverF(1, bands[0]!.tau, {
      phaseDeg: 0,
      mu,
      mu0: mu,
      lit: true,
    });
  return {
    profile: bandedProfile(span, 0.5, bands, 1),
    albedoAt: () => [albedo, albedo, albedo],
    displayRatio: DISPLAY_LUMINANCE_PER_ALBEDO / 1.5,
    sunHalfAngle: sunHalfAngle(15.7),
    several: CHARIKLO_RINGS.measured?.several,
  };
}

/** Les anneaux de Chiron : comme ceux de Quaoar, leur clarté est supposée celle de son sol. */
function chiron(): MeasuredRing {
  const albedo = (4 * CHIRON_OCCULTATION.albedo) / particlePhase(0);
  return {
    profile: bandedProfile(CHIRON_RINGS.span, 1, CHIRON_RINGS.bands, 1),
    albedoAt: () => [albedo, albedo, albedo],
    displayRatio: DISPLAY_LUMINANCE_PER_ALBEDO / 1.5,
    sunHalfAngle: sunHalfAngle(13.7),
    several: CHIRON_RINGS.measured?.several,
  };
}

/**
 * Les anneaux de Neptune, à l'éclat que Webb a mesuré. Une bande mince renvoie `mu x I/F = A P tau / 4` : l'albédo est celui qui rend
 * la largeur équivalente publiée. Galle, vu mais pas mesuré, prend celui de ses voisins de même opacité. Le même éclat dans toutes les
 * directions : à contre-jour la poussière brille davantage (Voyager 2), mais aucune loi publiée lue ici ne dit de combien.
 */
function neptune(): MeasuredRing {
  const { bands, span } = NEPTUNE_RINGS;
  // Deux, et non un : l'albédo de la texture reste sous 1.
  const factor = 2;
  const albedo = (brightnessM: number, tauKm: number): number =>
    (4 * brightnessM) / (factor * 1000 * tauKm);
  const tauKm = (feature: string): number => {
    const band = bands.find((b) => b.feature === feature)!;
    return band.tau * (band.outerKm - band.innerKm);
  };
  const adams = albedo(NEPTUNE_BRIGHTNESS.adamsM, tauKm('Adams'));
  const others = albedo(
    NEPTUNE_BRIGHTNESS.leVerrierToAragoM,
    tauKm('Le Verrier') + tauKm('Lassell')
  );
  return {
    profile: bandedProfile(span, 7.5, bands, 500),
    albedoAt: (km) => {
      const value = km > NEPTUNE_ARCS.innerKm ? adams : others;
      return [value, value, value];
    },
    displayRatio: 1,
    sunHalfAngle: sunHalfAngle(30.07),
    assistedGain: 1000,
    phaseLaw: [factor, 0],
    arcs: {
      ...NEPTUNE_ARCS,
      depthRatio: NEPTUNE_ARCS.tau / bands.at(-1)!.tau,
      arcs: NEPTUNE_ARCS.arcs.map(({ aheadDeg, lengthDeg, brightnessM }) => ({
        aheadDeg,
        lengthDeg,
        lightRatio: brightnessM / NEPTUNE_BRIGHTNESS.adamsM,
      })),
    },
  };
}

const RINGS = { saturn, haumea, quaoar, neptune, chariklo, chiron };

export function measuredRing(id: string): MeasuredRing {
  if (!(id in RINGS)) throw new Error(`profil d'anneau inconnu : ${id}`);
  return RINGS[id as keyof typeof RINGS]();
}
