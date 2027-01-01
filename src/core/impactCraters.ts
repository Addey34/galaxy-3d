/**
 * LES CRATÈRES D'IMPACT DE LA TERRE (lot 51) : lire le relevé livré (`public/assets/craters/earth.json`, Schmieder et Kring 2020), leur donner
 * une taille de repère et un âge qui se dit. Pur : ni DOM, ni réseau.
 */

/** Nom, latitude, longitude, diamètre bas et haut (km), nature de l'âge, âge bas, âge haut (millions d'années), douteux, roche, lieu arrondi. */
export type CraterRow = readonly [
  string,
  number,
  number,
  number,
  number,
  number,
  number | null,
  number | null,
  number,
  number | null,
  number,
];

export interface CraterFile {
  source: { publisher: string; title: string; url: string; licence: string };
  positions: readonly { publisher: string; title: string; url: string }[];
  /** Mois de publication de la liste. */
  published: string;
  retrieved: string;
  confirmed: number;
  settled: number;
  alone: number;
  craters: readonly CraterRow[];
}

export const AGE_KINDS = ['about', 'under', 'over', 'between'] as const;
export const ROCKS = ['crystalline', 'sedimentary', 'mixed', 'ice'] as const;

export interface CraterAge {
  kind: (typeof AGE_KINDS)[number];
  /** En années. `about` n'a que `low` : sa marge est au relevé, pas à l'écran. */
  low: number | null;
  high: number | null;
  doubtful: boolean;
}

export interface Crater {
  name: string;
  latitudeDeg: number;
  longitudeDeg: number;
  /** Diamètre publié ; les deux bornes sont égales quand il n'y en a qu'un. */
  lowKm: number;
  highKm: number;
  age: CraterAge;
  rock: (typeof ROCKS)[number] | null;
  /** Petit cratère au lieu arrondi à deux kilomètres : son bord tomberait à côté, on ne le dessine pas. */
  coarse: boolean;
}

export function decodeCrater(row: CraterRow): Crater {
  const [
    name,
    lat,
    lon,
    lowKm,
    highKm,
    kind,
    low,
    high,
    doubtful,
    rock,
    coarse,
  ] = row;
  const age = AGE_KINDS[kind] ?? 'about';
  return {
    name,
    latitudeDeg: lat,
    longitudeDeg: lon,
    lowKm,
    highKm,
    age: {
      kind: age,
      low: low === null ? null : low * 1e6,
      high: high === null || age === 'about' ? null : high * 1e6,
      doubtful: doubtful === 1,
    },
    rock: rock === null ? null : (ROCKS[rock] ?? null),
    coarse: coarse === 1,
  };
}

/** Taille relative d'un repère vu de loin, 0 à 1, à l'échelle logarithmique : de 7 mètres à 250 kilomètres. */
export function craterWeight(km: number): number {
  return Math.min(Math.max((Math.log10(km) + 2.2) / 4.6, 0), 1);
}

/** Les points du bord d'un cratère : un cercle de ce diamètre, posé sur la sphère. Latitudes et longitudes en degrés. */
export function craterRim(
  latitudeDeg: number,
  longitudeDeg: number,
  diameterKm: number,
  radiusKm: number,
  points = 48
): [number, number][] {
  const rad = Math.PI / 180;
  const reach = diameterKm / 2 / radiusKm;
  const lat = latitudeDeg * rad;
  return Array.from({ length: points }, (_, i) => {
    const bearing = (2 * Math.PI * i) / points;
    const rimLat = Math.asin(
      Math.sin(lat) * Math.cos(reach) +
        Math.cos(lat) * Math.sin(reach) * Math.cos(bearing)
    );
    const rimLon = Math.atan2(
      Math.sin(bearing) * Math.sin(reach) * Math.cos(lat),
      Math.cos(reach) - Math.sin(lat) * Math.sin(rimLat)
    );
    return [rimLat / rad, longitudeDeg + rimLon / rad];
  });
}
