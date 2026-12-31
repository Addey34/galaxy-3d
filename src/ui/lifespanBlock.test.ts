import { describe, expect, it, vi } from 'vitest';
import { flattenBodies } from '@/config/catalog';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { livesAt } from '@/core/lifespan';

vi.mock('./lifespanBlock.css', () => ({}));
const { absenceAt } = await import('./lifespanBlock');

/** Ce que la fiche dit d'un monde absent, et où son bouton mène : toujours à une date où ce monde existe. */
describe('un monde absent à la date de la scène', () => {
  const mortal = [...flattenBodies(CELESTIAL_CONFIG)].filter(
    ([, c]) => c.lifespan
  );

  it('le catalogue en a, et chacun a une fin', () => {
    expect(mortal.map(([name]) => name)).toEqual(
      expect.arrayContaining(['ison', 'lovejoy', '2008-tc3'])
    );
    for (const [, c] of mortal) expect(c.lifespan!.toMs).toBeLessThan(2e12);
  });

  it.each(mortal)(
    '%s : après sa fin, le bouton mène à un jour où il existe',
    (_, c) => {
      const gone = absenceAt(c.lifespan, new Date('2026-12-31T00:00:00Z'))!;
      expect(gone.over).toBe(true);
      expect(gone.boundMs).toBe(c.lifespan!.toMs);
      expect(livesAt(c, new Date(gone.visitMs))).toBe(true);
    }
  );

  it('avant son début, il dit depuis quand, et y mène', () => {
    const c = flattenBodies(CELESTIAL_CONFIG).get('shoemaker-levy-9')!;
    const early = absenceAt(c.lifespan, new Date('1990-01-01T00:00:00Z'))!;
    expect(early.over).toBe(false);
    expect(early.boundMs).toBe(c.lifespan!.fromMs);
    expect(livesAt(c, new Date(early.visitMs))).toBe(true);
  });

  it('ne dit rien d’un monde présent, ni d’un monde sans bornes', () => {
    const c = flattenBodies(CELESTIAL_CONFIG).get('ison')!;
    expect(absenceAt(c.lifespan, new Date('2013-11-01T00:00:00Z'))).toBeNull();
    expect(absenceAt(undefined, new Date())).toBeNull();
  });
});
