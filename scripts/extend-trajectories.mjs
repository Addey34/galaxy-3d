#!/usr/bin/env node
/* global console, process, URLSearchParams */
/**
 * PROLONGER LES TRAJECTOIRES QUI FINISSENT, EN UN GESTE (2026-12-31).
 *
 * Le fichier d'une sonde s'arrête où Horizons s'arrêtait le jour de la lecture, et la sonde quitte la scène ce jour-là. Le guetteur
 * (`check-trajectory-coverage.mjs`) le signale ; jusqu'ici le remède était une liste de huit étapes à la main. Une seule commande :
 *
 *   pnpm ephemeris:extend                       # les fins qui approchent, et ce qu'Horizons sert aujourd'hui ; n'écrit rien
 *   pnpm ephemeris:extend --write roman,dscovr  # les prolonge, et dit quels fichiers envoyer
 *   pnpm ephemeris:extend --write auto          # toutes celles qui y gagnent
 *
 * CE QUE `--write` FAIT, dans l'ordre : lit la fin servie ; REFUSE une suite figée (le trou de Roman, une position répétée vue de la
 * Terre) ; écrit la borne `stopTime` de la déclaration et la `coverage` de la fiche ; met de côté les réponses en cache de la sonde, qui
 * répondraient l'ancienne trajectoire ; relit la trajectoire ; COMPARE le passé commun, qui ne doit pas bouger ; puis rejoue les
 * rencontres, leurs segments, les phases et les relevés d'événements. Restent la validation, le build, son empreinte et l'envoi des
 * fichiers : la dernière ligne les nomme.
 *
 * Une sonde de `ENDED` n'est jamais prolongée : la suite servie n'est pas un vol.
 */
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  renameSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ENDED,
  isFrozen,
  parsePositions,
  servedEndMs,
  watchedTrajectories,
} from './check-trajectory-coverage.mjs';
import { fetchPatiently } from './lib/patient-fetch.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const EPHEMERIDES = join(ROOT, 'public/assets/ephemerides');
const API = 'https://ssd.jpl.nasa.gov/api/horizons.api';
const DAY_MS = 86_400_000;
const AU_KM = 149_597_870.7;
/** Une fin plus lointaine ne presse pas : elle n'est ni lue ni proposée. */
const NEAR_DAYS = 400;
/** Ce qu'une prolongation doit rapporter pour être faite d'office (`auto`). */
const WORTH_DAYS = 5;
/** Le passé commun : au-delà, Horizons sert une autre histoire, à relire avant de publier. */
const PAST_KM = 100;
/** Les dossiers de réponses qui gardent l'ancienne trajectoire, rangées par adresse. */
const CACHES = [
  'flyby-accuracy',
  'flyby-events',
  'orbit-insertions',
  'surface-contacts',
  'perihelia',
  'perijoves',
  'horizons-validation',
];
const DECLARATIONS = [
  'scripts/horizons-spacecraft.json',
  'scripts/generate-horizons-ephemerides.mjs',
];

const day = (ms) => new Date(ms).toISOString().slice(0, 10);
/** Un instant tel que les déclarations l'écrivent : le jour seul à minuit, sinon le jour et l'heure. */
export const stopText = (ms) => {
  const text = new Date(ms).toISOString();
  return text.slice(11, 16) === '00:00'
    ? text.slice(0, 10)
    : `${text.slice(0, 10)} ${text.slice(11, 16)}`;
};

/** Le dernier nœud de la grille du fichier que la source couvre encore, à deux minutes près. */
export function lastNodeMs(startMs, stepDays, servedMs) {
  const step = stepDays * DAY_MS;
  return startMs + Math.floor((servedMs - 120_000 - startMs) / step) * step;
}

/** Réécrit la borne `stopTime` de `name` dans une déclaration (JSON d'une ligne ou objet du générateur) ; `null` s'il n'y est pas. */
export function replaceStop(text, name, stop) {
  const at = [`"${name}":`, `name: '${name}'`]
    .map((key) => text.indexOf(key))
    .find((i) => i >= 0);
  if (at === undefined) return null;
  const rest = text.slice(at);
  const found = /("?stopTime"?: ["'])([^"']+)(["'])/.exec(rest);
  const next = rest.slice(5).search(/\bname: '|\n {4}"[a-z0-9-]+": \{/);
  if (!found || (next >= 0 && found.index > next + 5))
    throw new Error(`${name} : borne \`stopTime\` introuvable`);
  const from = at + found.index;
  return (
    text.slice(0, from) +
    found[1] +
    stop +
    found[3] +
    text.slice(from + found[0].length)
  );
}

/** Écart maximal (km) sur les nœuds communs de deux fichiers, avant puis après `nowMs`. */
export function compareTrajectories(before, after, nowMs) {
  const worst = { past: 0, future: 0, common: 0 };
  const shift = (before.startJdTdb - after.startJdTdb) / after.stepDays;
  const ratio = before.stepDays / after.stepDays;
  for (let k = 0; k < before.sampleCount; k++) {
    const j = shift + k * ratio;
    if (Math.abs(j - Math.round(j)) > 1e-6) continue;
    const m = Math.round(j);
    if (m < 0 || m >= after.sampleCount) continue;
    const at = (bytes, node, axis) => bytes.readDoubleLE((node * 6 + axis) * 8);
    const km =
      AU_KM *
      Math.hypot(
        ...[0, 1, 2].map((c) => at(before.bytes, k, c) - at(after.bytes, m, c))
      );
    const ms = (before.startJdTdb + k * before.stepDays - 2440587.5) * DAY_MS;
    const side = ms <= nowMs ? 'past' : 'future';
    worst[side] = Math.max(worst[side], km);
    worst.common++;
  }
  return worst;
}

/**
 * Les SAUTS d'une trajectoire (raccord de deux solutions, élément public faux) : là où le pas franchi s'écarte de celui que donnent les
 * deux vitesses voisines, de plus de `floorKm` et de vingt fois l'écart ordinaire. Rend le jour et l'ampleur, le pire en tête.
 */
export function findJumps(file, floorKm = 5000) {
  const { bytes, sampleCount, stepDays, startJdTdb } = file;
  const at = (k, c) => bytes.readDoubleLE((k * 6 + c) * 8);
  const gaps = [];
  for (let k = 0; k + 1 < sampleCount; k++)
    gaps.push(
      AU_KM *
        Math.hypot(
          ...[0, 1, 2].map(
            (c) =>
              at(k, c) +
              ((at(k, c + 3) + at(k + 1, c + 3)) / 2) * stepDays -
              at(k + 1, c)
          )
        )
    );
  const usual = [...gaps].sort((a, b) => a - b)[gaps.length >> 1];
  return gaps
    .map((km, k) => ({
      km,
      day: day((startJdTdb + k * stepDays - 2440587.5) * DAY_MS),
    }))
    .filter(({ km }) => km > floorKm && km > 20 * usual)
    .sort((a, b) => b.km - a.km);
}

const PLAN = 'src/config/flybyEncounters.json';
/** Les segments du plan que le manifeste ne porte pas au pas voulu. */
export const unsettledSegments = (encounters, bodies) =>
  encounters
    .flatMap(({ segment }) =>
      segment ? [segment, ...(segment.details ?? [])] : []
    )
    .filter(
      ({ name, stepMinutes }) =>
        !bodies[name] ||
        Math.abs(bodies[name].stepDays - stepMinutes / 1440) > 1e-9
    )
    .map(({ name }) => name);

const readManifest = () =>
  JSON.parse(readFileSync(join(EPHEMERIDES, 'manifest.json'), 'utf8')).bodies;
const endOf = (entry) =>
  (entry.startJdTdb + (entry.sampleCount - 1) * entry.stepDays - 2440587.5) *
  DAY_MS;
const load = (entry) => ({
  ...entry,
  bytes: readFileSync(join(EPHEMERIDES, entry.file)),
});

async function ask(params) {
  const url = `${API}?${new URLSearchParams({ format: 'text', OBJ_DATA: 'NO', MAKE_EPHEM: 'YES', EPHEM_TYPE: 'VECTORS', ...params })}`;
  const { ok, status, body } = await fetchPatiently(url);
  if (!ok) throw new Error(`Horizons HTTP ${status} : ${body.slice(0, 200)}`);
  return body;
}

const servedEnd = async (entry) =>
  servedEndMs(
    await ask({
      COMMAND: `'${entry.target}'`,
      CENTER: "'500@10'",
      START_TIME: "'2099-12-30'",
      STOP_TIME: "'2099-12-31'",
    })
  );

/** Le premier jour de la suite où la position ne bouge plus vue de la Terre, ou `null`. */
async function frozenDay(entry, fromMs, toMs) {
  if (toMs - fromMs < DAY_MS) return null;
  const rows = parsePositions(
    await ask({
      COMMAND: `'${entry.target}'`,
      CENTER: "'500@399'",
      START_TIME: `'${day(fromMs)}'`,
      STOP_TIME: `'${day(toMs)}'`,
      STEP_SIZE: "'6 h'",
      VEC_TABLE: '1',
      CSV_FORMAT: 'YES',
    })
  );
  for (let i = 1; i < rows.length; i++)
    if (isFrozen([rows[i - 1], rows[i]]))
      return day(Date.parse(day(fromMs)) + (i - 1) * (DAY_MS / 4));
  return null;
}

/** Met de côté les réponses en cache qui parlent de cette sonde, avec leur date de lecture. */
function setCachesAside(target) {
  let moved = 0;
  for (const name of CACHES) {
    const dir = join(ROOT, '.cache', name);
    if (!existsSync(dir)) continue;
    const aside = join(ROOT, '.cache', `${name}.avant-${day(Date.now())}`);
    const files = readdirSync(dir);
    for (const file of files.filter((f) => /\.(txt|json)$/.test(f))) {
      if (!readFileSync(join(dir, file), 'utf8').includes(`(${target})`))
        continue;
      mkdirSync(aside, { recursive: true });
      const stem = file.replace(/\.[a-z]+$/, '');
      for (const one of files.filter((f) => f.startsWith(stem)))
        // La première mise de côté du jour garde la vraie ancienne réponse : une seconde ne l'écrase pas.
        if (existsSync(join(aside, one))) rmSync(join(dir, one));
        else renameSync(join(dir, one), join(aside, one));
      moved++;
    }
  }
  return moved;
}

function run(argv, tolerate = false) {
  console.log(`── ${argv.join(' ')}`);
  const { status } = spawnSync(process.execPath, argv, {
    cwd: ROOT,
    stdio: 'inherit',
  });
  if (status !== 0 && !tolerate) throw new Error(`${argv[0]} : code ${status}`);
}

const edit = (file, change) => {
  const path = join(ROOT, file);
  const text = readFileSync(path, 'utf8');
  const next = change(text);
  if (next === null || next === text) return false;
  writeFileSync(path, next);
  return true;
};

async function survey(only) {
  const nowMs = Date.now();
  const found = [];
  for (const [name, entry] of watchedTrajectories(readManifest()).probes) {
    const end = endOf(entry);
    if (only ? !only.has(name) : name in ENDED) continue;
    if (name in ENDED)
      throw new Error(`${name} ne se prolonge pas : ${ENDED[name]}`);
    if (
      !only &&
      (end > nowMs + NEAR_DAYS * DAY_MS || end < nowMs - NEAR_DAYS * DAY_MS)
    )
      continue;
    const served = await servedEnd(entry);
    const start = (entry.startJdTdb - 2440587.5) * DAY_MS;
    const next =
      served === Infinity
        ? null
        : lastNodeMs(
            Math.round(start / 60_000) * 60_000,
            entry.stepDays,
            served
          );
    const gain = next === null ? Infinity : Math.round((next - end) / DAY_MS);
    found.push({
      name,
      entry,
      end,
      served,
      next,
      gain,
      wanted: gain >= WORTH_DAYS,
    });
    console.log(
      `${name.padEnd(20)} finit le ${day(end)}, Horizons sert jusqu'au ${served === Infinity ? 'delà de 2099' : day(served)} : ${gain > 0 ? `${gain} j de plus` : 'rien de plus'}`
    );
  }
  return found;
}

async function main() {
  const at = process.argv.indexOf('--write');
  if (at === -1) {
    await survey(null);
    return;
  }
  const names = process.argv[at + 1]?.split(',').filter(Boolean) ?? [];
  if (names.length === 0) throw new Error('--write <noms|auto>');
  const auto = names[0] === 'auto';
  const todo = (await survey(auto ? null : new Set(names))).filter(
    (c) => !auto || c.wanted
  );
  if (!auto && todo.length !== names.length)
    throw new Error('une sonde demandée est absente du manifeste');
  if (todo.length === 0) {
    console.log('rien à prolonger');
    return;
  }
  const before = {};
  for (const c of todo) {
    const { name, entry, end } = c;
    if (c.next === null) throw new Error(`${name} : suite sans fin, à borner`);
    // Sous ce gain on RELIT sans prolonger : un jour de plus peut contenir un second passage et refaire tout le découpage d'une arrivée.
    const next = c.gain >= WORTH_DAYS ? c.next : end;
    if (next > end) {
      const frozen = await frozenDay(entry, end, next);
      if (frozen)
        throw new Error(
          `${name} : la suite servie est figée à partir du ${frozen}`
        );
    }
    before[name] = load(entry);
    const stop = stopText(next);
    if (
      !DECLARATIONS.some((file) =>
        edit(file, (t) => replaceStop(t, name, stop))
      )
    )
      console.log(`${name} : borne inchangée`);
    edit(`src/registry/spacecraft/${name}.json`, (text) => {
      const head = text.lastIndexOf('"coverage"');
      return (
        text.slice(0, head) +
        text
          .slice(head)
          .replace(
            /(\[\s*"[^"]+",\s*")[^"]+("\s*\])/,
            `$1${new Date(next).toISOString().replace('.000Z', 'Z')}$2`
          )
      );
    });
    console.log(
      `${name} : ${setCachesAside(entry.target)} réponses en cache mises de côté`
    );
  }
  const ids = todo.map((c) => c.name).join(',');
  run(['scripts/generate-horizons-ephemerides.mjs', '--only', ids]);
  const after = readManifest();
  for (const { name } of todo) {
    const d = compareTrajectories(before[name], load(after[name]), Date.now());
    console.log(
      `${name} : ${d.common} nœuds communs, passé à ${d.past.toFixed(1)} km près, prédiction changée de ${d.future.toFixed(1)} km`
    );
    for (const { km, day: when } of findJumps(load(after[name])).slice(0, 5))
      console.log(
        `   saut de ${Math.round(km)} km le ${when} : près d'une planète c'est sa gravité, ailleurs un défaut de la source, à noter en tête de scripts/horizons-spacecraft.json`
      );
    if (d.past > PAST_KM)
      console.log(
        `   À RELIRE : le passé a bougé de plus de ${PAST_KM} km, les textes et les visites qui citent cette sonde aussi`
      );
  }
  // Le premier relevé sort en code 1 quand des rencontres n'ont pas encore leur segment : c'est son plan que l'étape suivante lit.
  run(['scripts/measure-flybys.mjs', '--write', '--only', ids], true);
  // Un relevé peut changer le plan qu'il vient de confirmer (un pas plus fin, un segment de détail) : on rejoue jusqu'au repos.
  for (let turn = 0; ; turn++) {
    run([
      'scripts/generate-horizons-ephemerides.mjs',
      '--only',
      ids,
      '--with-segments',
    ]);
    run(['scripts/measure-flybys.mjs', '--write', '--only', ids]);
    const late = unsettledSegments(
      JSON.parse(readFileSync(join(ROOT, PLAN), 'utf8')).encounters,
      readManifest()
    );
    if (late.length === 0) break;
    if (turn === 2)
      throw new Error(`le plan ne se stabilise pas : ${late.join(', ')}`);
    console.log(`segments encore à livrer : ${late.join(', ')}`);
  }
  run(['scripts/derive-spacecraft-phases.mjs']);
  for (const file of [
    'generate-flyby-events',
    'generate-orbit-insertions',
    'generate-surface-contacts',
    'generate-perihelia',
    'generate-perijoves',
    'generate-search-index',
  ])
    run([`scripts/${file}.mjs`]);
  const files = Object.entries(readManifest())
    .filter(([key]) => todo.some((c) => key.split('--')[0] === c.name))
    .map(([, e]) => e.file);
  console.log(
    `RESTE : relire la fiche, \`node scripts/validate-against-horizons.mjs\`, le build et \`fingerprint:generated --write\`, puis envoyer sur galaxy-data, avant le manifeste :\n${files.join('\n')}`
  );
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  await main();
