import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIG } from './bodies';
import { allBodies } from './catalog';
import snapshot from './factSources.snapshot.json';
import { measuredRing } from './measuredRing';
import {
  NEPTUNE_ARCS,
  NEPTUNE_BRIGHTNESS,
  RING_STRUCTURES,
  isDrawable,
  peakOpacity,
} from './ringStructures';
import { tauAt } from '@/core/denseRing';

/**
 * Les anneaux d'Uranus, Neptune et Jupiter sont GÉNÉRÉS depuis des lignes de tableaux publiés (PDS Ring-Moon Systems
 * Node, relus en HTML brut le 2026-12-06). Ce test confronte ce qui est dessiné à ces lignes et la fiche du corps à la
 * structure : un rayon recopié à la main ne peut plus dériver en silence.
 */
const ringOf = (id: string) =>
  allBodies(CELESTIAL_CONFIG).find((b) => b.name.toLowerCase() === id)?.config
    .ring;

describe('structures d’anneaux publiées', () => {
  it('une fiche déclare un anneau généré SI ET SEULEMENT SI la structure est assez opaque pour un écran', () => {
    for (const [id, structure] of Object.entries(RING_STRUCTURES)) {
      const ring = ringOf(id);
      if (isDrawable(structure)) {
        expect(ring?.profile, id).toBe(id);
        expect(ring!.innerRadius).toBeCloseTo(
          structure.span.innerKm / structure.planetRadiusKm,
          3
        );
        expect(ring!.outerRadius).toBeCloseTo(
          structure.span.outerKm / structure.planetRadiusKm,
          3
        );
      } else {
        expect(ring, `${id} : sous 1/255, non instancié`).toBeUndefined();
      }
    }
  });

  it('chaque anneau du catalogue a sa structure publiée', () => {
    for (const { name, config } of allBodies(CELESTIAL_CONFIG))
      if (config.ring)
        expect(RING_STRUCTURES[config.ring.profile], name).toBeDefined();
  });

  it('Uranus est dessinée par opacité, Jupiter par diffusion, Neptune à son éclat mesuré', () => {
    expect(isDrawable(RING_STRUCTURES['uranus']!)).toBe(true);
    // Trop transparente pour une carte d'opacité, elle est dessinée depuis ses mesures.
    expect(peakOpacity(RING_STRUCTURES['neptune']!)).toBeLessThan(1 / 255);
    expect(RING_STRUCTURES['neptune']!.measured?.faint).toBe(true);
    expect(isDrawable(RING_STRUCTURES['jupiter']!)).toBe(true);
    expect(RING_STRUCTURES['jupiter']!.scattering).toEqual({
      table: 'jupiterMain',
    });
    // Aucune opacité ne peut porter ce rendu : 1 - exp(-tau) est sous 1/255.
    expect(peakOpacity(RING_STRUCTURES['jupiter']!)).toBeLessThan(1 / 255);
  });

  it('chaque bande reste dans le disque dessiné, avec une profondeur optique positive', () => {
    for (const structure of Object.values(RING_STRUCTURES)) {
      for (const band of structure.bands) {
        expect(band.innerKm, band.feature).toBeGreaterThanOrEqual(
          structure.span.innerKm
        );
        expect(band.outerKm, band.feature).toBeLessThanOrEqual(
          structure.span.outerKm
        );
        expect(band.tau, band.feature).toBeGreaterThan(0);
      }
    }
  });

  it('les lignes clés recopient le tableau publié', () => {
    const row = (id: string, feature: string) =>
      RING_STRUCTURES[id]!.bands.find((b) => b.feature === feature)!;
    const epsilon = row('uranus', 'Epsilon');
    expect((epsilon.innerKm + epsilon.outerKm) / 2).toBeCloseTo(51149, 6);
    expect(epsilon.outerKm - epsilon.innerKm).toBeCloseTo(58.1, 6);
    expect(epsilon.tauKind).toBe('range-midpoint');
    expect(row('neptune', 'Adams').tau).toBe(0.003);
    expect(row('neptune', 'Adams').tauKind).toBe('range-low');
    expect(row('jupiter', 'Main Ring')).toMatchObject({
      innerKm: 122400,
      outerKm: 129100,
      tauKind: 'upper-bound',
    });
    // Les composantes publiées non dessinées sont gardées AVEC leur raison, jamais perdues.
    const undrawn = RING_STRUCTURES['jupiter']!.undrawn!;
    expect(undrawn.map((b) => b.feature)).toEqual([
      'Halo',
      'Amalthea Gossamer Ring',
      'Thebe Gossamer Ring',
      'Thebe Extension',
    ]);
    expect(undrawn.find((b) => b.feature === 'Halo')!.innerKm).toBe(100000);
    for (const b of undrawn) expect(b.reason).toBe('no-size-distribution');
  });

  it('les rayons de référence sont ceux du catalogue', () => {
    expect(RING_STRUCTURES['saturn']!.planetRadiusKm).toBe(60268);
    expect(RING_STRUCTURES['uranus']!.planetRadiusKm).toBe(25559);
    expect(RING_STRUCTURES['neptune']!.planetRadiusKm).toBe(24764);
    expect(RING_STRUCTURES['jupiter']!.planetRadiusKm).toBe(71492);
  });
});

describe('les anneaux de Neptune', () => {
  const { profile, albedoAt, phaseLaw, arcs } = measuredRing('neptune');
  /** Largeur équivalente rendue par le dessin, en mètres : la somme de `P A tau / 4` le long du rayon. */
  const rendered = (fromKm: number, toKm: number): number => {
    let metres = 0;
    for (let i = 0; i < profile.transmission.length; i++) {
      const km = profile.firstKm + i * profile.stepKm;
      if (km < fromKm || km > toKm) continue;
      metres +=
        ((phaseLaw![0] * albedoAt(km)[0]) / 4) *
        tauAt(profile, km) *
        profile.stepKm *
        1000;
    }
    return metres;
  };

  it('renvoient la lumière que Webb a mesurée, à 5 % près', () => {
    const { adamsM, leVerrierToAragoM } = NEPTUNE_BRIGHTNESS;
    expect(Math.abs(rendered(62_900, 63_000) / adamsM - 1)).toBeLessThan(0.05);
    expect(
      Math.abs(rendered(53_000, 57_300) / leVerrierToAragoM - 1)
    ).toBeLessThan(0.05);
  });

  it('portent les nombres des deux études, relus dans leur texte', () => {
    const brightness =
      snapshot.articles['hedman-2025-neptune-rings'].verifiedQuotes.join(' ');
    const arcs2016 =
      snapshot.articles['souami-2022-neptune-arcs'].verifiedQuotes.join(' ');
    const { adamsM, leVerrierToAragoM } = NEPTUNE_BRIGHTNESS;
    expect(brightness).toContain(`${adamsM}±`);
    expect(brightness).toContain(`${leVerrierToAragoM}±`);
    const { motion, arcs } = NEPTUNE_ARCS;
    expect(arcs2016).toContain(
      `${motion.longitudeDeg} deg at epoch JD ${(motion.epoch / 86_400_000 + 2_440_587.5).toFixed(1)}`
    );
    expect(arcs2016).toContain(`(${motion.degPerDay} ±`);
    for (const { brightnessM } of arcs)
      expect(arcs2016).toContain(`(${brightnessM} ± 18) m`);
  });

  it('tiennent dans la plus petite texture garantie, et leurs albédos dans un octet', () => {
    expect(profile.transmission.length).toBeLessThanOrEqual(4096);
    for (const km of [42_000, 53_200, 55_200, 62_933])
      expect(albedoAt(km)[0], `${km}`).toBeLessThan(1);
  });

  it('les arcs sont dans l’anneau d’Adams, à leur éclat et à leur opacité, sans se toucher', () => {
    expect(arcs!.depthRatio * tauAt(profile, 62_933)).toBeCloseTo(
      NEPTUNE_ARCS.tau,
      2
    );
    NEPTUNE_ARCS.arcs.forEach(({ brightnessM }, i) => {
      const light = arcs!.arcs[i]!.lightRatio * rendered(62_900, 63_000);
      expect(Math.abs(light / brightnessM - 1)).toBeLessThan(0.05);
    });
    const [behind, front] = NEPTUNE_ARCS.arcs;
    expect(front.aheadDeg - front.lengthDeg / 2).toBeGreaterThan(
      behind.lengthDeg / 2
    );
  });
});
