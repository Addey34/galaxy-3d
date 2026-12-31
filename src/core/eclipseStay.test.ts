import { describe, expect, it } from 'vitest';
import { apparentWidth, totalitySeconds } from './eclipseStay';

/**
 * Le temps de nuit d'une éclipse, confronté aux durées PUBLIÉES au plus long de deux éclipses (F. Espenak, NASA, table de la décennie
 * 2021-2030, lue le 2026-12-31) : 6 min 23 s le 2 août 2027, 2 min 18 s le 12 août 2026.
 */
describe('combien de temps l’ombre de la Lune reste sur un lieu', () => {
  it('retrouve les deux durées publiées à la seconde', () => {
    const of2027 = totalitySeconds(
      new Date('2027-08-02T10:06:42Z'),
      25.5,
      33.2
    );
    const of2026 = totalitySeconds(
      new Date('2026-08-12T17:46:00Z'),
      65.22,
      -25.23
    );
    expect(Math.abs(of2027 - 383)).toBeLessThan(1);
    expect(Math.abs(of2026 - 138)).toBeLessThan(1);
  });

  it('un sol qui ne tourne pas raccourcit la nuit, un lieu hors de la bande n’en a pas', () => {
    const at = new Date('2027-08-02T10:06:42Z');
    const still = totalitySeconds(at, 25.5, 33.2, false);
    expect(still).toBeGreaterThan(200);
    expect(still).toBeLessThan(0.7 * totalitySeconds(at, 25.5, 33.2));
    expect(totalitySeconds(at, 48.8566, 2.3522)).toBe(0);
    // Le 6 février 2027, au plus fort de l'éclipse annulaire, il reste un anneau : jamais la nuit.
    expect(
      totalitySeconds(new Date('2027-02-06T15:59:40Z'), -31.3, -48.5)
    ).toBe(0);
  });

  it('la Lune paraît plus large que le Soleil le 2 août, plus étroite le 6 février', () => {
    const [august, february] = [
      '2027-08-02T10:06:42Z',
      '2027-02-06T15:59:40Z',
    ].map((d) => ({
      moon: apparentWidth('moon', new Date(d)).degrees,
      sun: apparentWidth('sun', new Date(d)).degrees,
    }));
    expect(august!.moon).toBeGreaterThan(august!.sun);
    expect(february!.moon).toBeLessThan(february!.sun);
  });
});
