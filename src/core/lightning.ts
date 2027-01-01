/**
 * LA FOUDRE DE LA TERRE ET DE JUPITER (lot 68) : lecture des fichiers de `scripts/generate-lightning.mjs`, et ce qu'on en dit. Module pur.
 *
 * Une carte de la Terre est un octet par case d'un demi-degré, du sud au nord depuis −180°, en échelle logarithmique : 0 quand presque rien
 * n'y tombe. Celle de l'année et celles des mois ont chacune leur échelle.
 */
export const LIGHTNING_WORLDS = ['earth', 'jupiter'] as const;
export type LightningWorld = (typeof LIGHTNING_WORLDS)[number];
export const isLightningWorld = (world: string): world is LightningWorld =>
  (LIGHTNING_WORLDS as readonly string[]).includes(world);

/** Les endroits de la Terre à choisir ; une visite les nomme aussi. */
export const LIGHTNING_PLACE_IDS = [
  'maracaibo',
  'congo',
  'colombia',
  'java',
  'guatemala',
  'malaysia',
  'kimberley',
  'florida',
  'bangladesh',
  'alps',
  'singapore',
  'kinshasa',
  'mexico-city',
  'sao-paulo',
  'lagos',
  'new-york',
  'delhi',
  'tokyo',
  'sydney',
  'paris',
  'madrid',
  'lisbon',
  'london',
  'cairo',
] as const;
export type LightningPlaceId = (typeof LIGHTNING_PLACE_IDS)[number];

export interface LightningSource {
  readonly title: string;
  readonly authors: string;
  readonly url: string;
  readonly licence: string;
  readonly licenceUrl: string;
}
export interface LightningPlace {
  readonly id: LightningPlaceId;
  /** En anglais, français, espagnol, portugais du Brésil. */
  readonly names: readonly [string, string, string, string];
  readonly city: boolean;
  readonly lat: number;
  readonly lon: number;
  /** Éclairs par km² en un an, puis dans chaque mois. */
  readonly year: number;
  readonly months: readonly number[];
}
export type LightningScale = readonly [number, number];
export interface EarthLightning {
  readonly source: LightningSource;
  readonly retrieved: string;
  readonly pages: Readonly<
    Record<
      'satellites' | 'maracaibo' | 'land' | 'storm' | 'safety' | 'jupiter',
      string
    >
  >;
  readonly first: number;
  readonly last: number;
  /** Éclairs par seconde sur toute la Terre : ceux du relevé, et ceux que voient les satellites. */
  readonly perSecond: number;
  readonly satellites: number;
  /** Part des éclairs qui restent dans les nuages. */
  readonly inCloud: number;
  /** Part de la foudre qui tombe sur la terre ferme, et combien de fois plus que sur la mer à surface égale. */
  readonly landShare: number;
  readonly landTimes: number;
  /** Part de l'hémisphère nord, mois par mois. */
  readonly north: readonly number[];
  readonly rows: number;
  readonly columns: number;
  readonly scale: {
    readonly year: LightningScale;
    readonly month: LightningScale;
  };
  readonly places: readonly LightningPlace[];
}
export interface JupiterLightning {
  readonly source: LightningSource;
  readonly retrieved: string;
  readonly page: string;
  readonly heard: { readonly whistlers: number; readonly sferics: number };
  readonly from: string;
  readonly to: string;
  readonly flybys: number;
  /** Latitude et longitude est des endroits d'où venait le bruit. */
  readonly sferics: readonly (readonly [number, number])[];
  readonly whistlers: readonly (readonly [number, number])[];
}

/** La carte à lire : 0 pour l'année, 1 à 12 pour un mois. */
export const lightningMapPath = (month: number): string =>
  `/assets/lightning/earth-${String(month).padStart(2, '0')}.bin`;

export const scaleOf = (file: EarthLightning, month: number): LightningScale =>
  month === 0 ? file.scale.year : file.scale.month;

/** Éclairs par km² que dit cet octet. */
export const densityOf = (byte: number, [low, high]: LightningScale): number =>
  byte === 0 ? 0 : low * (high / low) ** (byte / 255);

/** L'octet de cette densité, sans l'arrondir : la place d'une couleur sur l'échelle. */
export const byteOf = (density: number, [low, high]: LightningScale): number =>
  Math.max(0, (255 * Math.log(density / low)) / Math.log(high / low));

/** On dit les comptes sur un carré de dix kilomètres de côté : des nombres ronds, même à Paris. */
export const TOLD_KM2 = 100;

/** Où commence chaque couleur, en éclairs par km². La carte d'un mois a les mêmes, cinq fois plus bas. */
export const YEAR_STEPS = [0.5, 3, 10, 30, 60] as const;
export const stepsOf = (month: number): readonly number[] =>
  month === 0 ? YEAR_STEPS : YEAR_STEPS.map((step) => step / 5);

/** Le mois le plus chargé, de 1 à 12. */
export const busiestMonth = ({ months }: LightningPlace): number =>
  months.indexOf(Math.max(...months)) + 1;

/**
 * Pour tirer des éclairs au hasard d'après une carte : la somme des cases jusqu'à chacune, chaque case comptant pour sa surface.
 */
export function lightningSum(
  map: Uint8Array,
  scale: LightningScale,
  rows: number,
  columns: number
): Float64Array {
  const total = new Float64Array(map.length);
  let so = 0;
  for (let row = 0; row < rows; row++) {
    const share = Math.cos((((row + 0.5) / rows) * 180 - 90) * (Math.PI / 180));
    for (let i = row * columns; i < (row + 1) * columns; i++)
      total[i] = so += densityOf(map[i]!, scale) * share;
  }
  return total;
}

/** L'endroit d'un éclair : `pick` choisit la case, `down` et `across` la place dans la case, tous trois entre 0 et 1. */
export function strikeAt(
  total: Float64Array,
  columns: number,
  pick: number,
  down: number,
  across: number
): { lat: number; lon: number } {
  const wanted = pick * total[total.length - 1]!;
  let low = 0;
  let high = total.length - 1;
  while (low < high) {
    const middle = (low + high) >> 1;
    if (total[middle]! > wanted) high = middle;
    else low = middle + 1;
  }
  const cell = 360 / columns;
  return {
    lat: (Math.floor(low / columns) + down) * cell - 90,
    lon: ((low % columns) + across) * cell - 180,
  };
}
