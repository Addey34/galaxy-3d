/**
 * L'EAU D'UNE PHOTO AÉRIENNE ACCORDÉE À L'IMAGE DE BASE (lot 7, 2026-12-30). Module pur.
 *
 * Une photo nationale (IGN, USGS) et Sentinel-2 n'ont ni la même heure ni le même rendu : l'eau de la baie de San
 * Francisco est verte sur l'une et bleu nuit sur l'autre, et la photo finissait par un carré franc au large. L'eau de
 * la photo garde ses vagues et ses bateaux et reçoit la couleur MOYENNE de la base, par cases de 4 pixels de la base
 * (38 m au niveau 13 de Sentinel-2), interpolée d'une case à l'autre. La terre reste telle que la photo l'a prise :
 * l'accorder aussi, essayé le même jour, la rendait terne sans effacer de frontière visible.
 *
 * CE QU'EST L'EAU, mesuré le 2026-12-30 sur treize lieux : lisse sur la photo (écart type de 2 à 7, contre 14 à 64
 * pour la ville, la forêt et les collines) et sans défaut de bleu sur Sentinel-2 (bleu moins la moyenne du rouge et du
 * vert : de −3 à +29 pour l'eau, de −7 à −12 pour les champs et les forêts).
 */

/** Côté d'une case, en pixels de l'image de base. */
export const TONE_CELL_BASE_PX = 4;

/** Moyennes RVB par case d'une image RGBA carrée, `cells` cases de côté. */
export function cellMeans(
  rgba: ArrayLike<number>,
  size: number,
  cells: number
): Float32Array {
  const sums = new Float32Array(cells * cells * 3);
  const step = size / cells;
  for (let y = 0; y < size; y += 1) {
    const row = Math.floor(y / step) * cells;
    for (let x = 0; x < size; x += 1) {
      const to = (row + Math.floor(x / step)) * 3;
      const from = (y * size + x) * 4;
      sums[to]! += rgba[from]!;
      sums[to + 1]! += rgba[from + 1]!;
      sums[to + 2]! += rgba[from + 2]!;
    }
  }
  const per = step * step;
  for (let i = 0; i < sums.length; i += 1) sums[i]! /= per;
  return sums;
}

/** Un carré de cases extrait d'une grille plus grande. */
export function cropCells(
  grid: Float32Array,
  gridCells: number,
  left: number,
  top: number,
  cells: number
): Float32Array {
  const out = new Float32Array(cells * cells * 3);
  for (let y = 0; y < cells; y += 1) {
    const from = ((top + y) * gridCells + left) * 3;
    out.set(grid.subarray(from, from + cells * 3), y * cells * 3);
  }
  return out;
}

/** 1 sous `full`, 0 au-dessus de `none`, linéaire entre les deux. */
const fades = (value: number, full: number, none: number): number =>
  Math.min(1, Math.max(0, (none - value) / (none - full)));

/** Part d'eau de chaque case, de 0 à 1. */
export function waterShare(
  rgba: ArrayLike<number>,
  size: number,
  own: Float32Array,
  base: Float32Array,
  cells: number
): Float32Array {
  const step = size / cells;
  const spread = new Float32Array(cells * cells);
  for (let y = 0; y < size; y += 1) {
    const row = Math.floor(y / step) * cells;
    for (let x = 0; x < size; x += 1) {
      const cell = row + Math.floor(x / step);
      spread[cell]! +=
        (rgba[(y * size + x) * 4 + 1]! - own[cell * 3 + 1]!) ** 2;
    }
  }
  // Le bleu se juge sur le voisinage (5 cases de côté) : une eau trouble hésite d'une case à l'autre, et l'accorder
  // case par case dessinait un damier dans l'Hudson. La douceur, elle, se juge sur place : un quai reste un quai.
  const blue = new Float32Array(cells * cells);
  for (let cell = 0; cell < blue.length; cell += 1)
    blue[cell] = fades(
      (base[cell * 3]! + base[cell * 3 + 1]!) / 2 - base[cell * 3 + 2]!,
      4,
      7
    );
  return spread.map((sum, cell) => {
    const smooth = fades(Math.sqrt(sum) / step, 8, 14);
    if (smooth === 0) return 0;
    const cx = cell % cells;
    const cy = Math.floor(cell / cells);
    let total = 0;
    let count = 0;
    for (let y = Math.max(0, cy - 2); y <= Math.min(cells - 1, cy + 2); y += 1)
      for (
        let x = Math.max(0, cx - 2);
        x <= Math.min(cells - 1, cx + 2);
        x += 1
      ) {
        total += blue[y * cells + x]!;
        count += 1;
      }
    return smooth * Math.min(1, (2 * total) / count);
  });
}

/** Côté, en pixels, d'un carré tout blanc qui dit « pas de photo ici ». */
const WHITE_CELL_PX = 16;

/**
 * La photo a-t-elle un carré ENTIÈREMENT blanc ? L'IGN rend du blanc là où il n'a rien (mesuré le 2026-12-30 au
 * large de ses côtes : 67 images sur 240 en portent). Un toit ou une neige éblouis sur tout un carré tombent aussi
 * sous cette règle : la tuile montre alors l'image de base, jamais un faux blanc.
 */
export function hasWhiteCell(rgba: ArrayLike<number>, size: number): boolean {
  for (let top = 0; top + WHITE_CELL_PX <= size; top += WHITE_CELL_PX)
    for (let left = 0; left + WHITE_CELL_PX <= size; left += WHITE_CELL_PX) {
      let white = true;
      for (let y = top; white && y < top + WHITE_CELL_PX; y += 1)
        for (let x = left; white && x < left + WHITE_CELL_PX; x += 1) {
          const at = (y * size + x) * 4;
          white = rgba[at]! + rgba[at + 1]! + rgba[at + 2]! >= 759;
        }
      if (white) return true;
    }
  return false;
}

/** Ajoute à l'eau de la photo, sur place, l'écart entre les moyennes de la base et les siennes. */
export function matchTone(
  rgba: Uint8ClampedArray,
  size: number,
  base: Float32Array,
  cells: number
): void {
  const own = cellMeans(rgba, size, cells);
  const water = waterShare(rgba, size, own, base, cells);
  if (!water.some((share) => share > 0)) return;
  const shift = own.map(
    (value, i) => (base[i]! - value) * water[Math.floor(i / 3)]!
  );
  const step = size / cells;
  // Position de chaque pixel entre deux centres de cases : la même en ligne et en colonne.
  const low = new Int32Array(size);
  const high = new Int32Array(size);
  const part = new Float32Array(size);
  for (let i = 0; i < size; i += 1) {
    const at = Math.min(cells - 1, Math.max(0, (i + 0.5) / step - 0.5));
    low[i] = Math.floor(at);
    high[i] = Math.min(cells - 1, low[i]! + 1);
    part[i] = at - low[i]!;
  }
  for (let y = 0; y < size; y += 1) {
    const r0 = low[y]! * cells;
    const r1 = high[y]! * cells;
    const v = part[y]!;
    for (let x = 0; x < size; x += 1) {
      const u = part[x]!;
      const a = (r0 + low[x]!) * 3;
      const b = (r0 + high[x]!) * 3;
      const c = (r1 + low[x]!) * 3;
      const d = (r1 + high[x]!) * 3;
      const wa = (1 - u) * (1 - v);
      const wb = u * (1 - v);
      const wc = (1 - u) * v;
      const wd = u * v;
      const to = (y * size + x) * 4;
      for (let k = 0; k < 3; k += 1)
        rgba[to + k] =
          rgba[to + k]! +
          wa * shift[a + k]! +
          wb * shift[b + k]! +
          wc * shift[c + k]! +
          wd * shift[d + k]!;
    }
  }
}
