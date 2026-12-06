import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cardEn } from '@/i18n/dict-card-en';
import { transitTime, buildEphemeris } from '@/core/transitEphemeris';
import {
  analyse,
  predictionResidual,
  // @ts-expect-error module .mjs sans déclaration de types
} from '../../scripts/validate-transit-ephemerides.mjs';

/**
 * La statistique que le panneau annonce (« 7 à 10 % ») est celle du résumé que le script de validation écrit ; les
 * formules du script sont celles de `core/transitEphemeris`.
 */
const summary = JSON.parse(
  readFileSync(join(process.cwd(), 'src/config/transitValidation.json'), 'utf8')
) as {
  pairs: number;
  beyond3Sigma: { independentPercent: number; boundPercent: number };
  assumptions: string[];
};

describe('validation croisée des éphémérides de transit', () => {
  it('le script et le module de calcul donnent les mêmes incertitudes', () => {
    const a = { p: 3.5247499, pe: 3e-7, t: 2455015.49844, te: 1.2e-4 };
    const b = { p: 3.52474955, pe: 3.2e-7, t: 2455420.84456, te: 1.6e-4 };
    const r = predictionResidual(a, b);
    const e = buildEphemeris({
      t0: { value: a.t, errUpper: a.te, errLower: -a.te },
      t0Ref: 1,
      frame: 'BJD-TDB',
      period: { value: a.p, errUpper: a.pe, errLower: -a.pe },
      periodRef: 1,
    });
    if (!e.ok) throw new Error('refus');
    const tt = transitTime(e.ephemeris, r.n);
    expect(r.sigmaBound).toBeCloseTo(tt.sigmaBoundDays! + b.te, 12);
    expect(r.sigmaIndependent).toBeCloseTo(
      Math.hypot(tt.sigmaIndependentDays!, b.te),
      12
    );
  });

  it('une paire fabriquée : un écart nul donne un résidu nul, et l’analyse compte les paires', () => {
    const csv = [
      'pl_name,default_flag,pl_refname,pl_orbper,pl_orbpererr1,pl_orbpererr2,pl_tranmid,pl_tranmiderr1,pl_tranmiderr2',
      '"X b",1,"<a href=u>A</a>",2,1e-6,-1e-6,2460000,1e-4,-1e-4',
      '"X b",0,"<a href=u>B</a>",2,1e-6,-1e-6,2460100,1e-4,-1e-4',
    ].join('\n');
    const s = analyse(csv);
    expect(s.pairs).toBe(2);
    expect(s.independent.within1).toBe(100);
  });

  it('le résumé livré annonce ses hypothèses et ce que le panneau dit (7 à 10 %)', () => {
    expect(summary.pairs).toBeGreaterThan(5000);
    expect(summary.assumptions.join(' ')).toContain('BJD_TDB');
    expect(Math.round(summary.beyond3Sigma.boundPercent)).toBe(7);
    expect(Math.round(summary.beyond3Sigma.independentPercent)).toBe(10);
    expect(cardEn['tr.uncNote']).toContain('7 to 10 %');
  });
});
