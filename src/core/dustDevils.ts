/**
 * LES TOURBILLONS DE POUSSIÈRE DE MARS (lot 72), maths pures : ce que dit le relevé livré (`scripts/generate-dust-devils.mjs`), le chemin que le
 * vent leur fait faire, et la silhouette d'une colonne qui tourne. Ni DOM, ni réseau.
 */

/** Ceux qu'on a vus d'assez près pour connaître leur hauteur. */
export const CLOSE_DEVILS = [
  'giant',
  'serpent',
  'ridge',
  'pair',
  'sound',
] as const;
export type CloseDevil = (typeof CLOSE_DEVILS)[number];

/** Ceux dont on connaît le jour, l'heure et le vent. */
export const WIND_DEVILS = [
  'wind-2007-05-25',
  'wind-2010-08-14',
  'wind-2010-09-14',
  'wind-2010-10-12',
  'wind-2019-02-28',
  'wind-2019-11-11',
  'wind-2020-08-15',
  'wind-2020-09-29',
  'wind-2021-11-13',
] as const;

/** Les saisons du nord de Mars, dans l'ordre du relevé ; le sud a la saison opposée. */
export const MARS_SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type MarsSeason = (typeof MARS_SEASONS)[number];

/** Ce que le globe peut montrer. */
export const DEVIL_VIEWS = [
  ...CLOSE_DEVILS,
  ...WIND_DEVILS,
  'all',
  ...MARS_SEASONS,
] as const;
export type DevilView = (typeof DEVIL_VIEWS)[number];
export const isDevilView = (text: string): text is DevilView =>
  (DEVIL_VIEWS as readonly string[]).includes(text);
export const isCloseDevil = (text: string): text is CloseDevil =>
  (CLOSE_DEVILS as readonly string[]).includes(text);

export interface ToldDevil {
  id: CloseDevil | (typeof WIND_DEVILS)[number];
  lat: number;
  lon: number;
  /** L'instant, UTC. */
  at: string;
  /** L'heure au Soleil du lieu, de 0 à 24 ; `null` quand la source ne la dit pas (la scène se met à 13 h). */
  hour: number | null;
  /** L'altitude du sol, mètres au-dessus de l'ellipsoïde de la scène. */
  groundM?: number;
  tallM?: number;
  /** `over` : au moins cette hauteur. */
  sense?: 'about' | 'over';
  wideM?: number;
  /** La vitesse à laquelle le vent le pousse, m/s, et vers où (0 au nord, 90 à l'est). */
  ms?: number;
  toward?: number;
  /** À quelle distance du robot qui le regardait : sa place est alors celle du robot. */
  awayKm?: number;
  /** Le sol n'est connu là que par une image à 232 m : on n'y descend pas assez bas pour une colonne si courte, elle se dessine donc agrandie. */
  enlarged?: true;
  page: string;
}

/** Latitude, longitude est, rang de la saison du nord. */
export type DevilRow = readonly [lat: number, lon: number, season: number];

export interface DevilFile {
  retrieved: string;
  source: string;
  /** Comment ils naissent. */
  birth: string;
  /** Tous ceux de l'article ; `devils` n'en porte que les ronds lisibles sur sa carte. */
  seen: number;
  from: number;
  to: number;
  amazonisShare: number;
  fastestMs: number;
  meanWideM: number;
  airMars: number;
  airEarth: number;
  told: readonly ToldDevil[];
  /** D'où et quand montrer la carte : le milieu de cette saison, en plein jour. */
  views: Readonly<
    Record<'all' | MarsSeason, { lat: number; lon: number; at: string }>
  >;
  devils: readonly DevilRow[];
}

/** L'instant auquel montrer cette vue. */
export const devilMoment = (
  { told, views }: DevilFile,
  view: DevilView
): Date =>
  new Date(
    (
      told.find(({ id }) => id === view) ??
      views[view as keyof DevilFile['views']]
    ).at
  );

/** Le vent de la Terre qui pousserait autant : la poussée va comme la masse de l'air et le carré de la vitesse. */
export const sameOnEarth = (
  ms: number,
  { airMars, airEarth }: Pick<DevilFile, 'airMars' | 'airEarth'>
): number => ms * Math.sqrt(airMars / airEarth);

const RAD = Math.PI / 180;

/** Le lieu atteint en partant d'ici dans cette direction, sur un globe de ce rayon. */
export function alongGround(
  lat: number,
  lon: number,
  toward: number,
  km: number,
  radiusKm: number
): { lat: number; lon: number } {
  const d = km / radiusKm;
  const [s, c] = [Math.sin(lat * RAD), Math.cos(lat * RAD)];
  const end = s * Math.cos(d) + c * Math.sin(d) * Math.cos(toward * RAD);
  return {
    lat: Math.asin(end) / RAD,
    lon:
      lon +
      Math.atan2(
        Math.sin(toward * RAD) * Math.sin(d) * c,
        Math.cos(d) - s * end
      ) /
        RAD,
  };
}

/**
 * Une bouffée de poussière : sa hauteur et son écart à l'axe, en part de la hauteur de la colonne, son rayon, et la lumière qu'elle reçoit, de 0 à 1.
 */
export type DustPuff = readonly [
  up: number,
  aside: number,
  radius: number,
  light: number,
];

const PUFFS = 220;
/** Plus mince que cela, une colonne ne se verrait pas : sa largeur est alors dessinée plus grande que la vraie. */
export const THINNEST = 0.05;
const GOLDEN = Math.PI * (3 - Math.sqrt(5));

/**
 * LA SILHOUETTE D'UN TOURBILLON : étroit au sol, évasé, un peu courbe, des bouffées qui tournent autour de l'axe. `slender` : sa largeur en part
 * de sa hauteur. `turn` : de combien de tours il a tourné. Les bouffées de derrière viennent en premier ; rien ne dépasse jamais la hauteur.
 */
export function devilPuffs(slender: number, turn: number): DustPuff[] {
  const half = Math.max(THINNEST, slender) / 2;
  return Array.from({ length: PUFFS }, (_, i) => {
    const up = ((i + 0.5) / PUFFS) * 0.97;
    const wide = half * (0.3 + 1 * up ** 0.8);
    // Le bas tourne plus vite que le haut.
    const angle = i * GOLDEN + turn * Math.PI * 2 * (1.5 - up);
    const bend = 0.035 * up * Math.sin(up * 5 + 0.6);
    const radius = Math.min(wide * (0.42 + 0.2 * Math.sin(i * 7.3)), 1 - up);
    return {
      depth: Math.cos(angle),
      puff: [
        up,
        bend + wide * 0.75 * Math.sin(angle),
        radius,
        0.42 +
          0.2 * Math.cos(angle) -
          0.28 * Math.sin(angle) +
          0.22 * Math.sin(i * 2.9),
      ] as const,
    };
  })
    .sort((a, b) => a.depth - b.depth)
    .map(({ puff }) => puff);
}
