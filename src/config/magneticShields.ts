/**
 * LES BOUCLIERS MAGNÉTIQUES (lot 40) : la distance publiée du bord côté Soleil, en rayons de la planète tels que chaque publication
 * les définit, et l'axe magnétique. Deux distances quand la publication en donne deux, parce que le vent solaire comprime ou relâche
 * le bouclier. Lu le 31 décembre 2026.
 */
import type { ShieldPlanet } from '@/core/frontierView';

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
}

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
    },
    // Achilleos et al. 2008 : les deux distances les plus probables.
    saturn: {
      unitKm: 60268,
      noses: [22, 27],
      flare: EARTH_FLARE,
      ownShape: false,
      pole: null,
    },
    // Ness et al. 1986 et 1989 : un seul passage de Voyager 2. L'inclinaison est mesurée (NSSDCA). La longitude ne vaut que près du
    // passage : la scène tourne avec la durée du jour d'alors, que Hubble a corrigée de 28 s pour Uranus en 2025.
    uranus: {
      unitKm: 25600,
      noses: [18],
      flare: EARTH_FLARE,
      ownShape: false,
      pole: [31.4, -53.6],
    },
    neptune: {
      unitKm: 24765,
      noses: [26.5],
      flare: EARTH_FLARE,
      ownShape: false,
      pole: [43.1, -288],
    },
  };
