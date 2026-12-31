#!/usr/bin/env node
/* global console, process, URLSearchParams */
/**
 * LES TRAJECTOIRES DES SONDES ET DES PETITS CORPS SONT-ELLES ENCORE CELLES QU'HORIZONS SERT ?
 *
 * Le 2026-12-23, Hera était à Didymos depuis sept semaines et Galaxy la faisait disparaître le
 * 3 novembre ; Hayabusa2 disparaissait depuis le 24 novembre. Horizons servait la suite des deux,
 * et rien ne le signalait : une trajectoire s'arrête où la source s'arrêtait le jour de la lecture,
 * et seule celle de BepiColombo était relue. Deux questions par sonde héliocentrique du manifeste :
 *   - PLUS LONGUE : Horizons va-t-il au moins `LONGER_DAYS` plus loin que le fichier, alors que
 *     celui-ci s'arrête dans moins d'un an, ou s'est déjà arrêté ? Au-delà d'un an, rien ne presse
 *     et le dire chaque semaine éteindrait l'alarme.
 *   - RÉVISÉE : aux nœuds mêmes du fichier (aucune interpolation), aujourd'hui, à trois mois, six
 *     mois et un an, la position a-t-elle bougé de plus de `REVISED_KM` ? Une prédiction change
 *     avec les manœuvres.
 *
 * Les PETITS CORPS répondent à la seconde question seulement. Ils ne manœuvrent pas : leur position ne bouge que si le JPL
 * recalcule l'orbite, et l'écart se voit alors aux BOUTS du fichier bien avant de se voir aujourd'hui. Le JPL a recalculé Quaoar
 * le 2026-10-09 : 60 km d'écart ce mois-ci, 1 163 en 1900. On compare donc aussi le début, la fin et les quarts, au seuil
 * `REVISED_BODY_KM`. Une comète garde les échéances et le seuil des sondes : le JPL rajuste la sienne à chaque passage, et le
 * dire chaque semaine éteindrait l'alarme. Là où le fichier porte l'orbite d'une mission (`primary` du manifeste), c'est elle
 * qu'on redemande.
 *
 * Une requête à la fois : Horizons refuse les requêtes simultanées, et un refus se lirait comme une
 * réponse. `--check` est accepté parce que `check-data-drift.mjs` l'ajoute ; rien n'est écrit.
 * Codes : 0 à jour, 1 dérive (« a dérivé ») ou lecture impossible (une exception).
 *
 *   pnpm ephemeris:coverage
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchPatiently } from './lib/patient-fetch.mjs';

const DIR = resolve(
  dirname(fileURLToPath(import.meta.url)),
  '../public/assets/ephemerides'
);
const API = 'https://ssd.jpl.nasa.gov/api/horizons.api';
const DAY_MS = 86_400_000;
const AU_KM = 149_597_870.7;
const LONGER_DAYS = 30;
const SOON_DAYS = 365;
/** Une fin à moins de trois semaines : une semaine de plus suffit alors à prévenir, sans quoi la sonde quitterait la scène en silence. */
const URGENT_DAYS = 21;
const URGENT_GAIN_DAYS = 6;
const REVISED_KM = 1000;
const REVISED_BODY_KM = 500;
const LOOK_AHEAD_DAYS = [0, 90, 180, 365];
const MONTHS = 'JANFEBMARAPRMAYJUNJULAUGSEPOCTNOVDEC';

/**
 * La fin de la trajectoire servie (ms), lue dans le refus qu'Horizons oppose à une date lointaine.
 * `Infinity` s'il sert cette date ; lève sur toute autre réponse, qui n'est pas une fin.
 */
export function servedEndMs(text) {
  if (text.includes('$$SOE')) return Infinity;
  const m =
    /No ephemeris for target "[^"]*" after A\.D\. (\d{4})-([A-Z]{3})-(\d{2}) (\d{2}):(\d{2})/.exec(
      text
    );
  if (!m)
    throw new Error(
      `réponse d'Horizons sans fin de trajectoire : ${text.trim().slice(0, 300)}`
    );
  return Date.UTC(
    Number(m[1]),
    MONTHS.indexOf(m[2]) / 3,
    Number(m[3]),
    Number(m[4]),
    Number(m[5])
  );
}

/**
 * Les missions finies qu'Horizons PROLONGE au-delà de leur fin réelle : la suite servie n'est pas
 * un vol. DART, détruite à l'impact du 2022-09-26 23:14:24 UTC, y reste posée sur Dimorphos
 * jusqu'en 2099 ; Dawn, muette depuis le 2018-10-31, y tourne autour de Cérès jusqu'en 2043 sur une
 * prédiction dont l'en-tête dit qu'elle ignore les événements de la fin de mission ; Galileo traverse
 * Jupiter, MESSENGER passe sous le sol de Mercure et continue, NEAR reste posée sur Éros. Une sonde n'entre ici que si son fichier s'arrête exprès à la fin de la mission.
 */
export const ENDED = {
  dart: 'impact sur Dimorphos',
  dawn: 'plus de carburant, dernier contact manqué',
  galileo: 'détruite dans l’atmosphère de Jupiter',
  messenger: 'impact sur Mercure',
  'near-shoemaker': 'posée sur Éros, dernier contact le 2001-02-28',
  akatsuki:
    'plus de contact depuis avril 2024 ; Horizons la fait sauter de 450 millions de km le 2025-07-30 à 22 h 30',
  insight: 'posée sur Mars',
  curiosity: 'posée sur Mars',
  perseverance: 'posée sur Mars',
  spirit: 'posée sur Mars',
  opportunity: 'posée sur Mars',
  'phoenix-lander': 'posée sur Mars',
  'mars-pathfinder': 'posée sur Mars',
  'chandrayaan-3': 'posée sur la Lune, sa descente est une prévision du JPL',
  slim: 'positions défectueuses après le 2023-12-25, le JPL le dit dans son en-tête',
  lcross: 'écrasée sur la Lune',
  ladee: 'écrasée sur la Lune',
  'galileo-probe': 'plongée dans Jupiter',
  'mars-orbiter-mission': 'plus de contact depuis avril 2022, mission close',
  maven: 'plus de contact depuis le 2025-12-06, orbite modifiée',
  'stereo-b': 'mission close le 2018-10-17, prédiction qui saute ensuite',
  'genesis-capsule': 'rentrée dans l’atmosphère de la Terre',
  'stardust-capsule': 'rentrée dans l’atmosphère de la Terre',
  'osiris-rex-capsule': 'rentrée dans l’atmosphère de la Terre',
  snoopy: 'le JPL ne sert que cinq jours, reconstitués en 2012',
  integral:
    'éléments publics après janvier 2005, qui sautent (mesuré le 2026-12-31)',
  iue: 'éléments publics qui sautent de plus d’un million de km en août 1990 (mesuré le 2026-12-31) ; éteinte en 1996',
  halca: 'opérations closes le 2005-11-30',
};

/**
 * Les TROUS d'Horizons : la réponse y est une position FIGÉE par rapport à la Terre, puis nulle, servie sans un mot d'avertissement
 * (lu le 2026-12-30). Le fichier de Galaxy s'arrête avant, et le guetteur ne parle que lorsque la sonde bouge de nouveau dans le trou :
 * l'instant donné est au milieu de lui (`roman: '2026-12-31 12:00'` jusqu'au 2026-12-31, où le JPL l'a comblé). Vide aujourd'hui.
 */
export const HOLES = {};

/** Une source figée rend deux fois la même position, à deux heures d'écart, vue de la Terre. */
export const isFrozen = ([a, b]) => a.every((x, i) => x === b[i]);

/** Horizons sert-il une suite dont Galaxy a besoin maintenant ? */
export const isLonger = (fileEndMs, servedMs, nowMs) =>
  (servedMs - fileEndMs >= LONGER_DAYS * DAY_MS &&
    fileEndMs - nowMs < SOON_DAYS * DAY_MS) ||
  (servedMs - fileEndMs >= URGENT_GAIN_DAYS * DAY_MS &&
    fileEndMs - nowMs < URGENT_DAYS * DAY_MS);

/** Les nœuds du fichier à comparer : ceux des échéances que le fichier ET Horizons couvrent. */
export function nodesToCompare(entry, servedMs, nowMs) {
  const nodes = LOOK_AHEAD_DAYS.map((days) =>
    Math.round(
      ((nowMs + days * DAY_MS) / DAY_MS + 2440587.5 - entry.startJdTdb) /
        entry.stepDays
    )
  ).filter(
    (k) =>
      k >= 0 &&
      k < entry.sampleCount &&
      (entry.startJdTdb + k * entry.stepDays - 2440587.5) * DAY_MS < servedMs
  );
  return [...new Set(nodes)];
}

/** Positions (UA) d'une table de vecteurs CSV, dans l'ordre des dates. */
export function parsePositions(text) {
  const from = text.indexOf('$$SOE');
  const to = text.indexOf('$$EOE');
  if (from < 0 || to < 0)
    throw new Error(`Horizons sans table : ${text.trim().slice(0, 300)}`);
  return text
    .slice(from + 5, to)
    .trim()
    .split('\n')
    .map((line) => line.split(',').slice(2, 5).map(Number));
}

/** Ce que le fichier porte à cette date : l'orbite de la mission là où il l'a prise, sinon sa cible ordinaire. */
export const targetAt = ({ target, primary }, jd) =>
  primary && jd >= primary.fromJdTdb && jd <= primary.toJdTdb
    ? primary.target
    : target;

/** Un petit corps qui n'est pas une comète (numéros 90000000 et suivants d'Horizons). */
export const isSteady = (target) => /^\d{1,7};$/.test(target);

/** Les nœuds d'un corps qui ne manœuvre pas : le début du fichier, ses quarts, aujourd'hui et sa fin. */
export const nodesAcross = (entry, nowMs) => {
  const last = entry.sampleCount - 1;
  return [
    ...[0, 0.25, 0.5, 0.75, 1].map((part) => Math.round(part * last)),
    ...nodesToCompare(entry, Infinity, nowMs).slice(0, 1),
  ]
    .filter((k, i, all) => all.indexOf(k) === i)
    .sort((a, b) => a - b);
};

async function ask(params) {
  const url = `${API}?${new URLSearchParams({ format: 'text', OBJ_DATA: 'NO', MAKE_EPHEM: 'YES', EPHEM_TYPE: 'VECTORS', CENTER: "'500@10'", ...params })}`;
  const { ok, status, body } = await fetchPatiently(url);
  if (!ok) throw new Error(`Horizons HTTP ${status} : ${body.slice(0, 200)}`);
  return body;
}

/** Les trajectoires autour du Soleil à relire : les sondes (numéro négatif), puis les petits corps (numéro suivi de « ; »). */
export function watchedTrajectories(bodies) {
  const round = Object.entries(bodies).filter(
    ([, e]) => e.center === 'sun' && !e.segmentOf
  );
  return {
    probes: round.filter(([, e]) => /^-\d+$/.test(e.target)),
    smallBodies: round.filter(([, e]) => /;$/.test(e.target)),
  };
}

async function driftOf(name, entry, nowMs, probe) {
  const COMMAND = `'${entry.target}'`;
  // Horizons sert un petit corps bien au-delà de 2100 : rien à demander sur sa fin.
  const served = probe
    ? servedEndMs(
        await ask({
          COMMAND,
          START_TIME: "'2099-12-30'",
          STOP_TIME: "'2099-12-31'",
        })
      )
    : Infinity;
  const fileEnd =
    (entry.startJdTdb + (entry.sampleCount - 1) * entry.stepDays - 2440587.5) *
    DAY_MS;
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  const found = [];
  const hole =
    probe &&
    name in HOLES &&
    isFrozen(
      parsePositions(
        await ask({
          COMMAND,
          CENTER: "'500@399'",
          START_TIME: `'${HOLES[name]}'`,
          STOP_TIME: `'${HOLES[name].replace('12:00', '14:00')}'`,
          STEP_SIZE: "'2 h'",
          VEC_TABLE: '1',
          CSV_FORMAT: 'YES',
        })
      )
    );
  if (hole) console.log(`${name} : Horizons est encore figé le ${HOLES[name]}`);
  if (probe && !hole && !(name in ENDED) && isLonger(fileEnd, served, nowMs))
    found.push(
      `s'arrête le ${day(fileEnd)}, Horizons sert ${served === Infinity ? 'au-delà de 2099' : `jusqu'au ${day(served)}`} (borne \`stopTime\` du générateur)`
    );
  const steady = isSteady(entry.target);
  const nodes = steady
    ? nodesAcross(entry, nowMs)
    : nodesToCompare(entry, served, nowMs);
  if (nodes.length > 0) {
    const jds = nodes.map((k) => entry.startJdTdb + k * entry.stepDays);
    const rows = [];
    for (const target of new Set(jds.map((jd) => targetAt(entry, jd)))) {
      const mine = jds.filter((jd) => targetAt(entry, jd) === target);
      const got = parsePositions(
        await ask({
          COMMAND: `'${target}'`,
          TLIST: mine.map((jd) => `'${jd}'`).join(' '),
          REF_PLANE: 'ECLIPTIC',
          REF_SYSTEM: 'ICRF',
          OUT_UNITS: 'AU-D',
          VEC_TABLE: '1',
          VEC_CORR: 'NONE',
          CSV_FORMAT: 'YES',
        })
      );
      got.forEach((row, i) => (rows[jds.indexOf(mine[i])] = row));
    }
    if (rows.length !== nodes.length)
      throw new Error(`${name} : ${rows.length} positions sur ${nodes.length}`);
    const bytes = readFileSync(join(DIR, entry.file));
    const off = nodes.map((k, i) => {
      const at = (c) => bytes.readDoubleLE((k * 6 + c) * 8);
      return AU_KM * Math.hypot(...rows[i].map((x, c) => x - at(c)));
    });
    const worst = off.indexOf(Math.max(...off));
    if (off[worst] > (steady ? REVISED_BODY_KM : REVISED_KM))
      found.push(
        `révisée : ${Math.round(off[worst])} km d'écart le ${day((jds[worst] - 2440587.5) * DAY_MS)}`
      );
    console.log(
      `${name} : fin ${day(fileEnd)}, écart au plus ${off[worst].toFixed(1)} km`
    );
  } else console.log(`${name} : fin ${day(fileEnd)}, trajectoire close`);
  return found.map((why) => `  ${name} ${why}`);
}

async function main() {
  const { bodies } = JSON.parse(
    readFileSync(join(DIR, 'manifest.json'), 'utf8')
  );
  const { probes, smallBodies } = watchedTrajectories(bodies);
  if (probes.length < 10 || smallBodies.length < 10)
    throw new Error(
      `${probes.length} sondes et ${smallBodies.length} petits corps lus dans le manifeste`
    );
  const nowMs = Date.now();
  const drift = [];
  for (const [name, entry] of probes)
    drift.push(...(await driftOf(name, entry, nowMs, true)));
  for (const [name, entry] of smallBodies)
    drift.push(...(await driftOf(name, entry, nowMs, false)));
  if (drift.length === 0) {
    console.log(`${probes.length + smallBodies.length} trajectoires, à jour`);
    return;
  }
  console.log(
    `${drift.length} trajectoire(s) a dérivé. Remède, pour une sonde : pnpm ephemeris:extend --write <nom> ; sinon, docs/ARCHITECTURE.md § « Quand une trajectoire de sonde change ».\n${drift.join('\n')}`
  );
  process.exitCode = 1;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  await main();
