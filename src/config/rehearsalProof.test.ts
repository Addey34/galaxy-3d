import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  chooseRehearsal,
  PROOF_MAX_HOURS,
  rehearsalDefects,
  type WorkflowRun,
} from '../../scripts/lib/rehearsal-proof.mjs';
import { requiredJobs } from '../../scripts/lib/release-gate.mjs';
import { judge } from '../../scripts/check-ci-health.mjs';

/**
 * PUBLIER SANS REJOUER LA RÉPÉTITION, et tout ce qui doit l'interdire. Une preuve admise à tort mettrait en ligne un code que personne
 * n'a testé : chaque défaut est donc joué seul, à partir d'une répétition bonne.
 */
const TREE = 'a'.repeat(40);
const NOW = Date.parse('2026-12-29T12:00:00Z');
const context = { tree: TREE, repository: 'o/r', now: NOW };
const good: WorkflowRun = {
  id: 1,
  event: 'workflow_dispatch',
  path: '.github/workflows/ci.yml',
  status: 'completed',
  conclusion: 'success',
  run_attempt: 1,
  run_started_at: '2026-12-29T11:00:00Z',
  head_sha: 'b'.repeat(40),
  head_commit: { tree_id: TREE },
  repository: { full_name: 'o/r' },
  head_repository: { full_name: 'o/r' },
};

describe('la preuve d’une répétition', () => {
  it('admet une répétition verte, récente, du même arbre', () => {
    expect(rehearsalDefects(good, context)).toEqual([]);
    expect(chooseRehearsal([good], context).proof).toBe(good);
  });

  it.each<[string, Partial<WorkflowRun>]>([
    [
      'un arbre différent d’un caractère',
      { head_commit: { tree_id: `${'a'.repeat(39)}b` } },
    ],
    ['un arbre absent', { head_commit: undefined }],
    ['une répétition rouge', { conclusion: 'failure' }],
    ['une répétition annulée', { conclusion: 'cancelled' }],
    [
      'une répétition encore en cours',
      { status: 'in_progress', conclusion: null },
    ],
    ['une répétition relancée', { run_attempt: 2 }],
    ['une répétition trop vieille', { run_started_at: '2026-12-28T11:59:00Z' }],
    ['une date dans le futur', { run_started_at: '2026-12-29T12:01:00Z' }],
    ['une date illisible', { run_started_at: 'hier' }],
    ['une demande de fusion', { event: 'pull_request' }],
    ['un autre workflow', { path: '.github/workflows/perf-ab.yml' }],
    ['une copie du dépôt', { head_repository: { full_name: 'x/r' } }],
  ])('refuse %s, et rien que pour cela', (_, change) => {
    const run = { ...good, ...change };
    expect(rehearsalDefects(run, context)).toHaveLength(1);
    expect(chooseRehearsal([run], context).proof).toBeNull();
  });

  it('refuse un arbre inconnu, même égal à un arbre absent', () => {
    const blank = { ...good, head_commit: undefined };
    const unknown = { ...context, tree: undefined as unknown as string };
    expect(rehearsalDefects(blank, unknown)).toHaveLength(1);
    expect(chooseRehearsal([], context).proof).toBeNull();
  });

  it('prend la plus récente, et dit pourquoi une autre du même arbre est refusée', () => {
    const older = { ...good, id: 2, run_started_at: '2026-12-29T09:00:00Z' };
    const red = { ...good, id: 3, conclusion: 'failure' };
    const other = { ...good, id: 4, head_commit: { tree_id: 'c'.repeat(40) } };
    const { proof, refused } = chooseRehearsal(
      [older, good, red, other],
      context
    );
    expect(proof?.id).toBe(1);
    expect(refused).toEqual(['run 3 : conclusion « failure »']);
    expect(PROOF_MAX_HOURS).toBeLessThanOrEqual(24);
  });

  it('l’arbre de git ne dépend que des octets : un seul change, il change', () => {
    const dir = mkdtempSync(join(tmpdir(), 'tree-'));
    // Le dépôt d'essai ne doit hériter d'aucun dépôt en cours (un crochet git pose `GIT_DIR`).
    const env = Object.fromEntries(
      Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_'))
    );
    const git = (...args: string[]) =>
      execFileSync('git', args, { cwd: dir, env, encoding: 'utf8' }).trim();
    const treeOf = (text: string) => {
      writeFileSync(join(dir, 'x.ts'), text);
      git('add', 'x.ts');
      return git('write-tree');
    };
    git('init', '-q');
    git('config', 'core.autocrlf', 'false');
    const first = treeOf('const a = 1;\n');
    expect(first).toMatch(/^[0-9a-f]{40}$/);
    expect(treeOf('const a = 2;\n')).not.toBe(first);
    expect(treeOf('const a = 1;\n')).toBe(first);
  });
});

describe('la porte, avec et sans preuve', () => {
  const built = { pages: 'success', tree: 'abc', pagesTree: 'abc' };
  const ok = { ...built, verify: 'success', secrets: 'success' };

  it('exige des lots sautés avec une preuve, joués et verts sans elle', () => {
    expect(requiredJobs({ ...ok, e2e: 'skipped', proven: true })).toEqual([]);
    expect(requiredJobs({ ...ok, e2e: 'skipped' })).toHaveLength(1);
    // Une preuve n'efface pas des lots qui ont tourné et échoué.
    for (const e2e of ['success', 'failure', 'cancelled', ''])
      expect(requiredJobs({ ...ok, e2e, proven: true }), e2e).toHaveLength(1);
  });

  it('exige toujours le build et la recherche de secrets', () => {
    expect(
      requiredJobs({
        ...built,
        verify: 'failure',
        secrets: 'skipped',
        e2e: 'skipped',
        proven: true,
      })
    ).toHaveLength(2);
  });

  it('un run prouvé est sain', () => {
    const job = (name: string, conclusion: string) => ({
      id: 1,
      name,
      conclusion,
      minutes: 1,
      shard: null,
      summary: null,
    });
    expect(
      judge({
        jobs: [
          job('Browser tests (e2e ${{ matrix.shard }}/17)', 'skipped'),
          job('Release gate', 'success'),
        ],
      }).healthy
    ).toBe(true);
  });
});

describe('ci.yml : la preuve dispense des lots, et de rien d’autre', () => {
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

  it('les lots tournent sur une répétition, et sur `main` dès que la preuve est vide', () => {
    const e2e = job('e2e-full');
    expect(e2e).toContain('needs: rehearsal');
    expect(e2e).toContain(
      "if: ${{ !cancelled() && (github.event_name == 'workflow_dispatch' || (github.event_name == 'push' && needs.rehearsal.outputs.run == '')) }}"
    );
    // Une répétition ne se prouve pas par une autre.
    expect(job('rehearsal')).toContain("if: github.event_name == 'push'");
  });

  it('la porte lit les résumés du run prouvé, et le build ne dépend pas de la preuve', () => {
    const gate = job('release-gate');
    expect(gate).toMatch(/needs:\s*\[[^\]]*rehearsal[^\]]*\]/);
    expect(gate).toContain(
      'run-id: ${{ needs.rehearsal.outputs.run || github.run_id }}'
    );
    expect(gate).toContain(
      'shard-summary-${{ needs.rehearsal.outputs.sha || github.sha }}-*'
    );
    expect(gate).toContain('--proof-sha "${{ needs.rehearsal.outputs.sha }}"');
    expect(job('verify')).not.toContain('needs.rehearsal');
  });

  it('cherche et rejuge sur le même nombre de lots que la matrice', () => {
    const shards = /shard: \[([^\]]+)\]/.exec(job('e2e-full'))![1]!.split(',');
    expect(job('rehearsal')).toContain(`--total ${shards.length}`);
    expect(job('release-gate')).toContain(`--total ${shards.length} `);
  });

  it('un ancêtre sauté ne saute pas la publication, un ancêtre rouge l’empêche', () => {
    const publish = job('publish');
    expect(publish).toMatch(
      /if: \$\{\{ !cancelled\(\) && needs\.verify\.result == 'success' && needs\.release-gate\.result == 'success' && /
    );
  });
});
