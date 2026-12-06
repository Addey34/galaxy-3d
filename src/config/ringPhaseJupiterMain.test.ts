import { describe, expect, it } from 'vitest';
import table from './ringPhaseJupiterMain.json';
import {
  buildDocument,
  MODEL,
  // @ts-expect-error module .mjs sans déclaration de types
} from '../../scripts/generate-ring-phase.mjs';
import { RING_STRUCTURES } from './ringStructures';

describe('table de diffusion de l’anneau principal de Jupiter', () => {
  it('le fichier livré est exactement ce que le générateur calcule', () => {
    expect(buildDocument()).toEqual(table);
  });
  it('les paramètres sont ceux publiés par Brooks et al. 2004', () => {
    expect(MODEL).toMatchObject({
      q: 2.0,
      cCm2PerUm: 1.12,
      mRe: 1.5,
      mIm: 0.01,
      wavelengthUm: 0.6249,
      rMinUm: 0.01,
      rMaxUm: 100,
    });
    expect(table.source.doi).toBe('10.1016/j.icarus.2004.03.003');
    expect(table.validity).toMatchObject({
      dustOnly: true,
      sphericalGrains: true,
      mainRingOnly: true,
      constrainedPhaseAngleDeg: [173.8, 178.6],
    });
  });
  it('le tau du modèle est dans la borne du tableau PDS (< 8e-6)', () => {
    const main = RING_STRUCTURES['jupiter']!.bands[0]!;
    expect(main.tauKind).toBe('upper-bound');
    expect(table.parameters.normalOpticalDepth.published).toBeLessThan(
      main.tau
    );
  });
});
