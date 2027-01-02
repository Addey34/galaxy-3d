/** LA CEINTURE D'ASTÉROÏDES ET SES TROUS (lot 89). Données : `scripts/generate-belt-gaps.mjs`. */

export interface BeltGap {
  /** Tours de l'astéroïde, pour tours de Jupiter. */
  readonly laps: number;
  readonly of: number;
  readonly au: number;
  /** Ce qu'il reste d'astéroïdes dans le vide, en part de ce qu'on trouve sur ses bords. */
  readonly leftPercent: number;
}
export interface BeltFile {
  readonly retrieved: string;
  readonly source: string;
  readonly pages: Readonly<Record<string, string>>;
  /** La magnitude du plus faible ; les orbites sont comptées entre ces deux distances, à cette date. */
  readonly faintest: number;
  readonly rangeAu: readonly [number, number];
  readonly epochJd: number;
  /** Ces ellipses simples valent ce nombre d'années avant et après, à cet angle près vu du Soleil. */
  readonly years: number;
  readonly driftDeg: number;
  readonly objects: number;
  /** Combien la base en connaît, toutes tailles comprises. */
  readonly known: number;
  /** La ceinture, les Hilda, l'essaim en avant de Jupiter, celui en arrière. */
  readonly groups: readonly number[];
  /** Le diamètre du plus petit montré, s'il est clair, s'il est sombre. */
  readonly sizeKm: readonly [number, number];
  /** D'un astéroïde de plus d'un mile à son voisin. */
  readonly emptyKm: number;
  readonly gaps: readonly BeltGap[];
}

export const BELT_VIEWS = [
  'cloud',
  'gaps',
  'side',
  'hildas',
  'trojans',
] as const;
export type BeltView = (typeof BELT_VIEWS)[number];

/** Les trois sortes, chacune sa couleur. */
export const BELT_KINDS = ['belt', 'hilda', 'trojan'] as const;
export type BeltKind = (typeof BELT_KINDS)[number];

export interface BeltScene {
  readonly id: BeltView;
  /** Rangés par distance moyenne au Soleil, au lieu de leur vraie place. */
  readonly sorted: boolean;
  /** La sorte mise en avant. */
  readonly only: BeltKind | null;
  /** D'où on regarde, au-dessus du plan des planètes, et jusqu'à quelle distance du Soleil. */
  readonly lat: number;
  readonly reachAu: number;
}
export const BELT_SCENES: readonly BeltScene[] = [
  { id: 'cloud', sorted: false, only: null, lat: 85, reachAu: 3.7 },
  { id: 'gaps', sorted: true, only: null, lat: 85, reachAu: 3.7 },
  { id: 'side', sorted: false, only: null, lat: 4, reachAu: 3.7 },
  { id: 'hildas', sorted: false, only: 'hilda', lat: 85, reachAu: 5.6 },
  { id: 'trojans', sorted: false, only: 'trojan', lat: 85, reachAu: 5.9 },
];
export const beltScene = (id: string): BeltScene | undefined =>
  BELT_SCENES.find((scene) => scene.id === id);

const TURN = Math.PI * 2;
/** Le mouvement moyen autour du Soleil, en radians par jour, à cette distance moyenne (UA). */
export const beltMotion = (au: number): number =>
  0.01720209895 / (au * Math.sqrt(au));

/**
 * Le fichier : six colonnes de 16 bits, puis le groupe. En sort ce que le nuanceur lit : la forme de l'orbite (demi-grand axe, excentricité,
 * anomalie moyenne, mouvement), ses angles (inclinaison, nœud, argument) et la sorte.
 */
export function readBelt(
  bytes: ArrayBuffer,
  { rangeAu: [near, far] }: Pick<BeltFile, 'rangeAu'>
): { shape: Float32Array; tilt: Float32Array } {
  const count = bytes.byteLength / 13;
  if (!Number.isInteger(count)) throw new Error('ceinture : fichier tronqué');
  const column = new Uint16Array(bytes, 0, count * 6);
  const group = new Uint8Array(bytes, count * 12);
  const shape = new Float32Array(count * 4);
  const tilt = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const at = (c: number): number => column[c * count + i]!;
    const au = near + (at(0) / 65_535) * (far - near);
    shape[i * 4] = au;
    shape[i * 4 + 1] = at(1) / 65_535;
    shape[i * 4 + 2] = (at(5) / 65_536) * TURN;
    shape[i * 4 + 3] = beltMotion(au);
    tilt[i * 4] = (at(2) / 65_535) * Math.PI;
    tilt[i * 4 + 1] = (at(3) / 65_536) * TURN;
    tilt[i * 4 + 2] = (at(4) / 65_536) * TURN;
    // Les deux essaims de Troyens ont la même couleur.
    tilt[i * 4 + 3] = Math.min(2, group[i]!);
  }
  return { shape, tilt };
}

const JD_UNIX = 2_440_587.5;
const DAY_MS = 86_400_000;
/** Les jours écoulés depuis la date des orbites. */
export const beltDays = ({ epochJd }: BeltFile, date: Date): number =>
  date.getTime() / DAY_MS + JD_UNIX - epochJd;
/** Hors de ces années, les places ne valent plus rien : on n'en montre pas. */
export const beltHolds = (file: BeltFile, date: Date): boolean =>
  Math.abs(beltDays(file, date)) <= file.years * 365.25;
/** La première et la dernière année montrées en entier. */
export const beltYears = ({
  epochJd,
  years,
}: BeltFile): readonly [number, number] => {
  const middle = new Date((epochJd - JD_UNIX) * DAY_MS).getUTCFullYear();
  return [middle - years + 1, middle + years - 1];
};
