import { describe, expect, it } from 'vitest';

import {
  STALE_CONFIRMED_FAILURES,
  STALE_CROSS_GRID_MAX_MS,
  classifyMissingLeaf,
  keepStaleUnderMissing,
} from './staleCoverage';

describe('l’ancien sol sous une feuille absente', () => {
  it('distingue latence, échec transitoire et absence avérée', () => {
    expect(classifyMissingLeaf(undefined)).toBe('latency');
    expect(classifyMissingLeaf({ failures: 1, confirmed: false })).toBe(
      'transient'
    );
    expect(
      classifyMissingLeaf({
        failures: STALE_CONFIRMED_FAILURES,
        confirmed: false,
      })
    ).toBe('absent');
    expect(classifyMissingLeaf({ failures: 1, confirmed: true })).toBe(
      'absent'
    );
  });

  it('garde sous une latence, à n’importe quel âge avant la borne', () => {
    for (const sinceSwapMs of [0, 2_500, 10_000, STALE_CROSS_GRID_MAX_MS - 1])
      expect(keepStaleUnderMissing({ failure: undefined, sinceSwapMs })).toBe(
        true
      );
  });

  it('garde sous un échec transitoire, jette sous une absence avérée', () => {
    expect(
      keepStaleUnderMissing({
        failure: { failures: 1, confirmed: false },
        sinceSwapMs: 5_000,
      })
    ).toBe(true);
    expect(
      keepStaleUnderMissing({
        failure: { failures: 1, confirmed: true },
        sinceSwapMs: 0,
      })
    ).toBe(false);
  });

  it('la borne dure jette même sous une latence', () => {
    expect(
      keepStaleUnderMissing({
        failure: undefined,
        sinceSwapMs: STALE_CROSS_GRID_MAX_MS,
      })
    ).toBe(false);
  });
});

describe('un silence répété n’est pas une absence', () => {
  it('reste un échec passager, quel que soit son nombre ; un refus net compte toujours', () => {
    const silent = { failures: 5, confirmed: false, silences: 5 };
    expect(classifyMissingLeaf(silent)).toBe('transient');
    expect(classifyMissingLeaf({ ...silent, failures: 6 })).toBe('transient');
    expect(classifyMissingLeaf({ ...silent, failures: 7 })).toBe('absent');
    expect(classifyMissingLeaf({ ...silent, confirmed: true })).toBe('absent');
  });
});
