#!/usr/bin/env node
/* global console, process */
/**
 * Écrit le résumé d'un shard e2e pour la décision de publication (`scripts/lib/release-gate.mjs`), depuis le
 * rapport JSON de Playwright que l'étape « Run e2e shard » produit en plus du rapport `list`.
 *
 *   node scripts/summarize-e2e-shard.mjs --report r.json --shard 3 --total 16 --sha <sha> --files "a b" --out s.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { summarizeShard } from './lib/release-gate.mjs';

function arg(name) {
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 ? process.argv[at + 1] : undefined;
}

try {
  const report = JSON.parse(readFileSync(arg('report'), 'utf8'));
  const summary = summarizeShard(report, {
    shard: Number(arg('shard')),
    total: Number(arg('total')),
    sha: arg('sha'),
    files: (arg('files') ?? '').split(/\s+/).filter(Boolean),
    cpu: arg('cpu'),
  });
  writeFileSync(arg('out'), JSON.stringify(summary, null, 2) + '\n');
  console.log(JSON.stringify(summary));
} catch (error) {
  console.error(`résumé du shard impossible : ${error.message}`);
  process.exit(2);
}
