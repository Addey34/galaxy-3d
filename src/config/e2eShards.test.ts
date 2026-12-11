import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  assignShards,
  e2eSpecFiles,
  readDurations,
  unmeasuredFiles,
} from '../../scripts/e2e-shard.mjs';
import {
  cpuFactors,
  fileSeconds,
  isMeasurableJob,
  normalisedSeconds,
  refreshOnly,
  staleEntries,
} from '../../scripts/e2e-durations.mjs';
import {
  E2E_ENVELOPE_MINUTES,
  E2E_WARN_FRACTION,
} from '../../scripts/check-ci-health.mjs';

/**
 * LA RÉPARTITION DES FICHIERS e2e SUR LES MACHINES DE LA CI (2026-10-13) : `scripts/e2e-shard.mjs`
 * la calcule depuis les durées MESURÉES (`e2e/durations.json`), `ci.yml` l'appelle. Ce qui doit
 * tenir, et que rien d'autre ne vérifierait avant une fusion (le job e2e ne tourne que sur main) :
 * chaque fichier tourne une fois et une seule, et aucune machine ne s'approche du seuil d'alerte.
 */
const ROOT = resolve(import.meta.dirname, '../..');
const CI_YML = readFileSync(resolve(ROOT, '.github/workflows/ci.yml'), 'utf-8');

describe('the e2e files, spread over the CI machines', () => {
  const matrix = /shard: \[([\d, ]+)\]/.exec(CI_YML);
  const call = /scripts\/e2e-shard\.mjs \$\{\{ matrix\.shard \}\} (\d+)/.exec(
    CI_YML
  );

  it('is what ci.yml runs, for as many machines as its matrix has', () => {
    expect(matrix, 'matrice des shards').toBeTruthy();
    expect(call, 'appel de scripts/e2e-shard.mjs dans ci.yml').toBeTruthy();
    const machines = matrix![1]!.split(',').length;
    expect(Number(call![1])).toBe(machines);
    // Plus de `--shard` de Playwright, qui coupait par NOMBRE de tests.
    expect(CI_YML).not.toMatch(/playwright test --shard/);
  });

  const files = e2eSpecFiles(ROOT);
  const durations = readDurations();
  const shards = assignShards(files, durations.seconds, Number(call![1]));

  it('runs every spec file exactly once, and no machine is idle', () => {
    const placed = shards.flatMap((s) => s.files).sort();
    expect(placed).toEqual(files);
    for (const shard of shards) expect(shard.files.length).toBeGreaterThan(0);
  });

  it('has a recorded duration for EVERY spec, measured or estimated (a new spec is weighed, never guessed)', () => {
    // #572 : `satelliteTracking` pesait 384 s et la médiane en donnait ~140 ; la machine 3/11 a fini à 27,7 min.
    // Un spec neuf s'inscrit avec `pnpm e2e:durations --estimate e2e/x.spec.ts=<secondes>` (repère : 60 s par
    // scénario), puis se mesure au premier run (`pnpm e2e:durations --run <id>`, ou `--check` pour voir l'écart).
    expect(
      unmeasuredFiles(files, durations.seconds),
      'specs sans durée dans e2e/durations.json'
    ).toEqual([]);
    for (const file of durations.estimated ?? [])
      expect(files, `${file} estimé mais absent`).toContain(file);
  });

  it('measures no file that no longer exists', () => {
    for (const file of Object.keys(durations.seconds))
      expect(files, `${file} mesuré mais absent`).toContain(file);
  });

  it('keeps every machine well under the alert threshold, on the reference CPU', () => {
    const worst = Math.max(...shards.map((s) => s.seconds)) / 60;
    expect(worst).toBeLessThan(E2E_ENVELOPE_MINUTES * E2E_WARN_FRACTION);
  });
});

describe('assignShards', () => {
  it('puts the longest file first on the least loaded machine', () => {
    const shards = assignShards(
      ['a', 'b', 'c', 'd'],
      { a: 10, b: 9, c: 2, d: 1 },
      2
    );
    expect(shards.map((s) => s.files)).toEqual([
      ['a', 'd'],
      ['b', 'c'],
    ]);
    expect(shards.map((s) => s.seconds)).toEqual([11, 11]);
  });

  it('takes back from the busiest machine what the greedy placement left on it', () => {
    // Le plus long d'abord donne 5+3+3 = 11 contre 4+3 = 7 ; le meilleur partage est 9 contre 9.
    const seconds = { a: 5, b: 4, c: 3, d: 3, e: 3 };
    const shards = assignShards(Object.keys(seconds), seconds, 2);
    expect(Math.max(...shards.map((s) => s.seconds))).toBe(9);
    expect(shards.flatMap((s) => s.files).sort()).toEqual(Object.keys(seconds));
    for (const shard of shards)
      expect(shard.seconds).toBe(
        shard.files.reduce(
          (sum, f) => sum + seconds[f as keyof typeof seconds],
          0
        )
      );
  });

  it('weighs an unmeasured file at the median, so a new spec breaks nothing', () => {
    const shards = assignShards(
      ['a', 'b', 'c', 'new'],
      { a: 1, b: 5, c: 9 },
      2
    );
    expect(shards.flatMap((s) => s.files).sort()).toEqual([
      'a',
      'b',
      'c',
      'new',
    ]);
    expect(shards.reduce((sum, s) => sum + s.seconds, 0)).toBe(1 + 5 + 9 + 5);
  });
});

describe('stale distribution, read from a CI run', () => {
  it('names the specs with no record, those on an estimate, and those that moved by more than half and 60 s', () => {
    const stale = staleEntries(
      { new: 384, est: 200, same: 100, slow: 400, small: 40 },
      { est: 60, same: 110, slow: 150, small: 10 },
      ['est']
    );
    expect(stale.unmeasured.map((e) => e.file)).toEqual(['new']);
    expect(stale.estimated.map((e) => e.file)).toEqual(['est']);
    // Une petite dérive, ou un petit fichier qui triple de quelques secondes, n'est pas une alerte.
    expect(stale.moved.map((e) => e.file)).toEqual(['slow']);
  });
});

describe('a targeted re-read (--only)', () => {
  const recorded = {
    runs: [1],
    cpuFactors: { 'AMD EPYC 7763': 1, 'AMD EPYC 9V45': 0.5 },
    seconds: { a: 100, b: 200, c: 300 },
    estimated: ['b', 'c'],
  };

  it('takes the longest normalised value of the named files and keeps everything else', () => {
    const doc = refreshOnly(
      recorded,
      [
        { file: 'b', cpu: 'AMD EPYC 7763', seconds: 150 },
        { file: 'b', cpu: 'AMD EPYC 9V45', seconds: 90 },
        { file: 'a', cpu: 'AMD EPYC 7763', seconds: 999 },
      ],
      ['b'],
      ['2']
    );
    expect(doc.seconds).toEqual({ a: 100, b: 180, c: 300 });
    expect(doc.estimated).toEqual(['c']);
    expect(doc.runs).toEqual([1, 2]);
    expect(doc.cpuFactors).toEqual(recorded.cpuFactors);
  });

  it('refuses a file the runs never saw, and a processor without a recorded factor', () => {
    expect(() => refreshOnly(recorded, [], ['a'], ['2'])).toThrow(/a/);
    expect(() =>
      refreshOnly(
        recorded,
        [{ file: 'a', cpu: 'Xeon(R) 6973P-C', seconds: 10 }],
        ['a'],
        ['2']
      )
    ).toThrow(/6973P/);
  });
});

describe('e2e durations, read from CI logs', () => {
  it('reads seconds and minutes, retries included', () => {
    const lines = [
      '  ✓   1 [chromium] › e2e/titan.spec.ts:22:1 › Planetary moons (2.5m)',
      '  ✘  28 [chromium] › e2e/discovery.spec.ts:275:1 › Vénus (2.0m)',
      '  ✓  29 [chromium] › e2e/discovery.spec.ts:275:1 › Vénus (retry #1) (30.5s)',
      '  ✓  30 [chromium] › e2e/a.spec.ts:1:1 › quick (850ms)',
      'not a test line (12s)',
    ];
    expect(fileSeconds(lines)).toEqual({
      'e2e/titan.spec.ts': 150,
      'e2e/discovery.spec.ts': 150.5,
      'e2e/a.spec.ts': 0.85,
    });
  });

  it('ne lit que les jobs de shard réussis : un job rouge, annulé ou ignoré gonflerait les durées', () => {
    expect(isMeasurableJob({ shard: 1, conclusion: 'success' })).toBe(true);
    for (const conclusion of [
      'failure',
      'cancelled',
      'skipped',
      'timed_out',
      null,
    ])
      expect(isMeasurableJob({ shard: 1, conclusion })).toBe(false);
    expect(isMeasurableJob({ shard: null, conclusion: 'success' })).toBe(false);
  });

  it('fits one factor per CPU from files seen on two of them, against the reference', () => {
    const observations = [
      { file: 'x', cpu: 'AMD EPYC 7763', seconds: 100 },
      { file: 'x', cpu: 'AMD EPYC 9V45', seconds: 64 },
      { file: 'y', cpu: 'AMD EPYC 7763', seconds: 50 },
      { file: 'y', cpu: 'AMD EPYC 9V45', seconds: 32 },
      { file: 'z', cpu: 'AMD EPYC 9V45', seconds: 32 },
    ];
    const factors = cpuFactors(observations);
    expect(factors['AMD EPYC 7763']).toBe(1);
    expect(factors['AMD EPYC 9V45']).toBeCloseTo(0.64, 3);
    // Ramené au 7763 : 32 s sur un 9V45 en valent 50.
    expect(normalisedSeconds(observations, factors).z).toBe(50);
  });

  it('attribue les tests hébergés par un fichier d’aides au spec qui les lance', () => {
    const seconds = fileSeconds([
      '  ✓   5 [chromium] › e2e/tourPlayerSupport.ts:156:7 › every tour of the registry (even positions) › eclipse runs and can be closed (40.2s)',
      '  ✓   6 [chromium] › e2e/tourPlayerSupport.ts:156:7 › every tour of the registry (odd positions) › seasons runs and can be closed (26.4s)',
    ]);
    expect(seconds['e2e/tourRegistryEven.spec.ts']).toBeCloseTo(40.2);
    expect(seconds['e2e/tourRegistryOdd.spec.ts']).toBeCloseTo(26.4);
    expect(seconds['e2e/tourPlayerSupport.ts']).toBeUndefined();
  });

  it('rend à chaque fichier les tests de la Terre qu’un run antérieur à la scission imprimait ensemble', () => {
    // Les titres des specs d'aujourd'hui, imprimés sous l'ANCIEN fichier comme le faisait la CI d'avant.
    const parts = [
      'e2e/surfaceImageryEarth.spec.ts',
      'e2e/surfaceImageryEarthSentinel.spec.ts',
      'e2e/surfaceImageryEarthViirs.spec.ts',
    ];
    for (const part of parts) {
      const titles = [
        ...readFileSync(resolve(ROOT, part), 'utf-8').matchAll(
          /^test\((?:\r?\n)?\s*'([^']+)'/gm
        ),
      ].map((m) => m[1]!);
      expect(titles.length, part).toBeGreaterThan(0);
      for (const title of titles)
        expect(
          fileSeconds([
            `  ✓   1 [chromium] › ${parts[0]}:1:1 › ${title} (1.0s)`,
          ]),
          title
        ).toEqual({ [part]: 1 });
    }
  });
});
