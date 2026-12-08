#!/usr/bin/env node
/* global console, process */
/**
 * Écrit le résumé d'un shard e2e pour la décision de publication (`scripts/lib/release-gate.mjs`), depuis le
 * rapport JSON de Playwright que l'étape « Run e2e shard » produit en plus du rapport `list`. La couverture est
 * DÉRIVÉE du rapport (fichiers où des tests ont joué), jamais recopiée du plan. `--step-seconds` est la durée de
 * l'étape mesurée par le workflow (la grandeur de `ci:health`).
 *
 *   node scripts/summarize-e2e-shard.mjs --report r.json --shard 3 --total 16 --sha <sha> --step-seconds 1290 --out s.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { summarizeShard } from './lib/release-gate.mjs';

function arg(name) {
  const at = process.argv.indexOf(`--${name}`);
  return at >= 0 ? process.argv[at + 1] : undefined;
}

try {
  const report = JSON.parse(readFileSync(arg('report'), 'utf8'));
  const raw = arg('step-seconds');
  const summary = summarizeShard(report, {
    shard: Number(arg('shard')),
    total: Number(arg('total')),
    sha: arg('sha'),
    cpu: arg('cpu'),
    stepSeconds: raw === undefined || raw === '' ? null : Number(raw),
  });
  writeFileSync(arg('out'), JSON.stringify(summary, null, 2) + '\n');
  console.log(
    `${summary.covered.length} fichiers joués, ${summary.expected} réussis, ${summary.unexpected} rouges, ${summary.flaky} au réessai, ${summary.skipped} ignorés, étape ${summary.stepSeconds} s`
  );
} catch (error) {
  console.error(`résumé du shard impossible : ${error.message}`);
  process.exit(2);
}
