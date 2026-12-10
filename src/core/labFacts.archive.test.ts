import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

import { archiveNature } from './labFacts';

/**
 * LA NATURE D'UNE VALEUR DE L'ARCHIVE (GAL-SURFACE-SCIENCE-001, annexe).
 *
 * L'archive des exoplanètes marque par valeur celles qu'elle calcule : le badge ne les appelle pas « mesurées ».
 * Et la température d'équilibre de la Terre est calculée par le laboratoire, pas une constante publiée.
 */
describe('nature des valeurs de l’archive', () => {
  it('distingue une valeur calculée par l’archive d’une valeur publiée', () => {
    expect(archiveNature(true)).toBe('archiveCalculated');
    expect(archiveNature(false)).toBe('measured');
  });

  const source = readFileSync(
    join(__dirname, '..', 'ui', 'labEnergyView.ts'),
    'utf-8'
  );

  it('la vue passe le drapeau de l’archive à chacune de ses trois valeurs', () => {
    expect(source).toContain('archiveNature(archive?.teffCalc ?? false)');
    expect(source).toContain('archiveNature(archive?.radiusCalc ?? false)');
    expect(source).toContain('archiveNature(planet.axisCalc)');
    // Plus de nature figée « mesurée » sur le demi-grand axe d'une planète de l'archive.
    expect(source).not.toMatch(/quantityResult\(planet\.axisAu, 'measured'\)/);
  });

  it('la température d’équilibre de la Terre est étiquetée calculée', () => {
    expect(source).toMatch(/quantityResult\(earthTeq, 'calculated'\)/);
    expect(source).not.toMatch(/quantityResult\(earthTeq, 'reference'\)/);
  });
});
