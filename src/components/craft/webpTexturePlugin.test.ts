import { describe, expect, it, vi } from 'vitest';
import type { GLTFParser } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { webpTexturePlugin } from './webpTexturePlugin';

/**
 * LE REPLI PNG (GAL-SPACECRAFT-ASSET-EXCELLENCE-002) : three 0.176 charge toujours l'image WebP d'une texture `EXT_texture_webp`.
 * Le plugin choisit l'image selon ce que le navigateur décode. Le parseur est simulé : seuls l'indice d'image demandé et
 * le chargeur passé comptent.
 */
const WEBP_IMAGE = 3;
const PNG_IMAGE = 1;
const loader = { marker: 'chargeur' };

function parserWith(
  textures: Array<Record<string, unknown>>,
  loadTextureImage = vi.fn(async () => ({ isTexture: true }))
): { parser: GLTFParser; loadTextureImage: typeof loadTextureImage } {
  const parser = {
    json: { textures },
    textureLoader: loader,
    loadTextureImage,
  } as unknown as GLTFParser;
  return { parser, loadTextureImage };
}
const withFallback = {
  source: PNG_IMAGE,
  extensions: { EXT_texture_webp: { source: WEBP_IMAGE } },
};

describe('webpTexturePlugin', () => {
  it('porte le nom de l’extension de three, pour la remplacer', () => {
    const { parser } = parserWith([]);
    expect(webpTexturePlugin(true)(parser).name).toBe('EXT_texture_webp');
  });

  it('navigateur qui décode le WebP : l’image WebP, comme three', async () => {
    const { parser, loadTextureImage } = parserWith([withFallback]);
    await webpTexturePlugin(true)(parser).loadTexture!(0);
    expect(loadTextureImage).toHaveBeenCalledWith(0, WEBP_IMAGE, loader);
  });

  it('navigateur sans WebP : le repli PNG de l’original, jamais l’image WebP', async () => {
    const { parser, loadTextureImage } = parserWith([withFallback]);
    await webpTexturePlugin(false)(parser).loadTexture!(0);
    expect(loadTextureImage).toHaveBeenCalledTimes(1);
    expect(loadTextureImage).toHaveBeenCalledWith(0, PNG_IMAGE, loader);
  });

  it('navigateur sans WebP et texture sans repli (une variante légère) : échec explicite', async () => {
    const { parser, loadTextureImage } = parserWith([
      { extensions: { EXT_texture_webp: { source: WEBP_IMAGE } } },
    ]);
    await expect(
      webpTexturePlugin(false)(parser).loadTexture!(0)
    ).rejects.toThrow(/sans repli PNG/);
    expect(loadTextureImage).not.toHaveBeenCalled();
  });

  it('une texture sans l’extension est laissée au chargeur ordinaire (null)', () => {
    const { parser } = parserWith([{ source: PNG_IMAGE }]);
    expect(webpTexturePlugin(false)(parser).loadTexture!(0)).toBeNull();
    expect(webpTexturePlugin(true)(parser).loadTexture!(0)).toBeNull();
  });
});
