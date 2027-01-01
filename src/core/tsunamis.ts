/**
 * LES TSUNAMIS (lot 67), maths pures : lire les relevés livrés (`scripts/generate-tsunamis.mjs`), suivre le front de la vague sur la carte des heures
 * calculées, et choisir les heures à citer. Ni DOM, ni réseau.
 */
export const TSUNAMI_IDS = [
  'lisbon-1755',
  'krakatoa-1883',
  'sanriku-1896',
  'aleutians-1946',
  'lituya-1958',
  'chile-1960',
  'alaska-1964',
  'sumatra-2004',
  'japan-2011',
  'tonga-2022',
  'kamchatka-2025',
] as const;
export type TsunamiId = (typeof TSUNAMI_IDS)[number];

export const GREAT_QUAKE_IDS = [
  'antioch-115',
  'shaanxi-1556',
  'san-francisco-1906',
  'tokyo-1923',
  'tangshan-1976',
  'sichuan-2008',
  'haiti-2010',
  'turkey-2023',
] as const;
export type GreatQuakeId = (typeof GREAT_QUAKE_IDS)[number];

/** Ce que le globe peut montrer : un tsunami, un séisme, ou tous. */
export const TSUNAMI_VIEWS = [
  ...TSUNAMI_IDS,
  ...GREAT_QUAKE_IDS,
  'tsunamis',
  'quakes',
] as const;
export type TsunamiView = (typeof TSUNAMI_VIEWS)[number];
export const isTsunamiView = (text: string): text is TsunamiView =>
  (TSUNAMI_VIEWS as readonly string[]).includes(text);

export interface ToldTsunami {
  id: TsunamiId;
  /** L'heure du départ. */
  at: string;
  lat: number;
  lon: number;
  magnitude: number | null;
  /** La plus grande hauteur d'eau relevée, m. */
  highest: number;
  deaths: number | null;
  rows: number;
  places: number;
  /** Les endroits dont l'heure d'arrivée a été relevée. */
  timed: number;
  /** La route de la vague est calculée ; non dans une baie fermée. */
  front: boolean;
  /** La moitié des heures calculées tombe à moins de tant de minutes de l'heure du marégraphe. */
  fit: { gauges: number; medianMinutes: number } | null;
}

export interface ToldQuake {
  id: GreatQuakeId;
  year: number;
  day: string | null;
  lat: number;
  lon: number;
  magnitude: number | null;
  deaths: number | null;
}

/** Année, lieu, plus grande hauteur d'eau, cause (0 séisme, 1 volcan, 2 glissement de terrain, 3 autre ou inconnue). */
export type TsunamiRow = readonly [
  number,
  number,
  number,
  number | null,
  0 | 1 | 2 | 3,
];
/** Année, lieu, magnitude, morts. */
export type GreatQuakeRow = readonly [
  number,
  number,
  number,
  number | null,
  number | null,
];

export interface TsunamiIndex {
  source: {
    publisher: string;
    tsunamis: string;
    quakes: string;
    depths: string;
  };
  retrieved: string;
  pages: Record<
    'speed' | 'sumatra' | 'alaska' | 'tonga' | 'sanFrancisco',
    string
  >;
  told: readonly ToldTsunami[];
  toldQuakes: readonly ToldQuake[];
  tsunamis: readonly TsunamiRow[];
  quakes: readonly GreatQuakeRow[];
  /** Le trait des côtes : des lignes brisées, latitude et longitude tour à tour. */
  coasts: readonly (readonly number[])[];
}

/** Nom, lieu, hauteur de l'eau (m), minute d'arrivée relevée, minute calculée ; puis le point de l'heure, nom et hauteur, s'il diffère. */
export type CoastRow = readonly [
  string,
  number,
  number,
  number | null,
  number | null,
  number | null,
  string?,
  (number | null)?,
];

/** Une valeur par degré, du pôle sud au pôle nord, de −180° à 179° ; la terre vaut `LAND`. */
export const FRONT_ROWS = 181;
export const FRONT_COLS = 360;
export const LAND = 65535;

/** La minute où la vague atteint cet endroit : celle qu'on a relevée, sinon la calculée. */
export const arrivalOf = ([, , , , seen, reckoned]: CoastRow): number | null =>
  seen ?? reckoned;

/** Un bout de front : deux points, latitude et longitude. */
export type FrontLeg = readonly [number, number, number, number];

/**
 * Le front à cette minute, en petits segments : dans chaque carré d'un degré où les quatre coins sont de l'eau, la ligne qui sépare « déjà passé »
 * de « pas encore ». Un carré qui touche une terre reste vide : la côte n'est pas un front.
 */
export function frontLegs(minutes: Uint16Array, now: number): FrontLeg[] {
  const legs: FrontLeg[] = [];
  for (let row = 0; row < FRONT_ROWS - 1; row++) {
    const south = row * FRONT_COLS;
    for (let col = 0; col < FRONT_COLS; col++) {
      const next = (col + 1) % FRONT_COLS;
      const corners = [
        minutes[south + col]!,
        minutes[south + next]!,
        minutes[south + FRONT_COLS + next]!,
        minutes[south + FRONT_COLS + col]!,
      ] as const;
      if (corners.includes(LAND)) continue;
      const passed = corners.map((t) => t <= now);
      if (passed.every(Boolean) || !passed.some(Boolean)) continue;
      const crossings: [number, number][] = [];
      for (let side = 0; side < 4; side++) {
        const [a, b] = [corners[side]!, corners[(side + 1) % 4]!];
        if (a <= now === b <= now) continue;
        const part = (now - a) / (b - a);
        const [y, x] =
          side === 0
            ? [0, part]
            : side === 1
              ? [part, 1]
              : side === 2
                ? [1, 1 - part]
                : [1 - part, 0];
        crossings.push([row - 90 + y, col - 180 + x]);
      }
      for (let i = 0; i + 1 < crossings.length; i += 2)
        legs.push([...crossings[i]!, ...crossings[i + 1]!]);
    }
  }
  return legs;
}

/** Combien d'endroits touchés à cette minute, et combien en tout, parmi ceux dont on a une heure. */
export function reached(
  rows: readonly CoastRow[],
  now: number
): { done: number; all: number } {
  const times = rows.map(arrivalOf).filter((t) => t !== null);
  return { done: times.filter((t) => t <= now).length, all: times.length };
}

export interface CoastHour {
  name: string;
  minutes: number;
  height: number;
}

/**
 * Les heures à citer, `count` au plus : le voyage est coupé en tranches, courtes au début et longues à la fin, et dans chacune on garde l'endroit où
 * l'eau est montée le plus haut. On lit ainsi la route de la vague, du plus proche au plus lointain.
 */
export function hoursToTell(
  rows: readonly CoastRow[],
  count: number
): CoastHour[] {
  const end = lastHour(rows) * 60;
  const best: (CoastHour | undefined)[] = new Array(count).fill(undefined);
  for (const [name, , , height, seen, , clock, own] of rows) {
    const water = clock === undefined ? height : (own ?? null);
    if (seen === null || water === null || seen > end) continue;
    const slice = Math.min(
      count - 1,
      Math.floor(count * (seen / end) ** (1 / 1.6))
    );
    if (water > (best[slice]?.height ?? 0))
      best[slice] = { name: clock ?? name, minutes: seen, height: water };
  }
  return best
    .filter((one) => one !== undefined)
    .sort((a, b) => a.minutes - b.minutes);
}

/** La dernière heure pleine à montrer : quand presque toute la mer est atteinte, trente heures au plus. */
export function lastHour(rows: readonly CoastRow[]): number {
  const times = rows
    .map(arrivalOf)
    .filter((t) => t !== null)
    .sort((a, b) => a - b);
  const late = times[Math.floor(times.length * 0.98)] ?? 60;
  return Math.max(2, Math.min(30, Math.ceil(late / 60)));
}

/** Le rang d'une hauteur d'eau, de 0 (moins de 50 cm) à 4 (plus de 10 m). */
export const HEIGHT_STEPS = [0.5, 2, 5, 10] as const;
export const heightRank = (metres: number): number =>
  HEIGHT_STEPS.filter((step) => metres >= step).length;
