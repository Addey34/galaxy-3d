import { describe, expect, it } from 'vitest';
import { eclipticToScene } from '@/core/frames';
import {
  horizonsManifest,
  horizonsServiceFromDisk,
} from '@/core/horizonsTestFixture';
import { jdTdbFromDate } from '@/core/timeScale';
import { passages } from './closePassages.json';

/**
 * LES PETITS CORPS AU PLUS PRÈS, CONTRE HORIZONS (2026-12-31). La validation à 48 dates ne tombe jamais sur un périhélie : elle annonçait
 * 0,6 km pour Lovejoy, que la scène plaçait à 10 millions de km de sa place au ras du Soleil, et quelques km pour Phaéton, déjà en ligne,
 * qui en était à 345 000 km. Ce que ce test garde : le choix de l'interpolation là où est le corps (`isFastHere`), et les fichiers
 * d'approche (`approach: true`) de ceux qui frôlent une planète.
 */
const KM_PER_AU = 149_597_870.7;
const service = horizonsServiceFromDisk();
const loaded = (service as unknown as { bodies: Map<string, unknown> }).bodies;

function dateOfTdb(tdbJd: number): Date {
  const utc = new Date((tdbJd - 2_440_587.5) * 864e5);
  return new Date(utc.getTime() - (jdTdbFromDate(utc) - tdbJd) * 864e5);
}

/** L'écart le plus grand, en part de la distance à l'astre frôlé. */
function worstShare({ body, around, reference }: (typeof passages)[number]) {
  return Math.max(
    ...reference.map(({ tdbJd, km: [x, y, z] }) => {
      const date = dateOfTdb(tdbJd);
      const served = service.getHeliocentricAU(body, date)!;
      if (around !== 'sun') served.sub(service.getCentreAU(around, date)!);
      const truth = eclipticToScene(
        x / KM_PER_AU,
        y / KM_PER_AU,
        z / KM_PER_AU
      );
      return served.distanceTo(truth) / truth.length();
    })
  );
}

describe('petits corps au plus près du Soleil ou d’une planète', () => {
  it.each(passages.map((p) => [p.body, p.around, p] as const))(
    '%s près de : %s',
    (_body, _around, passage) => {
      expect(worstShare(passage)).toBeLessThan(5e-4);
    }
  );

  it('chaque fichier d’approche a son passage ici, ou celui d’Apophis (flybyAccuracy)', () => {
    const approaches = Object.values(
      horizonsManifest.bodies as Record<
        string,
        { approach?: boolean; segmentOf?: string }
      >
    ).flatMap((b) => (b.approach ? [b.segmentOf] : []));
    const measured = passages
      .filter(({ around }) => around !== 'sun')
      .map(({ body }) => body);
    expect(new Set(approaches)).toEqual(new Set([...measured, 'apophis']));
  });

  it('sans ses fichiers d’approche, chacun s’écarte (la garde mord)', () => {
    for (const passage of passages) {
      if (passage.around === 'sun') continue;
      const kept = [...loaded].filter(
        ([key]) =>
          key.startsWith(`${passage.body}-`) &&
          (horizonsManifest.bodies as Record<string, { segmentOf?: string }>)[
            key
          ]?.segmentOf === passage.body
      );
      expect(kept.length, passage.body).toBeGreaterThan(0);
      for (const [key] of kept) loaded.delete(key);
      try {
        const share = passage.reference.map((r) => {
          const served = service.getHeliocentricAU(
            passage.body,
            dateOfTdb(r.tdbJd)
          );
          return served ? worstShare({ ...passage, reference: [r] }) : 1;
        });
        expect(Math.max(...share), passage.body).toBeGreaterThan(5e-4);
      } finally {
        for (const [key, body] of kept) loaded.set(key, body);
      }
    }
  });
});
