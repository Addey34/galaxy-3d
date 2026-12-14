import { afterEach, describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import {
  probeWebp,
  resetWebpSupport,
  webpSupport,
  WEBP_SAMPLES,
  type ProbeEnvironment,
  type ProbeImage,
  type WebpFeature,
} from './webpSupport';

/**
 * LE SONDAGE DU WEBP (GAL-SPACECRAFT-ASSET-EXCELLENCE-002) : la variante légère des modèles d'engins n'est permise que si le
 * navigateur a RÉELLEMENT décodé les trois échantillons. Les images sont fausses ici (aucun navigateur), mais les échantillons
 * sont de vrais WebP, confrontés à leur nature par un décodeur indépendant (sharp).
 */
type Behaviour = 'load' | 'error' | 'silent' | 'wrong-size';

function environment(
  behaviour: Partial<Record<WebpFeature, Behaviour>>,
  seen: string[] = []
): ProbeEnvironment & { fire(): void } {
  const timers: Array<() => void> = [];
  return {
    makeImage(): ProbeImage {
      let src = '';
      const image: ProbeImage & { width: number; height: number } = {
        onload: null,
        onerror: null,
        width: 0,
        height: 0,
        get src() {
          return src;
        },
        set src(value: string) {
          src = value;
          seen.push(value);
          const feature = (Object.keys(WEBP_SAMPLES) as WebpFeature[]).find(
            (f) => value.endsWith(WEBP_SAMPLES[f])
          )!;
          const how = behaviour[feature] ?? 'load';
          queueMicrotask(() => {
            if (how === 'load') {
              image.width = 1;
              image.height = 1;
              image.onload?.();
            } else if (how === 'wrong-size') {
              image.width = 0;
              image.onload?.();
            } else if (how === 'error') image.onerror?.();
          });
        },
      };
      return image;
    },
    setTimeout: (handler) => {
      timers.push(handler);
      return timers.length;
    },
    clearTimeout: () => undefined,
    fire: () => timers.forEach((t) => t()),
  };
}

describe('probeWebp', () => {
  it('trois échantillons décodés : le WebP est permis, chaque capacité vraie', async () => {
    const seen: string[] = [];
    const verdict = await probeWebp(environment({}, seen));
    expect(verdict).toEqual({
      supported: true,
      features: { lossy: true, lossless: true, alpha: true },
    });
    expect(seen).toHaveLength(3);
    expect(seen.every((s) => s.startsWith('data:image/webp;base64,'))).toBe(
      true
    );
  });

  it.each(['lossy', 'lossless', 'alpha'] as const)(
    'un seul échantillon refusé (%s) : le WebP n’est PAS permis',
    async (feature) => {
      const verdict = await probeWebp(environment({ [feature]: 'error' }));
      expect(verdict.supported).toBe(false);
      expect(verdict.features[feature]).toBe(false);
    }
  );

  it('une image chargée mais de mauvaise taille n’est pas un décodage réussi', async () => {
    const verdict = await probeWebp(environment({ lossless: 'wrong-size' }));
    expect(verdict.supported).toBe(false);
  });

  it('un décodeur muet est un décodeur absent : la minuterie tranche', async () => {
    const env = environment({ alpha: 'silent' });
    const pending = probeWebp(env, 50);
    await Promise.resolve();
    await Promise.resolve();
    env.fire();
    const verdict = await pending;
    expect(verdict.supported).toBe(false);
    expect(verdict.features).toMatchObject({ lossy: true, alpha: false });
  });

  it('aucun constructeur d’image (hors navigateur) : non permis, sans exception', async () => {
    const env: ProbeEnvironment = {
      makeImage: () => null,
      setTimeout: () => 0,
      clearTimeout: () => undefined,
    };
    expect((await probeWebp(env)).supported).toBe(false);
  });
});

describe('échantillons WebP', () => {
  const chunk = (feature: WebpFeature): string =>
    Buffer.from(WEBP_SAMPLES[feature], 'base64').toString('latin1');

  it('sont de vrais WebP de 1 x 1 pixel, de la nature que leur nom annonce', async () => {
    for (const feature of ['lossy', 'lossless', 'alpha'] as const) {
      const bytes = Buffer.from(WEBP_SAMPLES[feature], 'base64');
      const meta = await sharp(bytes).metadata();
      expect([meta.format, meta.width, meta.height], feature).toEqual([
        'webp',
        1,
        1,
      ]);
    }
    expect(chunk('lossy')).toContain('VP8 ');
    expect(chunk('lossless')).toContain('VP8L');
    expect(chunk('alpha')).toContain('ALPH');
    expect(chunk('alpha')).toContain('VP8X');
  });
});

describe('webpSupport (verdict de session)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    resetWebpSupport();
  });

  it('est mémorisé : le sondage (trois images) n’a lieu qu’une fois par session, même appelé plusieurs fois', async () => {
    let created = 0;
    vi.stubGlobal(
      'Image',
      class {
        onload: (() => void) | null = null;
        onerror: (() => void) | null = null;
        width = 1;
        height = 1;
        set src(_value: string) {
          queueMicrotask(() => this.onload?.());
        }
        constructor() {
          created += 1;
        }
      }
    );
    resetWebpSupport();
    const [a, b] = await Promise.all([webpSupport(), webpSupport()]);
    await webpSupport();
    expect(a.supported).toBe(true);
    expect(b).toBe(a);
    expect(created).toBe(3);
  });
});
