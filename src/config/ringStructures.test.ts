import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIG } from './bodies';
import { allBodies } from './catalog';
import { RING_STRUCTURES, isDrawable } from './ringStructures';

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
        expect(ring?.textureResolutions, id).toEqual([]);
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

  it('Uranus est dessinée ; Neptune et Jupiter sont sous le seuil d’affichage', () => {
    expect(isDrawable(RING_STRUCTURES['uranus']!)).toBe(true);
    expect(isDrawable(RING_STRUCTURES['neptune']!)).toBe(false);
    expect(isDrawable(RING_STRUCTURES['jupiter']!)).toBe(false);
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
    expect(row('jupiter', 'Halo').innerKm).toBe(100000);
  });

  it('les rayons de référence sont ceux du catalogue', () => {
    expect(RING_STRUCTURES['uranus']!.planetRadiusKm).toBe(25559);
    expect(RING_STRUCTURES['neptune']!.planetRadiusKm).toBe(24764);
    expect(RING_STRUCTURES['jupiter']!.planetRadiusKm).toBe(71492);
  });
});
