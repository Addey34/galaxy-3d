#!/usr/bin/env node
/* global console, process, URLSearchParams */
/**
 * LES TRAJECTOIRES DES SONDES SONT-ELLES ENCORE CELLES QU'HORIZONS SERT ?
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
const REVISED_KM = 1000;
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
};

/** Horizons sert-il une suite dont Galaxy a besoin maintenant ? */
export const isLonger = (fileEndMs, servedMs, nowMs) =>
  servedMs - fileEndMs >= LONGER_DAYS * DAY_MS &&
  fileEndMs - nowMs < SOON_DAYS * DAY_MS;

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

async function ask(params) {
  const url = `${API}?${new URLSearchParams({ format: 'text', OBJ_DATA: 'NO', MAKE_EPHEM: 'YES', EPHEM_TYPE: 'VECTORS', CENTER: "'500@10'", ...params })}`;
  const { ok, status, body } = await fetchPatiently(url);
  if (!ok) throw new Error(`Horizons HTTP ${status} : ${body.slice(0, 200)}`);
  return body;
}

async function driftOf(name, entry, nowMs) {
  const COMMAND = `'${entry.target}'`;
  const served = servedEndMs(
    await ask({
      COMMAND,
      START_TIME: "'2099-12-30'",
      STOP_TIME: "'2099-12-31'",
    })
  );
  const fileEnd =
    (entry.startJdTdb + (entry.sampleCount - 1) * entry.stepDays - 2440587.5) *
    DAY_MS;
  const day = (ms) => new Date(ms).toISOString().slice(0, 10);
  const found = [];
  if (!(name in ENDED) && isLonger(fileEnd, served, nowMs))
    found.push(
      `s'arrête le ${day(fileEnd)}, Horizons sert ${served === Infinity ? 'au-delà de 2099' : `jusqu'au ${day(served)}`} (borne \`stopTime\` du générateur)`
    );
  const nodes = nodesToCompare(entry, served, nowMs);
  if (nodes.length > 0) {
    const jds = nodes.map((k) => entry.startJdTdb + k * entry.stepDays);
    const rows = parsePositions(
      await ask({
        COMMAND,
        TLIST: jds.map((jd) => `'${jd}'`).join(' '),
        REF_PLANE: 'ECLIPTIC',
        REF_SYSTEM: 'ICRF',
        OUT_UNITS: 'AU-D',
        VEC_TABLE: '1',
        VEC_CORR: 'NONE',
        CSV_FORMAT: 'YES',
      })
    );
    if (rows.length !== nodes.length)
      throw new Error(`${name} : ${rows.length} positions sur ${nodes.length}`);
    const bytes = readFileSync(join(DIR, entry.file));
    const off = nodes.map((k, i) => {
      const at = (c) => bytes.readDoubleLE((k * 6 + c) * 8);
      return AU_KM * Math.hypot(...rows[i].map((x, c) => x - at(c)));
    });
    const worst = off.indexOf(Math.max(...off));
    if (off[worst] > REVISED_KM)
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
  const probes = Object.entries(bodies).filter(
    ([, e]) => /^-\d+$/.test(e.target) && e.center === 'sun' && !e.segmentOf
  );
  if (probes.length < 10)
    throw new Error(`${probes.length} sondes lues dans le manifeste`);
  const nowMs = Date.now();
  const drift = [];
  for (const [name, entry] of probes)
    drift.push(...(await driftOf(name, entry, nowMs)));
  if (drift.length === 0) {
    console.log(`${probes.length} trajectoires, à jour`);
    return;
  }
  console.log(
    `${drift.length} trajectoire(s) de sonde a dérivé. Remède : pnpm ephemeris:generate --only <sonde>, puis les étapes de docs/ARCHITECTURE.md § « Quand une trajectoire de sonde change ».\n${drift.join('\n')}`
  );
  process.exitCode = 1;
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
)
  await main();
