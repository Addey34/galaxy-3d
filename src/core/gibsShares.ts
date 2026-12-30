/**
 * UNE CARTE DE PART (0 à 100 %) DE LA NASA, REPEINTE EN BLANC (lot 7, 2026-12-30).
 *
 * GIBS sert la neige en jaune-rouge et la banquise en arc-en-ciel : deux barèmes de laboratoire où
 * la glace la plus dense n'est ni blanche ni voisine de la neige. Chaque couleur y vaut un pourcentage
 * publié (`/colormaps/v1.3/…`), et l'image est un PNG sans perte : 100 % des pixels de quatre images
 * réelles retombent sur une couleur du barème (mesuré le 2026-12-30). On relit donc le POURCENTAGE, et
 * on le peint nous-mêmes : une teinte unie dont l'opacité est la part. La donnée reste celle de la NASA,
 * seul l'habit change, et la note de la couche le dit.
 *
 * Module PUR : des octets vers des octets.
 */
import shares from '@/config/gibsShares.json';

/**
 * Les couches décodées ainsi, seule liste du dépôt : `scripts/import-gibs-colormap.mjs` la LIT ici
 * (d'où sa forme littérale) et écrit le barème complet de chacune dans `config/gibsShares.json`.
 */
export const GIBS_SHARE_LAYERS = [
  'MODIS_Terra_L3_Snow_Cover_Monthly_Average_Pct',
  'GHRSST_L4_MUR_Sea_Ice_Concentration',
] as const;

export type GibsShareLayer = (typeof GIBS_SHARE_LAYERS)[number];

export interface GibsShareTable {
  layer: string;
  source: string;
  retrieved: string;
  /** [rouge, vert, bleu, pourcentage], dans l'ordre publié. */
  entries: number[][];
}

export function gibsShareTable(layer: GibsShareLayer): GibsShareTable {
  const table = (shares as Record<string, GibsShareTable>)[layer];
  if (!table) throw new Error(`barème de part absent : ${layer}`);
  return table;
}

/**
 * Écart de couleur toléré, en somme des trois canaux. Le PNG est exact, mais un navigateur qui brouille
 * la lecture des images contre le pistage décale un canal d'une unité : sans tolérance, la couche s'y
 * trouerait au hasard. Au-delà, la couleur n'est pas du barème et le pixel reste transparent.
 */
const COLOUR_TOLERANCE = 4;

/** Le décodeur d'un barème : couleur vers pourcentage, `null` pour une couleur étrangère. */
export function shareDecoder(
  table: GibsShareTable
): (r: number, g: number, b: number) => number | null {
  const known = new Map<number, number | null>();
  const key = (r: number, g: number, b: number): number =>
    (r << 16) | (g << 8) | b;
  for (const [r, g, b, share] of table.entries)
    known.set(key(r!, g!, b!), share!);
  return (r, g, b) => {
    const k = key(r, g, b);
    const hit = known.get(k);
    if (hit !== undefined) return hit;
    let best: number | null = null;
    let bestGap = COLOUR_TOLERANCE + 1;
    for (const [er, eg, eb, share] of table.entries) {
      const gap = Math.abs(er! - r) + Math.abs(eg! - g) + Math.abs(eb! - b);
      if (gap < bestGap) {
        bestGap = gap;
        best = share!;
      }
    }
    known.set(k, best);
    return best;
  };
}

/**
 * Repeint `pixels` (RGBA, sur place) : la teinte partout, l'opacité égale à la part. La teinte est posée
 * AUSSI sur les pixels transparents, sinon l'interpolation de la carte graphique borderait la neige de noir.
 */
export function paintShares(
  pixels: Uint8ClampedArray | Uint8Array,
  decode: (r: number, g: number, b: number) => number | null,
  tint: readonly [number, number, number]
): void {
  for (let i = 0; i < pixels.length; i += 4) {
    const share =
      pixels[i + 3] === 0
        ? null
        : decode(pixels[i]!, pixels[i + 1]!, pixels[i + 2]!);
    pixels[i] = tint[0];
    pixels[i + 1] = tint[1];
    pixels[i + 2] = tint[2];
    pixels[i + 3] = share === null ? 0 : Math.round(share * 2.55);
  }
}
