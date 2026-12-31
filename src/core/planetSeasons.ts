/** Les saisons de l'hémisphère nord d'une planète, dans l'ordre de l'année. */
export const PLANET_SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type PlanetSeason = (typeof PLANET_SEASONS)[number];
