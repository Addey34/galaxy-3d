/**
 * Charge une carte de PART de la NASA et rend sa texture repeinte (`core/gibsShares`).
 *
 * Deux millions de pixels se relisent en une vingtaine de millisecondes : fait d'un bloc, c'est une
 * image perdue au moment du clic. On avance donc par bandes, en rendant la main entre deux.
 */
import * as THREE from 'three';
import {
  gibsShareTable,
  paintShares,
  shareDecoder,
  type GibsShareLayer,
} from '@/core/gibsShares';
import { fetchImageBlob } from '@/core/tileContent';

/** Lignes relues d'un coup : 64 lignes de 2 048 pixels tiennent en une à deux millisecondes. */
const ROWS_PER_SLICE = 64;

const yieldToFrame = (): Promise<void> =>
  new Promise((resolve) => setTimeout(resolve, 0));

export async function loadShareTexture(
  url: string,
  options: {
    layer: GibsShareLayer;
    tint: readonly [number, number, number];
    minBytes: number;
    signal?: AbortSignal;
  }
): Promise<THREE.Texture> {
  const blob = await fetchImageBlob(url, {
    minBytes: options.minBytes,
    signal: options.signal,
  });
  // `none` partout : une conversion de couleurs ou une prémultiplication décalerait le barème.
  const bitmap = await createImageBitmap(blob, {
    imageOrientation: 'flipY',
    premultiplyAlpha: 'none',
    colorSpaceConversion: 'none',
  });
  const { width, height } = bitmap;
  const out = new Uint8Array(width * height * 4);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = ROWS_PER_SLICE;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    if (!context) throw new Error('canvas 2D indisponible');
    const decode = shareDecoder(gibsShareTable(options.layer));
    for (let y = 0; y < height; y += ROWS_PER_SLICE) {
      if (options.signal?.aborted)
        throw new DOMException('Requête annulée', 'AbortError');
      const rows = Math.min(ROWS_PER_SLICE, height - y);
      context.clearRect(0, 0, width, ROWS_PER_SLICE);
      context.drawImage(bitmap, 0, y, width, rows, 0, 0, width, rows);
      const { data } = context.getImageData(0, 0, width, rows);
      paintShares(data, decode, options.tint);
      out.set(data, y * width * 4);
      await yieldToFrame();
    }
  } finally {
    bitmap.close();
  }
  const texture = new THREE.DataTexture(out, width, height, THREE.RGBAFormat);
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}
