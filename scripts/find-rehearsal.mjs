#!/usr/bin/env node
/* global console, process */
/**
 * Cherche une répétition verte de l'ARBRE git publié, et la rejuge avec les règles de la porte de publication.
 *
 *   node scripts/find-rehearsal.mjs --total 17 [--commit <sha>]
 *
 * Écrit `run` et `sha` dans `GITHUB_OUTPUT` quand la preuve tient, rien sinon. Il sort TOUJOURS en code 0 : ne pas avoir de preuve
 * n'est pas une panne, les lots de navigateur tournent alors comme avant (`scripts/lib/rehearsal-proof.mjs`).
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readSummaries } from './check-release-gate.mjs';
import { nominalPlan } from './e2e-shard.mjs';
import { chooseRehearsal } from './lib/rehearsal-proof.mjs';
import { decide } from './lib/release-gate.mjs';

const arg = (name) => {
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 ? process.argv[at + 1] : undefined;
};
const REPOSITORY = process.env['GITHUB_REPOSITORY'] ?? 'Addey34/galaxy-3d';
const run = (command, ...args) =>
  execFileSync(command, args, {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
    timeout: 90_000,
  }).trim();

function find() {
  const total = Number(arg('total'));
  if (!(total >= 1)) throw new Error('--total attend le nombre de lots');
  const tree = run('git', 'rev-parse', `${arg('commit') ?? 'HEAD'}^{tree}`);
  const { workflow_runs: runs } = JSON.parse(
    run(
      'gh',
      'api',
      `repos/${REPOSITORY}/actions/workflows/ci.yml/runs?event=workflow_dispatch&per_page=50`
    )
  );
  const { proof, refused } = chooseRehearsal(runs, {
    tree,
    repository: REPOSITORY,
    now: Date.now(),
  });
  for (const line of refused) console.log(`refusée, ${line}`);
  if (!proof) {
    console.log(`Aucune répétition verte et récente de l'arbre ${tree}.`);
    return null;
  }
  const dir = mkdtempSync(join(tmpdir(), 'rehearsal-'));
  const pattern = `shard-summary-${proof.head_sha}-*`;
  run(
    'gh',
    ...['run', 'download', String(proof.id), '-R', REPOSITORY],
    ...['--pattern', pattern, '--dir', dir]
  );
  const { publish, blockers } = decide(readSummaries(dir), {
    sha: proof.head_sha,
    total,
    plan: nominalPlan(total).map((shard) => shard.files),
  });
  if (!publish) {
    console.log(`Répétition ${proof.id} refusée par la porte :`);
    for (const line of blockers.slice(0, 10)) console.log(`  ${line}`);
    if (blockers.length > 10)
      console.log(`  et ${blockers.length - 10} autres`);
    return null;
  }
  console.log(
    `Répétition ${proof.id} acceptée : même arbre ${tree}, ${total} lots verts à la première tentative.`
  );
  return proof;
}

let proof = null;
try {
  proof = find();
} catch (error) {
  console.log(
    `Preuve illisible, tout sera rejoué : ${error?.message ?? error}`
  );
}
if (proof && process.env['GITHUB_OUTPUT'])
  appendFileSync(
    process.env['GITHUB_OUTPUT'],
    `run=${proof.id}\nsha=${proof.head_sha}\n`
  );
