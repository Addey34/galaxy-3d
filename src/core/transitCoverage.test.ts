import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { SystemPlanetRow, SystemsFile } from './exoplanetSystems';
import {
  buildEphemeris,
  ephemerisStatus,
  transitModel,
  type EphemerisInput,
} from './transitEphemeris';

/**
 * La couverture annoncée (ARCHITECTURE § « Transit et phase des planètes ») est celle de `buildEphemeris` sur les
 * fichiers LIVRÉS, planète par planète : une seule fonction décide, le même compte sert la documentation et le test.
 */
const DIR = join(process.cwd(), 'public/assets/sky/systems');
const files = readdirSync(DIR)
  .sort()
  .map((f) => JSON.parse(readFileSync(join(DIR, f), 'utf8')) as SystemsFile);

function coverage() {
  const c = {
    planets: 0,
    withT0: 0,
    transiting: 0,
    propagable: 0,
    nominal: 0,
    refused: { noPeriod: 0, noFrame: 0, mixedReferences: 0, noT0: 0 },
    conjunction: 0,
    model: 0,
  };
  for (const b of files)
    for (const s of b.systems)
      for (const p of s[s.length - 1] as SystemPlanetRow[]) {
        c.planets++;
        const t = p[18];
        if (!t) continue;
        if (t.tr) c.transiting++;
        if (
          transitModel({
            ratio: t.rr ? t.rr[0] : null,
            depthPercent: t.de ? t.de[0] : null,
            durationHours: t.du ? t.du[0] : null,
            impact: t.b ? t.b[0] : null,
          })
        )
          c.model++;
        if (!t.t0) continue;
        c.withT0++;
        const input: EphemerisInput = {
          t0: { value: t.t0[0], errUpper: t.t0[1], errLower: t.t0[2] },
          t0Ref: t.t0[3],
          frame: t.fr,
          period:
            p[1] === null
              ? null
              : { value: p[1], errUpper: t.pe[0], errLower: t.pe[1] },
          periodRef: t.pr,
          transiting: t.tr === 1,
        };
        const r = buildEphemeris(input);
        const st = ephemerisStatus(r);
        if (st === 'propagable') c.propagable++;
        else if (st === 'nominal') c.nominal++;
        else if (!r.ok) c.refused[r.reason]++;
        if (r.ok && !r.ephemeris.transiting) c.conjunction++;
      }
  return c;
}

describe('couverture réelle des éphémérides de transit', () => {
  it('compte ce que buildEphemeris fait de chaque planète livrée (instantané du 2026-12-06)', () => {
    const c = coverage();
    expect(c.planets).toBe(6476);
    expect(c.withT0).toBe(5169);
    // Chaque planète à T0 est dans UN état : propagable, nominal ou refusée.
    expect(
      c.propagable +
        c.nominal +
        c.refused.noPeriod +
        c.refused.noFrame +
        c.refused.mixedReferences +
        c.refused.noT0
    ).toBe(c.withT0);
    expect(c.propagable).toBe(4270);
    expect(c.nominal).toBe(71);
    expect(c.refused).toEqual({
      noPeriod: 0,
      noFrame: 49,
      mixedReferences: 779,
      noT0: 0,
    });
    expect(c.conjunction).toBe(176);
    expect(c.transiting).toBe(4831);
    expect(c.model).toBe(4723);
  });
});
