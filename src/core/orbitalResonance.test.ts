import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { bucketOf } from './exoplanetSystems';
import { nearestResonance, resonanceChain } from './orbitalResonance';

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

  it('TRAPPIST-1 : la chaîne publiée 8:5, 5:3, 3:2, 3:2, 4:3, 3:2 (Luger et al. 2017)', () => {
    const chain = resonanceChain(planetsOf('TRAPPIST-1'));
    expect(chain.map((c) => `${c.p}:${c.q}`)).toEqual([
      '8:5',
      '5:3',
      '3:2',
      '3:2',
      '4:3',
      '3:2',
    ]);
    expect(chain[0]!.inner).toBe('TRAPPIST-1 b');
  });

  it('ignore une période absente sans relier ses voisines comme si elles se touchaient', () => {
    const chain = resonanceChain([
      { name: 'a', periodDays: 1 },
      { name: 'x', periodDays: null },
      { name: 'b', periodDays: 1.5 },
    ]);
    expect(chain).toHaveLength(1);
    expect(chain[0]).toMatchObject({ inner: 'a', outer: 'b', p: 3, q: 2 });
  });
});
