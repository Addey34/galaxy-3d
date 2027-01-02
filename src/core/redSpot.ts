/**
 * LA GRANDE TACHE ROUGE QUI RÉTRÉCIT (lot 83) : les largeurs relevées depuis la fin du XIXe siècle, et la place d'une largeur sur Jupiter. Pur ;
 * les nombres sont dans `config/redSpot.json` (`scripts/generate-red-spot.mjs`).
 */
import INDEX from '@/config/redSpot.json';

export const RED_SPOT_IDS = [
  'late1800s',
  '1979',
  '1995',
  '2009',
  '2015',
  '2020',
  '2025',
] as const;
export type RedSpotId = (typeof RED_SPOT_IDS)[number];

/** Une largeur ; `edition` : mesurée par Galaxy sur cette carte de Hubble, celles sans carte viennent de la NASA. */
export interface RedSpotSize {
  id: RedSpotId;
  year: number | null;
  km: number;
  miles: number;
  edition?: string;
  observed?: string;
  lat?: number;
  lon?: number;
}

export const RED_SPOT = INDEX as unknown as {
  earthKm: number;
  retrieved: string;
  pages: Record<'sizes' | 'story' | 'maps', string>;
  sizes: readonly RedSpotSize[];
};

const EQUATOR_KM = 71492;
const POLE_KM = 66854;
const RAD = Math.PI / 180;

/** Kilomètres par degré de longitude à cette latitude de Jupiter, qui est aplatie. */
export function jupiterKmPerDegree(lat: number): number {
  const flat = 1 - (POLE_KM / EQUATOR_KM) ** 2;
  return (
    (RAD * EQUATOR_KM * Math.cos(lat * RAD)) /
    Math.sqrt(1 - flat * Math.sin(lat * RAD) ** 2)
  );
}

export const redSpotSize = (id: string): RedSpotSize | undefined =>
  RED_SPOT.sizes.find((size) => size.id === id);

/** Où est la Tache sur la carte affichée ; la plus récente si cette carte n'est pas connue. */
export function redSpotPlace(edition: string | undefined): {
  lat: number;
  lon: number;
} {
  const mapped = RED_SPOT.sizes.filter((size) => size.edition);
  const { lat, lon } =
    mapped.find((size) => size.edition === edition) ?? mapped.at(-1)!;
  return { lat: lat!, lon: lon! };
}

/** Combien de Terres côte à côte dans cette largeur, à un dixième près. */
export const earthsAcross = (km: number): number =>
  Math.round((km / RED_SPOT.earthKm) * 10) / 10;
