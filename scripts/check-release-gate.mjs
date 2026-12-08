#!/usr/bin/env node
/* global console, process */
/**
 * Le job `release-gate` : lit les résumés de shards déposés en artefacts, applique `decide`, écrit le verdict
 * (journal + `GITHUB_STEP_SUMMARY`) et sort en code 1 si la publication est refusée. Aucun appel réseau ni à
 * `ci:health` : voir `scripts/lib/release-gate.mjs`.
 *
 *   node scripts/check-release-gate.mjs --dir summaries --total 16 --sha <sha> --verify success --secrets success --e2e success
 */
import {
  appendFileSync,
  existsSync,
  readdirSync,
  readFileSync,
  statSync,
} from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { nominalPlan } from './e2e-shard.mjs';
import {
  ENVELOPE_MINUTES,
  WARN_FRACTION,
  decide,
  requiredJobs,
} from './lib/release-gate.mjs';
import {
  PROPOSED_BLOCK_MINUTES,
  PROPOSED_POLICY_STATUS,
} from './lib/release-policy.mjs';

function arg(name) {
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 ? process.argv[at + 1] : undefined;
}

/** Tous les `shard-summary.json` sous `dir`, un niveau de sous-dossier compris (`download-artifact`). */
export function readSummaries(dir) {
  if (!existsSync(dir)) return [];
  const out = [];
  const walk = (d, depth) => {
    for (const name of readdirSync(d)) {
      const p = join(d, name);
      if (statSync(p).isDirectory()) {
        if (depth < 2) walk(p, depth + 1);
      } else if (name === 'shard-summary.json') {
        try {
          out.push(JSON.parse(readFileSync(p, 'utf8')));
        } catch (error) {
          out.push({ invalid: `${p} (${error.message})` });
        }
      }
    }
  };
  walk(dir, 0);
  return out;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const total = Number(arg('total'));
  const sha = arg('sha');
  if (!(total >= 1) || !sha) {
    console.error(
      'usage : --dir <d> --total <N> --sha <sha> --verify <r> --secrets <r> --e2e <r>'
    );
    process.exit(2);
  }
  const plan = nominalPlan(total).map((s) => s.files);
  const jobBlockers = requiredJobs({
    verify: arg('verify'),
    secrets: arg('secrets'),
    e2e: arg('e2e'),
  });
  const verdict = decide(readSummaries(arg('dir') ?? 'summaries'), {
    sha,
    total,
    plan,
  });
  verdict.blockers.unshift(...jobBlockers);
  verdict.publish = verdict.blockers.length === 0;

  const lines = [
    `## Décision de publication : ${verdict.publish ? 'AUTORISÉE' : 'REFUSÉE'}`,
    `Commit ${sha}, ${total} shards. Alerte à ${ENVELOPE_MINUTES * WARN_FRACTION} min et garde-fou à ${ENVELOPE_MINUTES} min : acquis. Blocage à ${PROPOSED_BLOCK_MINUTES} min : ${PROPOSED_POLICY_STATUS}.`,
    ...verdict.blockers.map((b) => `- BLOQUANT : ${b}`),
    ...verdict.warnings.map((w) => `- Alerte : ${w}`),
  ];
  console.log(lines.join('\n'));
  if (process.env['GITHUB_STEP_SUMMARY'])
    appendFileSync(process.env['GITHUB_STEP_SUMMARY'], lines.join('\n') + '\n');
  process.exit(verdict.publish ? 0 : 1);
}
