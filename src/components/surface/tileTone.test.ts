import { describe, expect, it } from 'vitest';
import { meanLinear } from './tileTone';

describe('la clarté d’un carreau', () => {
  it('moyenne en lumière LINÉAIRE, pas en octets', () => {
    // Un pixel blanc et un noir : 0,5 en linéaire, alors que l'octet moyen (127,5) vaudrait 0,21.
    expect(meanLinear([255, 255, 255, 255, 0, 0, 0, 255])).toBeCloseTo(0.5, 6);
    expect(meanLinear([128, 128, 128, 255])).toBeCloseTo(0.2159, 3);
  });

  it('une image vide vaut zéro', () => {
    expect(meanLinear([])).toBe(0);
  });
});
