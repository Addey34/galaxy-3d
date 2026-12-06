import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bucketOf } from './exoplanetSystems';
import {
  chanceOfCloseMatch,
  nearestResonance,
  resonanceChain,
} from './orbitalResonance';

function planetsOf(host: string) {
  const file = JSON.parse(
    readFileSync(
      `public/assets/sky/systems/${String(bucketOf(host)).padStart(2, '0')}.json`,
      'utf8'
    )
  ) as { systems: [string, ...unknown[]][] };
  const row = file.systems.find((s) => s[0] === host)!;
  const planets = row[row.length - 1] as [string, number | null][];
  return planets.map((p) => ({ name: p[0], periodDays: p[1] }));
}

describe('orbitalResonance', () => {
  it('reconnaît les rapports simples et refuse les autres', () => {
    expect(nearestResonance(1.5)).toMatchObject({ p: 3, q: 2 });
    expect(nearestResonance(2.001)).toMatchObject({ p: 2, q: 1 });
    expect(nearestResonance(1.9).p).toBeNull();
    expect(nearestResonance(0.9).p).toBeNull();
    expect(nearestResonance(NaN).p).toBeNull();
  });

  it('TRAPPIST-1 : cinq des six rapports sont signalés à 1 %, le sixième (h/g, 1,3 % de 3:2) montre son rapport sans fraction', () => {
    const chain = resonanceChain(planetsOf('TRAPPIST-1'));
    expect(chain.map((c) => (c.p === null ? '-' : `${c.p}:${c.q}`))).toEqual([
      '8:5',
      '5:3',
      '3:2',
      '3:2',
      '4:3',
      '-',
    ]);
    expect(chain[5]!.ratio).toBeGreaterThan(1.5);
    expect(chain[0]!.inner).toBe('TRAPPIST-1 b');
  });

  it('une période absente : aucune chaîne (on ne sait pas qui est voisin de qui)', () => {
    expect(
      resonanceChain([
        { name: 'a', periodDays: 1 },
        { name: 'x', periodDays: null },
        { name: 'b', periodDays: 1.5 },
      ])
    ).toEqual([]);
    expect(resonanceChain([{ name: 'a', periodDays: 1 }])).toEqual([]);
  });

  it('le taux de fausses alarmes est calculé : 2 % (p <= 8) donne environ 41 %, 1 % environ 21 %', () => {
    expect(chanceOfCloseMatch(0.02)).toBeGreaterThan(0.38);
    expect(chanceOfCloseMatch(0.02)).toBeLessThan(0.44);
    expect(chanceOfCloseMatch(0.01)).toBeGreaterThan(0.19);
    expect(chanceOfCloseMatch(0.01)).toBeLessThan(0.24);
    expect(chanceOfCloseMatch(0.01)).toBeLessThan(chanceOfCloseMatch(0.02));
  });
});
