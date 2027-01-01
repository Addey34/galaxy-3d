/**
 * LES IMAGES D'UNE IMAGERIE NATIONALE, avant d'aller au GPU (lot 7, 2026-12-30) : composées de carreaux Web Mercator
 * (`core/webMercator`) et leur eau mise à la couleur de celle de la base (`core/toneMatch`). Ici seulement les canevas ; les
 * calculs sont dans `core/`. Sans contexte 2D (les tests unitaires), la couleur ne change pas.
 */
import {
  cellMeans,
  cropCells,
  hasWhiteCell,
  matchTone,
  tintGrey,
  TONE_CELL_BASE_PX,
} from '@/core/toneMatch';
import type { MercatorPiece } from '@/core/webMercator';

type Context2D = OffscreenCanvasRenderingContext2D | CanvasRenderingContext2D;

function canvasOf(sizePx: number, read = false): Context2D | null {
  const options = { willReadFrequently: read };
  if (typeof OffscreenCanvas === 'function')
    return new OffscreenCanvas(sizePx, sizePx).getContext('2d', options);
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = sizePx;
  canvas.height = sizePx;
  return canvas.getContext('2d', options) as CanvasRenderingContext2D | null;
}

function bitmapOf(ctx: Context2D): Promise<ImageBitmap> {
  return 'transferToImageBitmap' in ctx.canvas
    ? Promise.resolve(ctx.canvas.transferToImageBitmap())
    : createImageBitmap(ctx.canvas);
}

/**
 * Les carreaux étirés à leur place dans une tuile. Le moteur les reçoit tête en bas (`defaultFetcher`) et la tuile
 * l'est donc aussi : les rectangles se comptent depuis le BAS des deux images.
 */
export async function composeMercator(
  pieces: readonly MercatorPiece[],
  images: readonly ImageBitmap[],
  sizePx: number
): Promise<ImageBitmap> {
  const ctx = canvasOf(sizePx);
  if (!ctx) throw new Error('aucun contexte 2D pour composer une tuile');
  pieces.forEach(({ source, target }, i) => {
    const image = images[i]!;
    const [sx, sy, sw, sh] = source;
    const [tx, ty, tw, th] = target;
    ctx.drawImage(
      image,
      sx * image.width,
      (1 - sy - sh) * image.height,
      sw * image.width,
      sh * image.height,
      tx,
      sizePx - ty - th,
      tw,
      th
    );
  });
  return bitmapOf(ctx);
}

/** L'image a-t-elle un carré tout blanc, l'absence de photo de l'IGN ? */
export function isWhiteSomewhere(image: ImageBitmap): boolean {
  const ctx = canvasOf(image.width, true);
  if (!ctx) return false;
  ctx.drawImage(image, 0, 0);
  return hasWhiteCell(
    ctx.getImageData(0, 0, image.width, image.width).data,
    image.width
  );
}

/** Les moyennes de l'image de base par cases de `TONE_CELL_BASE_PX` pixels, ou `null` sans contexte 2D. */
export function baseTones(image: ImageBitmap): Float32Array | null {
  if (image.width % TONE_CELL_BASE_PX !== 0) return null;
  const ctx = canvasOf(image.width, true);
  if (!ctx) return null;
  ctx.drawImage(image, 0, 0);
  return cellMeans(
    ctx.getImageData(0, 0, image.width, image.width).data,
    image.width,
    image.width / TONE_CELL_BASE_PX
  );
}

/**
 * La photo, son eau à la couleur de celle de la base. `offset` et `repeat` sont ceux de `baseCrop` : la part de la tuile dans
 * son ancêtre, comptée depuis le bas, comme les deux images, reçues tête en bas.
 */
export function toneMatched(
  image: ImageBitmap,
  tones: Float32Array,
  crop: { offset: readonly [number, number]; repeat: number }
): Promise<ImageBitmap> {
  const gridCells = Math.sqrt(tones.length / 3);
  const cells = gridCells * crop.repeat;
  if (image.width % cells !== 0) return Promise.resolve(image);
  const ctx = canvasOf(image.width, true);
  if (!ctx) return Promise.resolve(image);
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, image.width, image.width);
  matchTone(
    pixels.data,
    image.width,
    cropCells(
      tones,
      gridCells,
      crop.offset[0] * gridCells,
      crop.offset[1] * gridCells,
      cells
    ),
    cells
  );
  ctx.putImageData(pixels, 0, 0);
  return bitmapOf(ctx);
}

/** La photo grise, à la teinte de la base (`core/toneMatch`, `tintGrey`). */
export function tinted(
  image: ImageBitmap,
  tones: Float32Array,
  crop: { offset: readonly [number, number]; repeat: number }
): Promise<ImageBitmap> {
  const ctx = canvasOf(image.width, true);
  if (!ctx) return Promise.resolve(image);
  ctx.drawImage(image, 0, 0);
  const pixels = ctx.getImageData(0, 0, image.width, image.width);
  tintGrey(pixels.data, image.width, tones, crop);
  ctx.putImageData(pixels, 0, 0);
  return bitmapOf(ctx);
}
