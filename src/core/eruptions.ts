/**
 * LES GRANDES ÉRUPTIONS DE LA TERRE (lot 69), maths pures : ce que dit le relevé livré (`scripts/generate-eruptions.mjs`), le midi du lieu, et la
 * silhouette d'un panache. Ni DOM, ni réseau.
 */
export const ERUPTION_IDS = [
  'santorini',
  'vesuvius-79',
  'tambora-1815',
  'krakatoa-1883',
  'pelee-1902',
  'katmai-1912',
  'st-helens-1980',
  'ruiz-1985',
  'pinatubo-1991',
  'eyjafjallajokull-2010',
  'tonga-2022',
] as const;
export type EruptionId = (typeof ERUPTION_IDS)[number];

/** Ce que le globe peut montrer : une éruption, ou tous les volcans de la base. */
export const ERUPTION_VIEWS = [...ERUPTION_IDS, 'all'] as const;
export type EruptionView = (typeof ERUPTION_VIEWS)[number];
export const isEruptionView = (text: string): text is EruptionView =>
  (ERUPTION_VIEWS as readonly string[]).includes(text);

export interface ToldEruption {
  id: EruptionId;
  year: number;
  /** Le jour de l'éruption ; `null` quand il n'est pas connu (l'Antiquité). */
  day: string | null;
  lat: number;
  lon: number;
  elevationM: number;
  /** L'indice d'explosivité, de 0 à 8. */
  vei: number | null;
  deaths: number | null;
  /** Jusqu'où la cendre est montée, km au-dessus de la mer ; `null` sans mesure publiée. */
  plumeKm: number | null;
  /** `over` : au moins cette hauteur. */
  sense?: 'about' | 'over';
  page: string;
}

/** Un volcan de la base : latitude, longitude, sa plus forte éruption, sa plus meurtrière, combien y sont. */
export type VolcanoRow = readonly [
  lat: number,
  lon: number,
  vei: number | null,
  deaths: number,
  count: number,
];

export interface EruptionIndex {
  retrieved: string;
  source: string;
  pages: Readonly<Record<string, string>>;
  eruptions: number;
  first: number;
  last: number;
  edgeKm: number;
  nearEdge: number;
  everestKm: number;
  told: readonly ToldEruption[];
  volcanoes: readonly VolcanoRow[];
}

/** Une éruption « très meurtrière », morts. */
export const DEADLY_ERUPTION = 1000;

/** Midi au Soleil à cette longitude, le jour donné. */
export function noonAt(day: Date, lon: number): Date {
  const noon = new Date(day);
  noon.setUTCHours(0, 0, 0, 0);
  return new Date(noon.getTime() + (12 - lon / 15) * 3_600_000);
}

/**
 * Le jour où regarder une éruption : le sien, à midi pour qu'on y voie ; sans jour connu, celui de la scène.
 */
export const eruptionNoon = (told: ToldEruption, scene: Date): Date =>
  noonAt(
    told.day === null ? scene : new Date(`${told.day}T00:00:00Z`),
    told.lon
  );

/**
 * Une bouffée de cendre : sa hauteur et son écart à l'axe, en part de la hauteur du panache, son rayon, et la lumière qu'elle reçoit, de 0 (à
 * l'ombre) à 1.
 */
export type Puff = readonly [
  up: number,
  aside: number,
  radius: number,
  light: number,
];

const TRUNK_PUFFS = 110;
const CAP_PUFFS = 150;
/** Un nombre de 0 à 1, toujours le même pour le même rang : le nuage ne tremble pas d'une image à l'autre. */
const chance = (i: number): number => {
  const x = Math.sin(i * 127.1 + 11.7) * 43758.5453;
  return x - Math.floor(x);
};

/**
 * LA SILHOUETTE D'UN PANACHE : un tronc qui s'élargit, puis un parasol. Seule la HAUTEUR est mesurée, la largeur est dessinée. `grown` : la part
 * déjà montée, de 0 à 1. Rien ne dépasse jamais cette hauteur.
 */
export function plumePuffs(grown: number): Puff[] {
  const puffs: Puff[] = [];
  const top = Math.max(0, Math.min(1, grown));
  for (let i = 0; i < TRUNK_PUFFS; i++) {
    const up = (i / TRUNK_PUFFS) * 0.86;
    // Évasé au sol, serré au-dessus, puis de plus en plus large.
    const half = 0.028 + 0.055 * up ** 1.5 + 0.02 * Math.max(0, 1 - up * 9);
    const aside = (chance(i) * 2 - 1) * half;
    const radius = half * (0.75 + 0.5 * chance(i + 300));
    if (up + radius > top) continue;
    puffs.push([
      up,
      aside,
      radius,
      0.45 - (aside / half) * 0.35 + 0.2 * (chance(i + 600) - 0.5),
    ]);
  }
  // Le parasol ne s'ouvre qu'une fois en haut.
  const open = Math.max(0, (top - 0.7) / 0.3);
  if (open > 0)
    for (let i = 0; i < CAP_PUFFS; i++) {
      // Du dessous vers le dessus : le dessus, au soleil, se peint en dernier.
      const level = i / (CAP_PUFFS - 1);
      const aside = chance(i + 900) * 2 - 1;
      const round = Math.sqrt(1 - aside * aside * 0.92);
      const radius =
        0.045 * (0.65 + 0.6 * chance(i + 1200)) * (0.55 + round / 2);
      const ceiling = top * (1 - 0.06 * aside * aside);
      const thick = 0.15 * round * open;
      puffs.push([
        ceiling - radius - thick * (1 - level),
        aside * 0.37 * open * (0.72 + 0.28 * level),
        radius,
        0.15 + 0.75 * level - aside * 0.12 + 0.15 * (chance(i + 1500) - 0.5),
      ]);
    }
  return puffs;
}
