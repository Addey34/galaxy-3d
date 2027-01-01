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

/** Rayon du lissage de la teinte, en cases de la base : 8 km au sol sur la carte de Viking (232 m par pixel). */
const TINT_RADIUS_CELLS = 8;

/**
 * La teinte des ENVIRONS, pas celle du point : la carte de Viking a des ombres d'un rouge saturé et des crêtes presque
 * blanches, et une falaise que la photo montre éclairée y prenait la couleur d'une ombre (flanc d'Olympus Mons). La somme des
 * clartés pèse chaque case : une ombre compte peu.
 *
 * `around` : les moyennes du carreau de base (au milieu) et de ses huit voisins, trois rangées de trois, `null` pour un voisin qui
 * n'existe pas ou n'est pas venu. Sans eux, le lissage s'arrêtait au bord du carreau et la teinte sautait d'un carreau à l'autre :
 * une frontière rose et violette traversait le cratère Jezero.
 */
export function regionalTint(
  around: readonly (Float32Array | null)[]
): Float32Array {
  const middle = around[4]!;
  const cells = Math.sqrt(middle.length / 3);
  const reach = Math.min(TINT_RADIUS_CELLS, cells);
  const side = cells + 2 * reach;
  // Par case : la somme des trois couleurs, et combien de cases y sont entrées.
  const grid = new Float32Array(side * side * 4);
  for (let y = 0; y < side; y += 1)
    for (let x = 0; x < side; x += 1) {
      const [row, column] = [y - reach + cells, x - reach + cells];
      const tile =
        around[Math.floor(row / cells) * 3 + Math.floor(column / cells)];
      if (!tile) continue;
      const from = ((row % cells) * cells + (column % cells)) * 3;
      const to = (y * side + x) * 4;
      for (let k = 0; k < 3; k += 1) grid[to + k] = tile[from + k]!;
      grid[to + 3] = 1;
    }
  const spread = (from: Float32Array, step: number, line: number) => {
    const out = new Float32Array(from.length);
    for (let i = 0; i < side; i += 1)
      for (let j = reach; j < side - reach; j += 1)
        for (let k = 0; k < 4; k += 1) {
          let sum = 0;
          for (let n = j - reach; n <= j + reach; n += 1)
            sum += from[(i * line + n * step) * 4 + k]!;
          out[(i * line + j * step) * 4 + k] = sum;
        }
    return out;
  };
  const summed = spread(spread(grid, 1, side), side, 1);
  return middle.map((_, i) => {
    const cell = Math.floor(i / 3);
    const at =
      ((Math.floor(cell / cells) + reach) * side + (cell % cells) + reach) * 4;
    return summed[at + (i % 3)]! / summed[at + 3]!;
  });
}

/** Écart entre canaux sous lequel un pixel est gris, et au-dessus duquel il a déjà sa couleur. */
const GREY_SPREAD = 4;
const COLOUR_SPREAD = 20;

/**
 * UNE PHOTO GRISE SUR UN SOL COLORÉ (lot 46, 2027-01-01). Les photos fines de Mars (HiRISE, CTX) n'ont qu'un filtre : posées
 * sur la carte générale, elles faisaient un carré gris dans un sol rouge. Chaque pixel gris garde sa CLARTÉ et prend la
 * teinte de la base autour de lui (`regionalTint`), interpolée d'une case à l'autre. Un pixel déjà coloré (le bord d'une tuile complété par
 * la base) ne change pas. `offset` et `repeat` sont ceux de `baseCrop`. Le bandeau dit que la couleur vient de la base.
 */
export function tintGrey(
  rgba: Uint8ClampedArray,
  size: number,
  base: Float32Array,
  crop: { offset: readonly [number, number]; repeat: number }
): void {
  const cells = Math.sqrt(base.length / 3);
  const place = (i: number, offset: number): [number, number, number] => {
    const at = Math.min(
      cells - 1,
      Math.max(0, (offset + ((i + 0.5) / size) * crop.repeat) * cells - 0.5)
    );
    const low = Math.floor(at);
    return [low, Math.min(cells - 1, low + 1), at - low];
  };
  const columns = Array.from({ length: size }, (_, x) =>
    place(x, crop.offset[0])
  );
  for (let y = 0; y < size; y += 1) {
    const [top, bottom, v] = place(y, crop.offset[1]);
    for (let x = 0; x < size; x += 1) {
      const to = (y * size + x) * 4;
      const red = rgba[to]!;
      const green = rgba[to + 1]!;
      const blue = rgba[to + 2]!;
      const share = fades(
        Math.max(red, green, blue) - Math.min(red, green, blue),
        GREY_SPREAD,
        COLOUR_SPREAD
      );
      if (share === 0) continue;
      const [left, right, u] = columns[x]!;
      const tint = (k: number): number =>
        (1 - v) *
          ((1 - u) * base[(top * cells + left) * 3 + k]! +
            u * base[(top * cells + right) * 3 + k]!) +
        v *
          ((1 - u) * base[(bottom * cells + left) * 3 + k]! +
            u * base[(bottom * cells + right) * 3 + k]!);
      const r = tint(0);
      const g = tint(1);
      const b = tint(2);
      const baseLuma = luma(r, g, b);
      if (baseLuma < 1) continue;
      const own = luma(red, green, blue);
      const gain = own / baseLuma;
      // Une clarté proche du blanc ne peut pas porter toute la teinte : elle en perd, jamais sa clarté.
      const over = Math.max(r, g, b) * gain;
      const keep = over > 255 ? (255 - own) / (over - own) : 1;
      rgba[to] = red + share * (own + keep * (r * gain - own) - red);
      rgba[to + 1] = green + share * (own + keep * (g * gain - own) - green);
      rgba[to + 2] = blue + share * (own + keep * (b * gain - own) - blue);
    }
  }
}

const luma = (red: number, green: number, blue: number): number =>
  0.2126 * red + 0.7152 * green + 0.0722 * blue;
