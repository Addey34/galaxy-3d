/**
 * LES FRONTIÈRES DU SYSTÈME SOLAIRE (lot 36) : ce qui est mesuré, et ce qui n'est que supposé.
 *
 * Les quatre passages des Voyager sont les SEULES mesures sur place du bord de la bulle du vent solaire. Leur position est celle
 * de la sonde dans le fichier de JPL Horizons à la date du passage (écliptique J2000, UA) ; `core/lagrange.test.ts` la relit dans le
 * fichier et compare la distance à celle que la NASA publie.
 */
import type { FrontierView } from '@/core/frontierView';

export interface FrontierCrossing {
  craft: 'voyager1' | 'voyager2';
  boundary: 'shock' | 'heliopause';
  date: string;
  /** Position héliocentrique, écliptique J2000 (UA). */
  at: readonly [number, number, number];
  /** Distance publiée (UA), arrondie comme la source l'écrit. */
  publishedAu: number;
}

export const FRONTIER_CROSSINGS: readonly FrontierCrossing[] = [
  {
    craft: 'voyager1',
    boundary: 'shock',
    date: '2004-12-16',
    at: [-22.603, -73.912, 53.539],
    publishedAu: 94,
  },
  {
    craft: 'voyager2',
    boundary: 'shock',
    date: '2007-08-30',
    at: [22.782, -67.51, -43.845],
    publishedAu: 84,
  },
  {
    craft: 'voyager1',
    boundary: 'heliopause',
    date: '2012-08-25',
    at: [-26.002, -96.223, 69.658],
    publishedAu: 122,
  },
  {
    craft: 'voyager2',
    boundary: 'heliopause',
    date: '2018-11-05',
    at: [32.844, -89.86, -70.792],
    publishedAu: 119,
  },
];

const meanDistance = (boundary: FrontierCrossing['boundary']): number => {
  const met = FRONTIER_CROSSINGS.filter((c) => c.boundary === boundary);
  return met.reduce((sum, c) => sum + Math.hypot(...c.at), 0) / met.length;
};

/** Rayon des bulles dessinées (UA) : la moyenne des deux passages, faute de connaître leur forme. */
export const SHOCK_AU = meanDistance('shock');
export const HELIOPAUSE_AU = meanDistance('heliopause');

/** Nuage d'Oort (UA), bornes les plus larges de la NASA : bord intérieur 2 000 à 5 000, bord extérieur 10 000 à 100 000. */
export const OORT_INNER_AU = 2_000;
export const OORT_OUTER_AU = 100_000;

const LAGRANGE = {
  publisher: 'ESA',
  title: 'What are Lagrange points?',
  url: 'https://www.esa.int/Enabling_Support/Operations/What_are_Lagrange_points',
};

/** La page lue pour chaque vue, le 31 décembre 2026. */
export const FRONTIER_SOURCES: Record<
  FrontierView,
  { publisher: string; title: string; url: string }
> = {
  earthPoints: LAGRANGE,
  jupiterPoints: {
    publisher: 'NASA',
    title: 'What are Lagrange Points?',
    url: 'https://science.nasa.gov/solar-system/resources/faq/what-are-lagrange-points/',
  },
  heliosphere: {
    publisher: 'NASA',
    title: 'Voyager Interstellar Mission',
    url: 'https://science.nasa.gov/mission/voyager/interstellar-mission/',
  },
  oort: {
    publisher: 'NASA',
    title: 'Oort Cloud: Facts',
    url: 'https://science.nasa.gov/solar-system/oort-cloud/facts/',
  },
};
