/**
 * LES BOUCLIERS MAGNÉTIQUES (lot 40) : la distance publiée du bord côté Soleil, en rayons de la planète tels que chaque publication
 * les définit, et l'axe magnétique. Deux distances quand la publication en donne deux, parce que le vent solaire comprime ou relâche
 * le bouclier. Lu le 31 décembre 2026.
 */
import { Body } from 'astronomy-engine';
import type { ShieldPlanet } from '@/core/frontierView';
import type { RemeasuredDay } from '@/core/magneticAxis';

export interface MagneticShield {
  /** Le rayon qui sert d'unité à la publication (km). */
  unitKm: number;
  /** Distances du bord côté Soleil, en rayons, de la plus courte à la plus longue. */
  noses: readonly number[];
  /** L'ouverture de la queue (α), et si elle a été mesurée autour de CETTE planète. */
  flare: number;
  ownShape: boolean;
  /** Pôle magnétique du dipôle : latitude et longitude EST (degrés). `null` : confondu avec l'axe de rotation. */
  pole: readonly [number, number] | null;
  /** Le monde dont la durée du jour est assez bien connue pour dire de quel côté penche l'axe à la date de la scène. */
  dated?: { body: Body; day?: RemeasuredDay };
}

/**
 * Le jour d'Uranus : 17,247864 h à 0,00001 h près (Lamy et al. 2025, Hubble, aurores de 2011 à 2022), 28 s de plus que celui que Voyager 2 a donné
 * et que l'UAI garde. L'erreur reste sous 5° de 1986 à 2030.
 */
export const URANUS_DAY: RemeasuredDay = {
  iauRate: -501.1600928,
  rate: (-360 * 24) / 17.247864,
};

/** La forme mesurée autour de la Terre par vent moyen (Shue et al. 1997, 201 passages) : celle qu'on prête aux géantes. */
const EARTH_FLARE = 0.585;

export const MAGNETIC_SHIELDS: Readonly<Record<ShieldPlanet, MagneticShield>> =
  {
    // Winslow et al. 2013 : 1,45 en moyenne, de 1,35 à 1,55 selon la pression du vent.
    mercury: {
      unitKm: 2440,
      noses: [1.35, 1.55],
      flare: 0.5,
      ownShape: true,
      pole: null,
    },
    // Shue et al. 1997 : 10,149 pour la pression moyenne du vent. Pôle géomagnétique du modèle WMM2020 (NSSDCA).
    earth: {
      unitKm: 6371,
      noses: [10.149],
      flare: EARTH_FLARE,
      ownShape: true,
      pole: [80.65, -72.68],
    },
    // Joy et al. 2002 : les deux distances les plus probables. Pôle : 9,4° à 200,1° de longitude OUEST (NSSDCA).
    jupiter: {
      unitKm: 71492,
      noses: [63, 92],
      flare: EARTH_FLARE,
      ownShape: false,
      pole: [80.6, -200.1],
      dated: { body: Body.Jupiter },
    },
    // Achilleos et al. 2008 : les deux distances les plus probables.
    saturn: {
      unitKm: 60268,
      noses: [22, 27],
      flare: EARTH_FLARE,
      ownShape: false,
      pole: null,
    },
    // Ness et al. 1986 et 1989 : un seul passage de Voyager 2. L'inclinaison est mesurée (NSSDCA). Uranus : 31,4° et 53,6° dans le repère de
    // Voyager, dont le nord est l'opposé de celui de l'UAI et dont les longitudes valent celles de Lamy et al. plus 50,6° (leurs pôles :
    // 47,7° et 357,1°). L'autre bout de l'axe est donc à 31,4° nord et 183,0° est. Neptune : la longitude ne vaut que près du passage.
    uranus: {
      unitKm: 25600,
      noses: [18],
      flare: EARTH_FLARE,
      ownShape: false,
      pole: [31.4, 183],
      dated: { body: Body.Uranus, day: URANUS_DAY },
    },
    neptune: {
      unitKm: 24765,
      noses: [26.5],
      flare: EARTH_FLARE,
      ownShape: false,
      pole: [43.1, -288],
    },
  };
