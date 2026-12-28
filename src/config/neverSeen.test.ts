import { existsSync, readFileSync } from 'node:fs';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { allBodies, texturePath } from '@/config/catalog';
import { SURFACE_SEEN_BY_BODY } from '@/config/colorNature';
import { meanLinearLuminance } from '@/core/displayAlbedo';
import flybys from '@/seo/flybyEvents.json';
import {
  fillNeverSeen,
  neverSeenMask,
  paintMask,
  // @ts-expect-error module .mjs sans déclaration de types
} from '../../scripts/lib/never-seen.mjs';

/**
 * LA RÉGION QU'AUCUNE SONDE N'A VUE N'EST PAS UN SOL NOIR (2026-12-25).
 *
 * Triton, Pluton et Charon ont été livrés avec le noir de leur mosaïque : un globe entamé à l'écran, et une carte assombrie
 * qui faisait régler la partie vue de Triton 1,5 fois trop claire (gain 1,61 pour le globe, 1,10 pour ses propres tuiles).
 */
interface Mask {
  mask: Uint8Array;
  share: number;
  regions: number;
}
const W = 128;
const H = 64;
const sky = (value: number): Uint8Array => new Uint8Array(W * H).fill(value);
const box = (
  img: Uint8Array,
  x0: number,
  y0: number,
  w: number,
  h: number,
  v: number
): void => {
  for (let y = y0; y < y0 + h; y++)
    for (let x = x0; x < x0 + w; x++) img[y * W + (x % W)] = v;
};

/** Une bande en trois canaux égaux, ce que lit `meanLinearLuminance`. */
const grey = (img: Uint8Array): Uint8Array =>
  Uint8Array.from(
    { length: img.length * 3 },
    (_, i) => img[Math.floor(i / 3)]!
  );

const gapOf = (value: number, other: number): number => Math.abs(value - other);

async function surfaceOf(body: string) {
  const config = [...allBodies(CELESTIAL_CONFIG)].find(
    (entry) => entry.name === body
  )!.config;
  const file = `public/assets/textures/${texturePath(body, 'surface', config.textureEditions?.surface)}_1k.jpg`;
  if (!existsSync(file)) return null;
  const { data, info } = await sharp(file)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, ...info };
}

describe('la région jamais vue, pur', () => {
  it('se trouve à travers le bord gauche-droit de la carte, sans prendre un trou isolé', () => {
    const img = sky(120);
    box(img, 100, 20, 60, 20, 0); // de la colonne 100 à la colonne 31, à cheval sur le bord
    box(img, 60, 30, 3, 3, 0); // un cratère dans l'ombre
    const found = neverSeenMask(img, W, H, 1) as Mask;
    expect(found.regions).toBe(1);
    expect(found.mask[30 * W + 127]).toBe(1);
    expect(found.mask[30 * W + 0]).toBe(1);
    expect(found.mask[31 * W + 61]).toBe(0);
  });

  it('prend sa marge sur le bord assombri des images', () => {
    const img = sky(120);
    box(img, 0, 0, W, 20, 0);
    box(img, 0, 20, W, 1, 40);
    const without = neverSeenMask(img, W, H, 1) as Mask;
    const within = neverSeenMask(img, W, H, 1, 2) as Mask;
    expect(without.mask[20 * W + 5]).toBe(0);
    expect(within.mask[20 * W + 5]).toBe(1);
    expect(within.mask[22 * W + 5]).toBe(0);
    // La marge est du sol vu : elle ne compte pas dans la part jamais vue.
    expect(within.share).toBe(without.share);
  });

  it('reçoit une teinte unie qui ne change pas la clarté moyenne du sol vu', () => {
    const img = sky(90);
    box(img, 0, 40, W, 10, 200);
    box(img, 0, 0, W, 20, 0);
    const seenOnly = img.slice(20 * W);
    // Moyenne du sol vu, pondérée par la latitude : mesurée en excluant la région, pas sur l'image entière.
    const before = (() => {
      let sum = 0;
      let area = 0;
      for (let y = 20; y < H; y++) {
        const w = Math.cos(((y + 0.5) / H - 0.5) * Math.PI);
        for (let x = 0; x < W; x++) {
          const c = seenOnly[(y - 20) * W + x]! / 255;
          sum += w * ((c + 0.055) / 1.055) ** 2.4;
          area += w;
        }
      }
      return sum / area;
    })();
    const done = fillNeverSeen(img, W, H, 1) as { tone: number[] };
    expect(new Set(img.slice(0, 20 * W))).toEqual(new Set(done.tone));
    expect(
      gapOf(meanLinearLuminance(grey(img), W, H, 3, false), before) / before
    ).toBeLessThan(0.01);
  });

  it('ne touche à rien quand toute la surface a été vue', () => {
    const img = sky(90);
    box(img, 60, 30, 3, 3, 0);
    const copy = img.slice();
    expect(fillNeverSeen(img, W, H, 1)).toMatchObject({
      regions: 0,
      tone: null,
    });
    expect(img).toEqual(copy);
  });

  it("se reporte d'une réduction sur l'image entière", () => {
    const big = new Uint8Array(4 * W * H).fill(120);
    const region = { mask: new Uint8Array(W * H), width: W, height: H };
    region.mask.fill(1, 0, 10 * W);
    paintMask(big, 2 * W, 2 * H, 1, region, [77]);
    expect(big[19 * 2 * W + 3]).toBe(77);
    expect(big[20 * 2 * W + 3]).toBe(120);
  });
});

describe('les cartes livrées', () => {
  it("aucun monde n'est livré avec une région noire d'au moins 1 % de sa surface", async () => {
    const dark: string[] = [];
    for (const { name, config } of allBodies(CELESTIAL_CONFIG)) {
      if (config.kind === 'skybox' || config.kind === 'star') continue;
      const map = await surfaceOf(name);
      if (!map || Math.abs(map.width / map.height - 2) > 0.05) continue;
      const { share } = neverSeenMask(
        map.data,
        map.width,
        map.height,
        map.channels
      ) as Mask;
      if (share > 0) dark.push(`${name} ${(share * 100).toFixed(1)} %`);
    }
    expect(dark).toEqual([]);
  });

  /**
   * Où la part unie ne se lit PAS sur l'image livrée ; leur part se confronte alors à la mesure écrite dans la fiche.
   */
  const NOT_READABLE: Record<string, string> = {
    'churyumov-gerasimenko': 'un atlas du modèle, pas une carte',
    arrokoth: 'un atlas du modèle, pas une carte',
    ryugu: 'complétée depuis ses bords, sans teinte unie',
    lutetia: 'un sol presque de la même teinte que le reste',
    donaldjohanson: 'un sol presque de la même teinte que le reste',
    'tempel-1': 'un sol presque de la même teinte que le reste',
    'hartley-2': 'un sol presque de la même teinte que le reste',
    proteus: 'un sol presque de la même teinte que le reste',
    pallas: 'un sol presque de la même teinte que le reste',
  };

  it.each(
    [...SURFACE_SEEN_BY_BODY].filter(([body]) => !(body in NOT_READABLE))
  )(
    '%s : la part unie de la carte est celle que la fiche annonce',
    async (body, seen) => {
      const map = (await surfaceOf(body))!;
      const { data, width, height, channels } = map;
      // La région jamais vue contient un des deux pôles : sa teinte s'y lit.
      const flatShare = (poleRow: number): number => {
        const tone = [0, 1, 2].map(
          (k) => data[(poleRow * width + 5) * channels + k]!
        );
        let flat = 0;
        let area = 0;
        for (let y = 0; y < height; y++) {
          const w = Math.cos(((y + 0.5) / height - 0.5) * Math.PI);
          for (let x = 0; x < width; x++) {
            const o = (y * width + x) * channels;
            area += w;
            if (tone.every((t, k) => gapOf(data[o + k]!, t) <= 1)) flat += w;
          }
        }
        return flat / area;
      };
      const unseen = Math.max(flatShare(2), flatShare(height - 3));
      expect(gapOf(1 - unseen, seen.share)).toBeLessThan(0.03);
    }
  );

  it('la part annoncée est celle que la fiche dit avoir mesurée', () => {
    const checked: string[] = [];
    for (const [body, seen] of SURFACE_SEEN_BY_BODY) {
      const { review } = JSON.parse(
        readFileSync(
          `src/registry/products/textures/${body}-surface.json`,
          'utf-8'
        )
      ) as { review: { note?: string } };
      const written = review.note?.match(
        /(\d+(?:,\d+)?) % de la surface mesuree/
      )?.[1];
      if (!written) continue;
      const share = Number(written.replace(',', '.')) / 100;
      expect(gapOf(share, seen.share), body).toBeLessThanOrEqual(0.0051);
      checked.push(body);
    }
    for (const body of Object.keys(NOT_READABLE))
      expect(checked, body).toContain(body);
  });

  it('le jour du passage est celui que les trajectoires donnent', () => {
    for (const body of ['gaspra', 'lutetia', 'donaldjohanson'])
      expect(SURFACE_SEEN_BY_BODY.get(body)!.flyby, body).toBe(
        flybys.events
          .find((event) => event.body === body)!
          .closestAt.slice(0, 10)
      );
    const pluto = flybys.events.find(
      (event) => event.probe === 'new-horizons' && event.body === 'pluto'
    )!;
    const day = pluto.closestAt.slice(0, 10);
    expect(SURFACE_SEEN_BY_BODY.get('pluto')!.flyby).toBe(day);
    expect(SURFACE_SEEN_BY_BODY.get('charon')!.flyby).toBe(day);
  });
});
