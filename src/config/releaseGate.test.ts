import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  BLOCK_FRACTION,
  ENVELOPE_MINUTES,
  WARN_FRACTION,
  decide,
  requiredJobs,
  summarizeShard,
} from '../../scripts/lib/release-gate.mjs';
import {
  describeBuild,
  mismatches,
} from '../../scripts/verify-build-provenance.mjs';
import { readSummaries } from '../../scripts/check-release-gate.mjs';
import {
  E2E_ENVELOPE_MINUTES,
  E2E_WARN_FRACTION,
} from '../../scripts/check-ci-health.mjs';

/**
 * LA DÉCISION DE PUBLICATION (GAL-RELEASE-RELIABILITY-001, axe D) : chemins de succès ET d'échec, sans aucun
 * déploiement. Un échec de qualification, une preuve obligatoire absente ou un build qui n'est pas celui
 * qualifié ne doivent JAMAIS conduire à une publication ; chaque cas ci-dessous est un de ces chemins.
 */
const SHA = 'a'.repeat(40);
const TOTAL = 4;
const PLAN = [
  ['e2e/a.spec.ts'],
  ['e2e/b.spec.ts'],
  ['e2e/c.spec.ts'],
  ['e2e/d.spec.ts'],
];

function summary(shard: number, over: Record<string, unknown> = {}) {
  return {
    shard,
    total: TOTAL,
    sha: SHA,
    files: PLAN[shard - 1],
    cpu: 'AMD EPYC 7763',
    expected: 10,
    unexpected: 0,
    flaky: 0,
    skipped: 0,
    minutes: 15,
    ...over,
  };
}
const healthy = () => [1, 2, 3, 4].map((n) => summary(n));
const ctx = { sha: SHA, total: TOTAL, plan: PLAN };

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

  it('refuses a red test, and a test green only on retry', () => {
    expect(
      decide([...healthy().slice(0, 3), summary(4, { unexpected: 1 })], ctx)
        .publish
    ).toBe(false);
    const v = decide([summary(1, { flaky: 2 }), ...healthy().slice(1)], ctx);
    expect(v.publish).toBe(false);
    expect(v.blockers.join()).toContain('seulement au réessai');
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

  it('refuses a shard that did not run its planned files, or ran nothing', () => {
    const v = decide(
      [summary(1, { files: ['e2e/zzz.spec.ts'] }), ...healthy().slice(1)],
      ctx
    );
    expect(v.publish).toBe(false);
    expect(v.blockers.join()).toContain('plan nominal');
    expect(
      decide([summary(1, { expected: 0 }), ...healthy().slice(1)], ctx).publish
    ).toBe(false);
  });

  it('warns above the alert threshold and blocks only close to the guard rail', () => {
    const alert = ENVELOPE_MINUTES * WARN_FRACTION + 0.4;
    const warned = decide(
      [summary(1, { minutes: alert }), ...healthy().slice(1)],
      ctx
    );
    expect(warned.publish).toBe(true);
    expect(warned.warnings.join()).toContain("seuil d'alerte");
    const close = ENVELOPE_MINUTES * BLOCK_FRACTION + 0.1;
    expect(
      decide([summary(1, { minutes: close }), ...healthy().slice(1)], ctx)
        .publish
    ).toBe(false);
  });

  it('refuses when a required job did not succeed', () => {
    expect(requiredJobs({ verify: 'success', e2e: 'success' })).toEqual([]);
    expect(requiredJobs({ verify: 'success', e2e: 'failure' })).toHaveLength(1);
    expect(requiredJobs({ verify: 'cancelled', e2e: 'skipped' })).toHaveLength(
      2
    );
    expect(requiredJobs({ verify: undefined, e2e: undefined })).toHaveLength(2);
  });

  it('keeps the same envelope numbers as ci:health (one meaning, two readers)', () => {
    expect(ENVELOPE_MINUTES).toBe(E2E_ENVELOPE_MINUTES);
    expect(WARN_FRACTION).toBe(E2E_WARN_FRACTION);
    expect(BLOCK_FRACTION).toBeGreaterThan(WARN_FRACTION);
  });

  it('builds a summary from a Playwright JSON report, and refuses an unreadable one', () => {
    const s = summarizeShard(
      {
        stats: {
          expected: 7,
          unexpected: 0,
          flaky: 1,
          skipped: 2,
          duration: 90_000,
        },
      },
      { shard: 3, total: 16, sha: SHA, files: ['e2e/x.spec.ts'], cpu: 'cpu' }
    );
    expect(s).toMatchObject({
      shard: 3,
      expected: 7,
      flaky: 1,
      skipped: 2,
      minutes: 1.5,
    });
    expect(() =>
      summarizeShard({}, { shard: 1, total: 1, sha: SHA, files: [] })
    ).toThrow();
  });

  it('reads the summaries the artifact download leaves in sub-folders', () => {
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
        .map((s: { shard: number }) => s.shard)
        .sort()
    ).toEqual([1, 2]);
    expect(readSummaries(join(dir, 'absent'))).toEqual([]);
  });
});

describe('release gate: the published build is the qualified build', () => {
  function build(entry = 'SolarSystemApp-abc.js', html = '<html>a</html>') {
    const dir = mkdtempSync(join(tmpdir(), 'pages-'));
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'index.html'), html);
    writeFileSync(join(dir, 'assets', entry), 'x');
    return dir;
  }

  it('accepts the same bytes, refuses another commit, another index and another entry', () => {
    const dir = build();
    const recorded = describeBuild(dir, SHA);
    expect(mismatches(recorded, describeBuild(dir, SHA))).toEqual([]);
    expect(
      mismatches(recorded, describeBuild(dir, 'b'.repeat(40)))
    ).toHaveLength(1);
    expect(
      mismatches(
        recorded,
        describeBuild(build('SolarSystemApp-abc.js', '<html>b</html>'), SHA)
      )
    ).toHaveLength(1);
    expect(
      mismatches(recorded, describeBuild(build('SolarSystemApp-zzz.js'), SHA))
    ).toHaveLength(1);
    expect(mismatches(undefined, describeBuild(dir, SHA))).toHaveLength(3);
  });

  it('refuses a build with no application entry', () => {
    const dir = mkdtempSync(join(tmpdir(), 'pages-'));
    mkdirSync(join(dir, 'assets'));
    writeFileSync(join(dir, 'index.html'), 'x');
    expect(() => describeBuild(dir, SHA)).toThrow(/SolarSystemApp/);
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
});
