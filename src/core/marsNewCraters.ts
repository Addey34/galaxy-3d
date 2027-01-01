/**
 * LES CRATÈRES NEUFS DE MARS (lot 64) : ce que dit le relevé livré, sans rien afficher. Chacun est né entre deux photos prises depuis l'orbite.
 */
export interface NewMarsCrater {
  /** L'image HiRISE qui l'a confirmé, ou « december-2021 ». */
  readonly id: string;
  readonly lat: number;
  /** Degrés est, de -180 à 180. */
  readonly lon: number;
  /** Pour un essaim, la largeur du trou unique que la pierre aurait fait entière. */
  readonly metres: number;
  readonly depthMetres?: number;
  /** La dernière photo sans lui, et la première avec. Absentes : le catalogue cite là des photos d'un autre endroit. */
  readonly from?: string;
  readonly to?: string;
  readonly cluster?: true;
  readonly ice?: 'yes' | 'maybe';
  readonly near: string;
  /** L'altitude du sol, mètres au-dessus de l'ellipsoïde : donnée pour les seuls cratères qu'on voit de près. */
  readonly groundMetres?: number;
}

export interface NewMarsCraterFile {
  readonly retrieved: string;
  readonly source: {
    readonly title: string;
    readonly publisher: string;
    readonly url: string;
    readonly licence: string;
    readonly licenceUrl: string;
  };
  readonly pages: {
    readonly december: string;
    readonly weather: string;
    readonly rate: string;
  };
  readonly counts: {
    readonly catalogue: number;
    readonly clusters: number;
    readonly ice: number;
    readonly undated: number;
  };
  /** Trous de plus de 8 m creusés par an sur toute la planète. */
  readonly perYear: readonly [number, number];
  readonly craters: readonly NewMarsCrater[];
}

export const findNewCrater = (
  { craters }: NewMarsCraterFile,
  id: string | null | undefined
): NewMarsCrater | null => craters.find((one) => one.id === id) ?? null;

/** Ceux qu'une image livrée montre de près. */
export const isCloseUp = ({ groundMetres }: NewMarsCrater): boolean =>
  groundMetres !== undefined;

const daysBetween = ({ from, to }: NewMarsCrater): number =>
  from && to ? (Date.parse(to) - Date.parse(from)) / 86_400_000 : Infinity;

export interface NewCraterGroup {
  readonly key: 'close' | 'largest' | 'dated' | 'ice';
  readonly craters: readonly NewMarsCrater[];
}

/** Ce que propose la liste, sans jamais nommer deux fois le même : à voir de près, les plus larges, les mieux datés, ceux qui montrent de la glace. */
export function newCraterGroups(
  { craters }: NewMarsCraterFile,
  count: number
): NewCraterGroup[] {
  const left = new Set(craters);
  const take = (
    key: NewCraterGroup['key'],
    chosen: readonly NewMarsCrater[]
  ): NewCraterGroup => {
    for (const crater of chosen) left.delete(crater);
    return { key, craters: chosen };
  };
  const wide = (): NewMarsCrater[] =>
    [...left].sort((a, b) => b.metres - a.metres);
  return [
    take('close', wide().filter(isCloseUp)),
    take('largest', wide().slice(0, count)),
    take(
      'dated',
      [...left].sort((a, b) => daysBetween(a) - daysBetween(b)).slice(0, count)
    ),
    take(
      'ice',
      wide().filter(({ ice }) => ice === 'yes')
    ),
  ];
}

/** Le rayon du point, pixels : de un à cent cinquante mètres, la taille suit le logarithme. */
export const newCraterDotPx = ({ metres }: NewMarsCrater): number =>
  1.5 + 1.8 * Math.log10(Math.max(1, metres));
