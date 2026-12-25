import { resolve } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIG } from './bodies';
import { allBodies } from './catalog';
import { measuredRing } from './measuredRing';
import {
  FILTERS_NM,
  GLOBE_DISPLAY_RATIO,
  HST_REGIONS,
  REGION_STARTS_KM,
  unitIoverF,
} from './ringPhotometry';
import { RING_STRUCTURES } from './ringStructures';
import snapshot from './factSources.snapshot.json';
import { profileSpan, tauAt } from '@/core/denseRing';
import { meanLinearLuminance } from '@/core/displayAlbedo';

/**
 * Les anneaux de Saturne n'ont aucun réglage à l'œil : ce test confronte le rendu à ce qui le fonde, le profil de
 * Voyager 2, le tableau du Nœud Anneaux et la photométrie de Hubble.
 */
const { profile, albedoAt } = measuredRing('saturn');
const saturn = RING_STRUCTURES['saturn']!;
const meanTau = (from: number, to: number): number => {
  let sum = 0;
  let n = 0;
  for (let km = from; km <= to; km += 10, n++) sum += tauAt(profile, km);
  return sum / n;
};

describe('anneaux de Saturne mesurés', () => {
  it('le profil est là où le tableau publié met les anneaux et leurs vides', () => {
    // Vides : lacunes de Maxwell, de Huygens, d'Encke, division de Roche (tableau du PDS).
    for (const [from, to] of [
      [87_360, 87_460],
      [117_520, 117_780],
      [133_440, 133_730],
      [136_800, 139_300],
    ] as const)
      expect(meanTau(from, to), `${from}`).toBeLessThan(0.02);
    // Fourchettes du même tableau : C 0,05 à 0,35, B 0,4 à 5, division de Cassini 0 à 0,2, A 0,4 à 1.
    const ranges: Record<string, [number, number]> = {
      'C Ring': [0.05, 0.35],
      'B Ring': [0.4, 5],
      'Cassini Division': [0, 0.2],
      'A Ring': [0.4, 1],
    };
    for (const band of saturn.bands.slice(0, 4)) {
      const [low, high] = ranges[band.feature]!;
      const tau = meanTau(band.innerKm, band.outerKm);
      expect(tau, band.feature).toBeGreaterThan(low);
      expect(tau, band.feature).toBeLessThan(high);
    }
  });

  it('les régions d’albédo et le disque dessiné suivent la structure publiée', () => {
    const start = (feature: string): number =>
      saturn.bands.find((b) => b.feature === feature)!.innerKm;
    expect(REGION_STARTS_KM).toEqual({
      B: start('B Ring'),
      cassini: start('Cassini Division'),
      A: start('A Ring'),
    });
    expect(profileSpan(profile)).toEqual(saturn.span);
  });

  it('un seul albédo par anneau rend Hubble sous cinq inclinaisons', () => {
    // Écart mesuré le 2026-12-25 : 4 % sur C, 2 % sur A, 15 % sur B (son effet d'inclinaison, que le modèle n'a pas).
    const tolerance = { A: 0.05, B: 0.16, C: 0.06 };
    for (const [name, region] of Object.entries(HST_REGIONS))
      FILTERS_NM.forEach((_, filter) => {
        const fits = region.exposures.map(
          (e) => e.ioverF[filter]! / unitIoverF(profile, region, e)
        );
        const mean = fits.reduce((a, b) => a + b) / fits.length;
        for (const fit of fits)
          expect(Math.abs(fit / mean - 1), `${name} ${filter}`).toBeLessThan(
            tolerance[name as keyof typeof tolerance]
          );
      });
  });

  it('les albédos dérivés sont possibles, rougis, et rangés comme ceux de la NSSDCA', () => {
    const [C, B, cassini, A] = [80_000, 103_000, 120_000, 128_000].map(
      albedoAt
    ) as [number, number, number][];
    for (const [r, g, b] of [C!, B!, cassini!, A!]) {
      expect(r).toBeLessThan(1);
      expect(r).toBeGreaterThan(g);
      expect(g).toBeGreaterThan(b);
    }
    // Fourchettes de la fiche des anneaux de la NSSDCA, dans le vert : C 0,12 à 0,30, division 0,2 à 0,4.
    expect(C![1]).toBeGreaterThan(0.12);
    expect(C![1]).toBeLessThan(0.3);
    expect(cassini![1]).toBeGreaterThan(0.2);
    expect(cassini![1]).toBeLessThan(0.4);
    expect(B![1]).toBeGreaterThan(A![1]);
  });

  it('reçoit le rapport d’affichage du globe, recalculé depuis sa carte livrée', async () => {
    const edition = allBodies(CELESTIAL_CONFIG).find(
      (b) => b.name === 'saturn'
    )!.config.textures!.surface!;
    const { data, info } = await sharp(
      resolve(process.cwd(), `public/assets/textures/${edition}_1k.jpg`)
    )
      .raw()
      .toBuffer({ resolveWithObject: true });
    const luminance = meanLinearLuminance(
      data,
      info.width,
      info.height,
      info.channels,
      false
    );
    const albedo = snapshot.nssdca.bodies.saturn.geometricAlbedo;
    expect(luminance / (1.5 * albedo)).toBeCloseTo(GLOBE_DISPLAY_RATIO, 2);
  });
});
