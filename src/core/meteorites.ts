/**
 * LES MÉTÉORITES (lot 50) : lire le relevé livré (`public/assets/meteorites/catalogue.json`, le catalogue du Muséum de Londres), choisir
 * celles qu'on connaissait à la date de la scène, et leur donner une taille de repère. Pur : ni DOM, ni réseau.
 */

/** Nom, année, mois (0 : inconnu), jour (0 : inconnu), latitude, longitude, poids retrouvé (g), matière, monde d'origine. */
export type MeteoriteRow = readonly [
  string,
  number,
  number,
  number,
  number,
  number,
  number | null,
  number | null,
  number,
];

export interface MeteoriteFile {
  source: {
    publisher: string;
    title: string;
    author: string;
    url: string;
    licence: string;
  };
  retrieved: string;
  /** Mois où le catalogue s'arrête. */
  until: string;
  records: number;
  valid: number;
  antarctica: number;
  witnessed: number;
  withoutPlaceOrYear: number;
  /** Vues en train de tomber. */
  falls: readonly MeteoriteRow[];
  /** Trouvées plus tard : les plus lourdes, et celles de la Lune et de Mars. */
  finds: readonly MeteoriteRow[];
}

export const MATTERS = ['stone', 'iron', 'mixed'] as const;
export const ORIGINS = [null, 'moon', 'mars', 'vesta'] as const;

export interface Meteorite {
  name: string;
  /** Vue en train de tomber ; sinon, la date est celle où on l'a trouvée. */
  seen: boolean;
  /** Ce qu'on sait de la date : « 1803-04-26 », ou l'année seule. */
  day: string;
  /** L'intervalle que cette date couvre (ms UTC). */
  from: number;
  to: number;
  latitudeDeg: number;
  longitudeDeg: number;
  grams: number | null;
  matter: (typeof MATTERS)[number] | null;
  origin: (typeof ORIGINS)[number];
}

/**
 * Avant cette année, le catalogue mêle les calendriers : Ensisheim y est au 16 novembre 1492 (grégorien), Nogata au 19 mai 861 (julien).
 * L'année seule est gardée.
 */
export const DAYS_FROM_YEAR = 1583;

export function decodeMeteorite(row: MeteoriteRow, seen: boolean): Meteorite {
  const [name, year, month, day, lat, lon, grams, matter, origin] = row;
  const exact = month > 0 && day > 0 && year >= DAYS_FROM_YEAR;
  const from = exact ? Date.UTC(year, month - 1, day) : Date.UTC(year, 0, 1);
  const to = exact ? Date.UTC(year, month - 1, day + 1) : Date.UTC(year + 1, 0);
  return {
    name,
    seen,
    day: exact ? new Date(from).toISOString().slice(0, 10) : String(year),
    from,
    to: to - 1,
    latitudeDeg: lat,
    longitudeDeg: lon,
    grams,
    matter: matter === null ? null : (MATTERS[matter] ?? null),
    origin: ORIGINS[origin] ?? null,
  };
}

/** Celles dont la date a COMMENCÉ à l'instant de la scène : la carte se remplit avec le temps. */
export function meteoritesUntil(
  file: Pick<MeteoriteFile, 'falls' | 'finds'>,
  simulationTime: Date
): Meteorite[] {
  const now = simulationTime.getTime();
  return [
    ...file.falls.map((row) => decodeMeteorite(row, true)),
    ...file.finds.map((row) => decodeMeteorite(row, false)),
  ].filter(({ from }) => from <= now);
}

/** Combien on en a vu tomber dans un rectangle de la carte, années comprises. Le bord sud et le bord ouest en font partie. */
export function fallsInBox(
  falls: readonly MeteoriteRow[],
  box: { south: number; north: number; west: number; east: number },
  fromYear = -Infinity,
  untilYear = Infinity
): number {
  return falls.filter(
    ([, year, , , lat, lon]) =>
      year >= fromYear &&
      year <= untilYear &&
      lat >= box.south &&
      lat < box.north &&
      lon >= box.west &&
      lon < box.east
  ).length;
}

/** Taille relative d'un repère, 0 à 1, à l'échelle logarithmique : de 10 g ou moins à 60 tonnes. Un poids inconnu est le plus petit. */
export function meteoriteWeight(grams: number | null): number {
  return Math.min(Math.max((Math.log10(grams ?? 1) - 1) / 6.8, 0), 1);
}

/** Le poids dans une unité qui se lit : « 472 g », « 37 kg », « 60 t ». */
export function meteoriteMass(
  grams: number,
  format: (value: number) => string
): string {
  if (grams >= 1e6) return `${format(grams / 1e6)} t`;
  return grams >= 1e3 ? `${format(grams / 1e3)} kg` : `${format(grams)} g`;
}
