import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  ENVELOPE_MINUTES,
  WARN_FRACTION,
  decide,
  normalizeSpecPath,
  requiredJobs,
  summarizeShard,
  validateSummary,
} from '../../scripts/lib/release-gate.mjs';
import * as envelope from '../../scripts/lib/envelope.mjs';
import {
  INTENTIONAL_SKIP_FILES,
  ENVELOPE_BLOCK_MINUTES,
} from '../../scripts/lib/release-policy.mjs';
import {
  describeBuild,
  hashTree,
  mismatches,
} from '../../scripts/verify-build-provenance.mjs';
import { readSummaries } from '../../scripts/check-release-gate.mjs';
import {
  E2E_ENVELOPE_MINUTES,
  E2E_TEST_STEP,
  E2E_WARN_FRACTION,
} from '../../scripts/check-ci-health.mjs';

/**
 * LA DÉCISION DE PUBLICATION (GAL-RELEASE-RELIABILITY-001, axe D, corrigée après la revue CTO) : chemins de succès
 * ET d'échec, sans aucun déploiement. Un échec de qualification, une preuve obligatoire absente ou un build qui
 * n'est pas celui qualifié ne doivent JAMAIS conduire à une publication ; chaque cas ci-dessous est un de ces chemins.
 */
const SHA = 'a'.repeat(40);
const TOTAL = 4;
const PLAN = [
  ['e2e/a.spec.ts'],
  ['e2e/b.spec.ts'],
  ['e2e/c.spec.ts'],
  ['e2e/d.spec.ts'],
];
const counts = (expected: number) => ({
  expected,
  unexpected: 0,
  flaky: 0,
  skipped: 0,
  unrun: 0,
});

function summary(shard: number, over: Record<string, unknown> = {}) {
  const file = PLAN[shard - 1][0];
  return {
    schema: 2,
    shard,
    total: TOTAL,
    sha: SHA,
    cpu: 'AMD EPYC 7763',
    covered: [file],
    skippedOnly: [],
    perFile: { [file]: counts(10) },
    expected: 10,
    unexpected: 0,
    flaky: 0,
    skipped: 0,
    unrun: 0,
    errors: 0,
    testSeconds: 800,
    stepSeconds: 900,
    ...over,
  };
}
const healthy = () => [1, 2, 3, 4].map((n) => summary(n));
const ctx = { sha: SHA, total: TOTAL, plan: PLAN };

/** Un rapport Playwright minimal, à la forme réelle (`suites` > `specs` > `tests` > `results`). */
function test(status: string, over: Record<string, unknown> = {}) {
  return {
    status,
    expectedStatus: status === 'skipped' ? 'skipped' : 'passed',
    results: status === 'skipped' ? [] : [{ status: 'passed' }],
    ...over,
  };
}
function report(
  files: Record<string, ReturnType<typeof test>[]>,
  stats: Record<string, number>
) {
  return {
    errors: [],
    stats: { duration: 90_000, ...stats },
    suites: Object.entries(files).map(([file, tests]) => ({
      file,
      specs: tests.map((t, i) => ({ title: `t${i}`, file, tests: [t] })),
    })),
  };
}
const ctxRun = { shard: 3, total: 16, sha: SHA, cpu: 'cpu', stepSeconds: 120 };

describe('release gate: the decision', () => {
  it('authorises a complete, green, retry-free run', () => {
    const v = decide(healthy(), ctx);
    expect(v.publish).toBe(true);
    expect(v.blockers).toEqual([]);
    expect(v.warnings).toEqual([]);
  });

  it('refuses when a shard summary is missing (a missing measure is not a healthy one)', () => {
    const v = decide(healthy().slice(0, 3), ctx);
    expect(v.publish).toBe(false);
    expect(v.blockers.join()).toContain('shard 4/4 : résumé absent');
  });

  it('refuses an unreadable, an invalid and an inconsistent summary', () => {
    expect(
      decide(
        [{ invalid: 'x.json (Unexpected token)' }, ...healthy().slice(1)],
        ctx
      ).blockers.join()
    ).toContain('illisible');
    const broken: Record<string, unknown>[] = [
      { expected: -1 },
      { expected: 1.5 },
      { stepSeconds: null },
      { stepSeconds: Number.NaN },
      { stepSeconds: 0 },
      { stepSeconds: 7 * 3600 },
      { testSeconds: -3 },
      { sha: 'nope' },
      { schema: 1 },
      { covered: ['e2e/a.spec.ts', 'e2e/a.spec.ts'] },
      { perFile: { 'e2e/a.spec.ts': counts(9) } },
      { unrun: 'x' },
    ];
    for (const over of broken) {
      const v = decide([summary(1, over), ...healthy().slice(1)], ctx);
      expect(v.publish, JSON.stringify(over)).toBe(false);
      expect(v.blockers.join(), JSON.stringify(over)).toMatch(
        /invalide|absent/
      );
    }
    expect(validateSummary(summary(1))).toEqual([]);
    expect(validateSummary(null)).not.toEqual([]);
  });

  it('refuses a red test, a test that did not run, and a test green only on retry', () => {
    expect(
      decide(
        [
          ...healthy().slice(0, 3),
          summary(4, {
            expected: 9,
            unexpected: 1,
            perFile: { 'e2e/d.spec.ts': { ...counts(9), unexpected: 1 } },
          }),
        ],
        ctx
      ).publish
    ).toBe(false);
    const flaky = summary(1, {
      expected: 8,
      flaky: 2,
      perFile: { 'e2e/a.spec.ts': { ...counts(8), flaky: 2 } },
    });
    const v = decide([flaky, ...healthy().slice(1)], ctx);
    expect(v.publish).toBe(false);
    expect(v.blockers.join()).toContain('seulement au réessai');
    const unrun = summary(1, {
      expected: 9,
      unrun: 1,
      perFile: { 'e2e/a.spec.ts': { ...counts(9), unrun: 1 } },
    });
    expect(
      decide([unrun, ...healthy().slice(1)], ctx).blockers.join()
    ).toContain('non joué');
    expect(
      decide([summary(1, { errors: 1 }), ...healthy().slice(1)], ctx).publish
    ).toBe(false);
  });

  it('refuses a summary of another commit, a duplicate and a wrong matrix', () => {
    expect(
      decide([summary(1, { sha: 'b'.repeat(40) }), ...healthy().slice(1)], ctx)
        .publish
    ).toBe(false);
    expect(decide([...healthy(), summary(2)], ctx).blockers.join()).toContain(
      'en double'
    );
    expect(
      decide([summary(1, { total: 8 }), ...healthy().slice(1)], ctx).publish
    ).toBe(false);
  });

  it('judges coverage on what ran, not on what was planned', () => {
    // Un fichier du plan sans aucun test joué.
    const none = summary(1, {
      covered: [],
      expected: 0,
      perFile: {},
    });
    expect(
      decide([none, ...healthy().slice(1)], ctx).blockers.join()
    ).toContain('aucun test');
    // Un fichier du plan entièrement ignoré, sans raison déclarée : absence de couverture, pas un ignoré voulu.
    const skipped = summary(1, {
      covered: [],
      skippedOnly: ['e2e/a.spec.ts'],
      expected: 0,
      skipped: 3,
      perFile: { 'e2e/a.spec.ts': { ...counts(0), skipped: 3 } },
    });
    const v = decide([skipped, ...healthy().slice(1)], ctx);
    expect(v.publish).toBe(false);
    expect(v.blockers.join()).toContain(
      'entièrement ignoré sans raison déclarée'
    );
    // Un fichier joué hors plan (la liste nominale ne prouve rien : seul le rapport compte).
    const extra = summary(1, {
      covered: ['e2e/a.spec.ts', 'e2e/zzz.spec.ts'],
      perFile: { 'e2e/a.spec.ts': counts(5), 'e2e/zzz.spec.ts': counts(5) },
    });
    expect(
      decide([extra, ...healthy().slice(1)], ctx).blockers.join()
    ).toContain('hors du plan');
    // Des tests ignorés AU MILIEU d'un fichier qui joue le reste ne sont pas une absence.
    const partial = summary(1, {
      skipped: 2,
      perFile: { 'e2e/a.spec.ts': { ...counts(10), skipped: 2 } },
    });
    expect(decide([partial, ...healthy().slice(1)], ctx).publish).toBe(true);
    expect(Object.keys(INTENTIONAL_SKIP_FILES)).toEqual([]);
  });

  it('warns above 24 min, and blocks at the guard rail and at the PROPOSED 27 min', () => {
    const at = (minutes: number) =>
      decide(
        [summary(1, { stepSeconds: minutes * 60 }), ...healthy().slice(1)],
        ctx
      );
    const warned = at(ENVELOPE_MINUTES * WARN_FRACTION + 0.4);
    expect(warned.publish).toBe(true);
    expect(warned.warnings.join()).toContain("seuil d'alerte");
    expect(warned.warnings.join()).toContain('pas une autorisation permanente');
    const proposed = at(ENVELOPE_BLOCK_MINUTES + 0.1);
    expect(proposed.publish).toBe(false);
    expect(proposed.blockers.join()).toContain('APPROUVÉE');
    expect(at(ENVELOPE_MINUTES).blockers.join()).toContain('garde-fou');
    expect(at(ENVELOPE_BLOCK_MINUTES - 0.5).publish).toBe(true);
  });

  it('refuses unless EVERY required job succeeded (failure, cancelled, skipped, absent)', () => {
    const ok = {
      verify: 'success',
      pages: 'success',
      secrets: 'success',
      e2e: 'success',
      tree: 'abc',
      pagesTree: 'abc',
    };
    expect(requiredJobs(ok)).toEqual([]);
    for (const key of ['verify', 'pages', 'secrets', 'e2e'] as const)
      for (const result of ['failure', 'cancelled', 'skipped', '', undefined])
        expect(
          requiredJobs({ ...ok, [key]: result }),
          `${key}=${String(result)}`
        ).toHaveLength(1);
    expect(
      requiredJobs({
        ...ok,
        verify: undefined,
        pages: undefined,
        secrets: undefined,
        e2e: undefined,
      })
    ).toHaveLength(4);
    // Le dossier testé n'est pas celui à publier, ou rien ne le prouve : refus, même quand tous les jobs sont verts.
    for (const trees of [
      { pagesTree: 'abd' },
      { pagesTree: '' },
      { tree: undefined, pagesTree: undefined },
    ])
      expect(requiredJobs({ ...ok, ...trees }).join()).toContain(
        'dossier testé'
      );
  });

  it('keeps ONE envelope (same module, same step name) for ci:health and the gate', () => {
    expect(ENVELOPE_MINUTES).toBe(E2E_ENVELOPE_MINUTES);
    expect(WARN_FRACTION).toBe(E2E_WARN_FRACTION);
    expect(E2E_ENVELOPE_MINUTES).toBe(envelope.E2E_ENVELOPE_MINUTES);
    expect(E2E_TEST_STEP).toBe(envelope.E2E_TEST_STEP);
    expect(ENVELOPE_BLOCK_MINUTES).toBeGreaterThan(
      ENVELOPE_MINUTES * WARN_FRACTION
    );
    expect(ENVELOPE_BLOCK_MINUTES).toBeLessThan(ENVELOPE_MINUTES);
    // Aucun des deux lecteurs ne lit l'autre : pas de cycle.
    const root = resolve(import.meta.dirname, '../../scripts');
    const lib = readFileSync(join(root, 'lib/release-gate.mjs'), 'utf8');
    const lib2 = readFileSync(join(root, 'lib/envelope.mjs'), 'utf8');
    expect(lib).not.toMatch(/^import .*check-ci-health/m);
    expect(lib2).not.toMatch(/^import /m);
  });

  it('derives the summary from the Playwright report (files, counters, durations)', () => {
    const s = summarizeShard(
      report(
        {
          'x.spec.ts': [test('expected'), test('expected'), test('skipped')],
          'y.spec.ts': [test('flaky'), test('unexpected')],
          'z.spec.ts': [test('skipped')],
        },
        { expected: 2, unexpected: 1, flaky: 1, skipped: 2 }
      ),
      ctxRun
    );
    expect(s).toMatchObject({
      schema: 2,
      expected: 2,
      flaky: 1,
      unexpected: 1,
      skipped: 2,
      unrun: 0,
      testSeconds: 90,
      stepSeconds: 120,
    });
    expect(s.covered).toEqual(['e2e/x.spec.ts', 'e2e/y.spec.ts']);
    expect(s.skippedOnly).toEqual(['e2e/z.spec.ts']);
    expect(validateSummary(s)).toEqual([]);
    expect(normalizeSpecPath('sub\\b.spec.ts')).toBe('e2e/sub/b.spec.ts');
  });

  it('attributes tests declared by a shared helper to the spec file that loaded them', () => {
    const t = test('expected');
    const s = summarizeShard(
      {
        errors: [],
        stats: {
          duration: 1000,
          expected: 2,
          unexpected: 0,
          flaky: 0,
          skipped: 0,
        },
        suites: [
          {
            file: 'tourRegistryEven.spec.ts',
            specs: [],
            suites: [
              {
                file: 'tourPlayerSupport.ts',
                specs: [
                  { title: 'a', file: 'tourPlayerSupport.ts', tests: [t, t] },
                ],
              },
            ],
          },
        ],
      },
      ctxRun
    );
    expect(s.covered).toEqual(['e2e/tourRegistryEven.spec.ts']);
    expect(Object.keys(s.perFile)).toEqual(['e2e/tourRegistryEven.spec.ts']);
  });

  it('counts a test that has no result and was not declared skipped as NOT RUN', () => {
    const interrupted = test('skipped', {
      expectedStatus: 'passed',
      results: [],
    });
    const s = summarizeShard(
      report(
        { 'x.spec.ts': [test('expected'), interrupted] },
        { expected: 1, skipped: 1 }
      ),
      ctxRun
    );
    expect(s.unrun).toBe(1);
    expect(s.skipped).toBe(0);
  });

  it('refuses an unreadable or self-inconsistent report', () => {
    expect(() => summarizeShard({}, ctxRun)).toThrow();
    expect(() => summarizeShard({ stats: { duration: 1 } }, ctxRun)).toThrow(
      /suites/
    );
    expect(() =>
      summarizeShard(
        report({ 'x.spec.ts': [test('expected')] }, { expected: 2 }),
        ctxRun
      )
    ).toThrow(/incohérent/);
    expect(() =>
      summarizeShard(report({ 'x.spec.ts': [test('weird')] }, {}), ctxRun)
    ).toThrow(/inconnu/);
    // Durée de l'étape absente : le résumé existe mais la porte le refuse (mesure manquante).
    const noStep = summarizeShard(
      report({ 'x.spec.ts': [test('expected')] }, { expected: 1 }),
      {
        ...ctxRun,
        stepSeconds: null,
      }
    );
    expect(validateSummary(noStep).join()).toContain('durée de l');
  });

  it('reads the summaries the artifact download leaves in sub-folders, and flags a broken file', () => {
    const dir = mkdtempSync(join(tmpdir(), 'gate-'));
    for (const n of [1, 2]) {
      mkdirSync(join(dir, `shard-summary-${n}`));
      writeFileSync(
        join(dir, `shard-summary-${n}`, 'shard-summary.json'),
        JSON.stringify(summary(n))
      );
    }
    expect(
      readSummaries(dir)
        .map((s: { shard?: number }) => s.shard)
        .sort()
    ).toEqual([1, 2]);
    expect(readSummaries(join(dir, 'absent'))).toEqual([]);
    mkdirSync(join(dir, 'shard-summary-3'));
    writeFileSync(join(dir, 'shard-summary-3', 'shard-summary.json'), '{oops');
    expect(
      readSummaries(dir).some((s: { invalid?: string }) => s.invalid)
    ).toBe(true);
  });
});

describe('release gate: the published build is the qualified build, byte for byte', () => {
  function build(extra: Record<string, string> = {}) {
    const dir = mkdtempSync(join(tmpdir(), 'pages-'));
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'index.html'), '<html>a</html>');
    writeFileSync(join(dir, 'assets', 'SolarSystemApp-abc.js'), 'x');
    for (const [name, text] of Object.entries(extra)) {
      mkdirSync(join(dir, name, '..'), { recursive: true });
      writeFileSync(join(dir, name), text);
    }
    return dir;
  }
  const same = (dir: string, other: string) =>
    mismatches(describeBuild(dir, SHA), describeBuild(other, SHA));

  it('accepts the same bytes and gives the same root whatever the creation order', () => {
    const a = build({ 'm/one.txt': '1', 'm/two.txt': '2' });
    const b = build({ 'm/two.txt': '2', 'm/one.txt': '1' });
    expect(same(a, b)).toEqual([]);
    expect(hashTree(a).treeSha256).toBe(hashTree(b).treeSha256);
    expect(hashTree(a).fileCount).toBe(4);
  });

  it('refuses a modified, a missing, an extra and a renamed file ANYWHERE in the folder', () => {
    const base = build({
      'deep/dir/data.bin': 'abc',
      'public/robots.txt': 'r',
    });
    const recorded = describeBuild(base, SHA);
    const cases: Record<string, string> = {
      modified: build({ 'deep/dir/data.bin': 'abd', 'public/robots.txt': 'r' }),
      missing: build({ 'public/robots.txt': 'r' }),
      extra: build({
        'deep/dir/data.bin': 'abc',
        'public/robots.txt': 'r',
        'evil.js': 'e',
      }),
      renamed: build({ 'deep/dir/other.bin': 'abc', 'public/robots.txt': 'r' }),
    };
    for (const [name, dir] of Object.entries(cases)) {
      const bad = mismatches(recorded, describeBuild(dir, SHA));
      expect(bad.length, name).toBeGreaterThan(0);
      expect(bad.join(), name).toContain('treeSha256');
    }
    expect(
      mismatches(recorded, describeBuild(cases['modified'], SHA)).join()
    ).toContain('deep/dir/data.bin');
    expect(
      mismatches(recorded, describeBuild(cases['extra'], SHA)).join()
    ).toContain('evil.js');
  });

  it('refuses another commit, an entry swap, and a root that differs from the independent channel', () => {
    const dir = build();
    const recorded = describeBuild(dir, SHA);
    expect(
      mismatches(recorded, describeBuild(dir, 'b'.repeat(40)))
    ).toHaveLength(1);
    expect(
      mismatches(recorded, describeBuild(dir, SHA), recorded.treeSha256)
    ).toEqual([]);
    expect(
      mismatches(recorded, describeBuild(dir, SHA), 'f'.repeat(64)).join()
    ).toContain('canal indépendant');
    expect(mismatches(recorded, describeBuild(dir, SHA), '').join()).toContain(
      'canal indépendant'
    );
    expect(
      mismatches(undefined, describeBuild(dir, SHA)).length
    ).toBeGreaterThanOrEqual(3);
  });

  it('refuses a build with no application entry, no index, or a symbolic link', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pages-'));
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'index.html'), 'x');
    expect(() => describeBuild(dir, SHA)).toThrow(/SolarSystemApp/);
    const noIndex = mkdtempSync(join(tmpdir(), 'pages-'));
    mkdirSync(join(noIndex, 'assets'));
    writeFileSync(join(noIndex, 'assets', 'SolarSystemApp-q.js'), 'x');
    expect(() => describeBuild(noIndex, SHA)).toThrow(/index\.html/);
    const linked = build();
    try {
      symlinkSync(join(linked, 'index.html'), join(linked, 'alias.html'));
      expect(() => describeBuild(linked, SHA)).toThrow(/lien symbolique/);
    } catch (error) {
      // Windows sans droit de créer un lien : le cas est joué sur Linux (CI).
      if ((error as NodeJS.ErrnoException).code !== 'EPERM') throw error;
    }
  });
});

describe('ci.yml: publishing is a separate job behind the gate', () => {
  const yml = readFileSync(
    resolve(import.meta.dirname, '../../.github/workflows/ci.yml'),
    'utf8'
  );
  const job = (name: string): string => {
    const at = yml.indexOf(`\n  ${name}:`);
    expect(at, `job ${name}`).toBeGreaterThan(0);
    const next = /\n {2}[a-z0-9-]+:\n/.exec(yml.slice(at + 3));
    return yml.slice(at, next ? at + 3 + next.index : undefined);
  };

  it('keeps every deployment step and the Cloudflare secret out of the verify job', () => {
    const verify = job('verify');
    expect(verify).not.toContain('wrangler');
    expect(verify).not.toContain('CLOUDFLARE_API_TOKEN');
    expect(verify).not.toContain('Verify production serves this build');
  });

  it('deploys only from the publish job, which needs the gate and the verify job', () => {
    const publish = job('publish');
    expect(publish).toMatch(/needs:\s*\[[^\]]*release-gate[^\]]*\]/);
    expect(publish).toContain('wrangler');
    expect(yml.split('pages deploy dist-pages')).toHaveLength(2);
    expect(yml.split('CLOUDFLARE_API_TOKEN: ${{ secrets').length).toBe(2);
    expect(publish).toContain('verify-build-provenance.mjs verify');
    expect(publish).toContain('Verify production serves this build');
  });

  it('makes the gate wait for both the build and EVERY shard, and decide even when one failed', () => {
    const gate = job('release-gate');
    expect(gate).toMatch(/needs:\s*\[[^\]]*verify[^\]]*e2e-full[^\]]*\]/);
    expect(gate).toContain('always()');
    expect(gate).toContain('scripts/check-release-gate.mjs');
    expect(gate).not.toMatch(/ci:health|check-ci-health|main-ci-watch/i);
  });

  it('never publishes concurrently, and only real deployments use the secret on main', () => {
    const publish = job('publish');
    expect(publish).toContain('concurrency:');
    expect(publish).toContain('cancel-in-progress: false');
    expect(publish).toMatch(/permissions:\s*\n\s*contents: read/);
    const deploy =
      /- name: Deploy to Cloudflare Pages[\s\S]*?(?=\n {6}- name:|\n {2}[a-z-]+:\n|$)/.exec(
        publish
      );
    expect(deploy?.[0]).toContain(
      "github.event_name == 'push' && github.ref == 'refs/heads/main'"
    );
  });

  it('makes the gate wait for the secret scan too, and passes it every required result', () => {
    const gate = job('release-gate');
    expect(gate).toMatch(/needs:\s*\[[^\]]*secret-scan[^\]]*\]/);
    expect(gate).toContain('needs.secret-scan.result');
    expect(gate).toMatch(/needs:\s*\[[^\]]*pages[^\]]*\]/);
    expect(gate).toContain('--pages "${{ needs.pages.result }}"');
    expect(gate).toContain('--tree "${{ needs.verify.outputs.tree }}"');
    expect(gate).toContain('--pages-tree "${{ needs.pages.outputs.tree }}"');
    expect(gate).toContain('needs.verify.result');
    expect(gate).toContain('needs.e2e-full.result');
    expect(job('publish')).toContain("needs.release-gate.result == 'success'");
  });

  it('verifies the whole folder in publish, with the root carried by an independent job output', () => {
    expect(job('verify')).toMatch(
      /outputs:\s*\n\s*tree: \$\{\{ steps\.provenance\.outputs\.tree \}\}/
    );
    expect(job('verify')).toContain('--github-output');
    expect(job('publish')).toContain(
      '--expect-tree "${{ needs.verify.outputs.tree }}"'
    );
  });

  it('measures the shard envelope on the SAME step ci:health reads, even when the shard fails', () => {
    const e2e = job('e2e-full');
    const step =
      new RegExp(`- name: ${E2E_TEST_STEP}[\\s\\S]*?(?=\\n {6}- name:)`).exec(
        e2e
      )?.[0] ?? '';
    expect(step).toContain('trap ');
    expect(step).toContain('shard-step-seconds.txt');
    expect(step).toContain('timeout-minutes: 30');
    expect(e2e).toContain('--step-seconds');
    expect(e2e).not.toContain('--files');
  });

  it('rechecks freshness right before the upload, and only verifies production after a real upload', () => {
    const publish = job('publish');
    const deploy =
      /- name: Deploy to Cloudflare Pages[\s\S]*?(?=\n {6}- name:)/.exec(
        publish
      )?.[0] ?? '';
    expect(deploy.indexOf('git ls-remote')).toBeGreaterThan(0);
    expect(deploy.indexOf('git ls-remote')).toBeLessThan(
      deploy.indexOf('pages deploy')
    );
    expect(publish).toMatch(
      /Verify production serves this build[\s\S]*steps\.deploy\.outputs\.deployed == 'true'/
    );
  });

  it('says out loud that the workflow-level cancellation can still interrupt a publication', () => {
    expect(yml).toMatch(/group: ci-\$\{\{[^\n]*\n\s*cancel-in-progress: true/);
    const publish = job('publish');
    expect(publish).toContain('LIMITE DEMONTREE');
    expect(publish).toContain('annule le run parent');
  });
});
