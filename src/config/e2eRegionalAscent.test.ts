import { describe, expect, it } from 'vitest';
import { judgeAscent, type AscentStep } from '../../e2e/ascentJudge';

/**
 * LE VERDICT D'UNE REMONTÉE (GAL-MISSION-EXPLORATION-002) : le jugement que les scénarios des régions cuites portent
 * sur leurs lectures à l'arrêt. Falsifié ici sur des suites écrites à la main, y compris celle qui rendait le
 * scénario aveugle (la base jamais vue).
 */
const step = (over: Partial<AscentStep>): AscentStep => ({
  visible: true,
  regional: false,
  hasCredit: true,
  level: 7,
  regionRequests: 10,
  ...over,
});
const regional = (requests = 10) =>
  step({ regional: true, level: 12, regionRequests: requests });
const hidden = (requests = 10) =>
  step({
    visible: false,
    hasCredit: false,
    level: null,
    regionRequests: requests,
  });

describe('le verdict d’une remontée', () => {
  it('région, base, puis surface quittée : la base a repris, plus aucune requête régionale', () => {
    const v = judgeAscent([
      regional(),
      regional(),
      step({}),
      step({}),
      hidden(),
    ]);
    expect(v).toEqual({
      baseResumedAt: 2,
      regionalAfterBase: false,
      requestsAfterBase: 0,
      endedHidden: true,
    });
  });

  it('la base jamais vue (région puis caché) n’est PAS un succès : c’est l’état qui rendait le sondage aveugle', () => {
    const v = judgeAscent([regional(), regional(), hidden()]);
    expect(v.baseResumedAt).toBeNull();
    expect(v.endedHidden).toBe(true);
  });

  it('une région annoncée de nouveau après la base est relevée', () => {
    const v = judgeAscent([regional(), step({}), regional(), hidden()]);
    expect(v.baseResumedAt).toBe(1);
    expect(v.regionalAfterBase).toBe(true);
  });

  it('une requête régionale partie après la reprise de la base est comptée', () => {
    const v = judgeAscent([
      regional(10),
      step({ regionRequests: 10 }),
      step({ regionRequests: 14 }),
      hidden(14),
    ]);
    expect(v.requestsAfterBase).toBe(4);
  });

  it('un bandeau visible sans crédit ne vaut pas reprise de la base', () => {
    const v = judgeAscent([regional(), step({ hasCredit: false }), hidden()]);
    expect(v.baseResumedAt).toBeNull();
  });
});
