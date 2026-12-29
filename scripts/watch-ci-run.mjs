#!/usr/bin/env node
/* global console, process, setTimeout, URL */
/**
 * SUIVRE UN PASSAGE DE LA CI JUSQU'À SA FIN, et débloquer une machine figée (`pnpm ci:watch <run>`).
 *
 * Une lecture par minute. Une ligne quand quelque chose change, le verdict de `ci:health` à la fin (même code de sortie). Quand il ne
 * reste que des machines figées (`lib/frozen-runner.mjs`), il annule de FORCE et relance les seuls jobs non verts, une fois. Une
 * preuve de publication exige une première tentative : après une relance, la publication rejouera donc ses lots.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { decideRun } from './lib/frozen-runner.mjs';

const REPOSITORY = 'Addey34/galaxy-3d';
const id = process.argv[2];
if (!/^\d+$/.test(id ?? '')) {
  console.error('usage : pnpm ci:watch <numéro du run>');
  process.exit(2);
}
const base = `repos/${REPOSITORY}/actions/runs/${id}`;
const api = (path, ...options) =>
  JSON.parse(
    execFileSync('gh', ['api', path, ...options], {
      encoding: 'utf8',
      maxBuffer: 32 * 1024 * 1024,
    }) || 'null'
  );
const pause = (seconds) =>
  new Promise((resolve) => setTimeout(resolve, seconds * 1000));
const say = (text) =>
  console.log(`${new Date().toISOString().slice(11, 16)} ${text}`);

/** Annule de force, attend la fin, relance ce qui n'est pas vert. */
async function unfreeze(frozen) {
  for (const { name, step, since } of frozen)
    say(`figée : ${name}, « ${step} » depuis ${since}`);
  api(`${base}/force-cancel`, '-X', 'POST');
  for (let i = 0; i < 20 && api(base).status !== 'completed'; i++)
    await pause(15);
  if (api(base).status !== 'completed')
    throw new Error('annulation forcée sans effet après 5 min');
  api(`${base}/rerun-failed-jobs`, '-X', 'POST');
  say('annulée de force, les jobs non verts sont relancés');
}

let said = '';
let relaunched = false;
let silent = 0;
for (;;) {
  try {
    const run = api(base);
    const { jobs } = api(`${base}/jobs?per_page=100`);
    silent = 0;
    const { action, frozen } = decideRun(run, jobs, Date.now());
    const count = (test) => jobs.filter(test).length;
    const red = jobs.filter(({ conclusion }) => conclusion === 'failure');
    const state = `${count(({ conclusion }) => conclusion === 'success')} verts, ${count(({ status }) => status === 'in_progress')} en cours, ${red.length} rouges${red.length ? ` (${red.map(({ name }) => name).join(', ')})` : ''}${frozen.length ? `, ${frozen.length} figée(s)` : ''}`;
    if (state !== said) say(state);
    said = state;
    if (action === 'done') break;
    if (action === 'red' || (action === 'unfreeze' && relaunched)) {
      say('machine figée, et une relance cacherait un échec ou se répéterait');
      process.exit(1);
    }
    if (action === 'unfreeze') {
      relaunched = true;
      await unfreeze(frozen);
    }
  } catch (error) {
    // Une coupure de réseau n'est pas une réponse ; dix d'affilée en sont une.
    if (++silent >= 10) throw error;
    say(`lecture impossible (${String(error?.message).split('\n')[0]})`);
  }
  await pause(60);
}
const health = fileURLToPath(new URL('check-ci-health.mjs', import.meta.url));
const { status } = spawnSync(process.execPath, [health, '--run', id], {
  stdio: 'inherit',
});
process.exit(status ?? 2);
