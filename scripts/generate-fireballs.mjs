#!/usr/bin/env node
/* global AbortSignal, console, fetch, process */
/**
 * LES BOULES DE FEU (lot 42, 2027-01-01) : les plus gros météores vus par les capteurs du gouvernement américain depuis 1988, publiés par
 * le centre CNEOS du JPL. Instantané livré : l'application n'appelle jamais le JPL, qui n'envoie pas l'en-tête CORS.
 *
 *   node scripts/generate-fireballs.mjs [--check] [--refresh]
 *
 * Cache `.cache/fireballs/fireballs.json` ({ retrieved, body }) : la date de lecture est celle de la RÉPONSE. `--check` n'écrit rien et sort
 * en code 1 si le fichier livré a dérivé.
 *
 * CE QUI N'EST PAS GARDÉ, et compté dans le fichier :
 *  - `withoutPlace` : la source ne donne pas de lieu ;
 *  - `withoutPath` : la vitesse est donnée mais son vecteur la contredit de plus de 1 km/s, ou il MONTE (un météore ne monte pas) : la
 *    vitesse reste, la trajectoire non.
 *
 * TÉMOIN : Tcheliabinsk, le 15 février 2013, doit être l'événement le plus puissant, à sa place (54,8° N, 61,1° E).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public/assets/fireballs/events.json');
const CACHE = join(ROOT, '.cache/fireballs/fireballs.json');
const URL_API = 'https://ssd-api.jpl.nasa.gov/fireball.api?vel-comp=true';
const PAGE = 'https://cneos.jpl.nasa.gov/fireballs/';
const VERSION = '1.2';
const FIELDS =
  'date energy impact-e lat lat-dir lon lon-dir alt vel vx vy vz'.split(' ');
/** Écart admis entre la vitesse publiée et la longueur de son vecteur, km/s. */
const VECTOR_TOLERANCE = 1;

const fail = (message) => {
  console.error(`REFUSÉ : ${message}`);
  process.exit(1);
};

if (process.argv.includes('--refresh') || !existsSync(CACHE)) {
  const answer = await fetch(URL_API, {
    headers: { 'user-agent': 'small-body-catalogue/1.0' },
    signal: AbortSignal.timeout(60_000),
  });
  if (!answer.ok) fail(`la source répond ${answer.status}`);
  const body = await answer.json();
  mkdirSync(dirname(CACHE), { recursive: true });
  writeFileSync(
    CACHE,
    JSON.stringify({ retrieved: new Date().toISOString().slice(0, 10), body })
  );
}

const { retrieved, body } = JSON.parse(readFileSync(CACHE, 'utf8'));
if (body.signature?.version !== VERSION)
  fail(
    `version ${body.signature?.version}, ${VERSION} attendue : relire la documentation`
  );
if (FIELDS.some((name) => !body.fields.includes(name)))
  fail(`champs reçus : ${body.fields.join(', ')}`);
if (body.data.length !== Number(body.count)) fail('compte annoncé ≠ lignes');

const number = (text) => (text === null ? null : Number(text));
const signed = (text, direction, negative) =>
  text === null ? null : Number(text) * (direction === negative ? -1 : 1);

let withoutPlace = 0;
let withoutPath = 0;
const events = [];
for (const line of body.data) {
  const row = Object.fromEntries(body.fields.map((f, i) => [f, line[i]]));
  const seconds = Date.parse(`${row.date.replace(' ', 'T')}Z`) / 1000;
  const lat = signed(row.lat, row['lat-dir'], 'S');
  const lon = signed(row.lon, row['lon-dir'], 'W');
  const kt = Number(row['impact-e']);
  if (!Number.isInteger(seconds) || !(kt > 0))
    fail(`ligne illisible : ${line}`);
  if (lat === null || lon === null) {
    withoutPlace++;
    continue;
  }
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180)
    fail(`lieu impossible : ${line}`);
  const event = [seconds, lat, lon, kt, number(row.alt), number(row.vel)];
  const vector = [row.vx, row.vy, row.vz].map(number);
  if (event[5] !== null && !vector.includes(null)) {
    const [la, lo] = [lat, lon].map((deg) => (deg * Math.PI) / 180);
    const climb =
      Math.cos(la) * (vector[0] * Math.cos(lo) + vector[1] * Math.sin(lo)) +
      vector[2] * Math.sin(la);
    if (
      climb < 0 &&
      Math.abs(Math.hypot(...vector) - event[5]) <= VECTOR_TOLERANCE
    )
      event.push(...vector);
    else withoutPath++;
  }
  events.push(event);
}
events.sort((a, b) => a[0] - b[0]);

const strongest = events.reduce((a, b) => (b[3] > a[3] ? b : a));
if (
  strongest[0] !== Date.parse('2013-02-15T03:20:26Z') / 1000 ||
  strongest[1] !== 54.8 ||
  strongest[2] !== 61.1
)
  fail(`Tcheliabinsk n'est plus le témoin attendu : ${strongest}`);

const head = {
  source: { publisher: 'NASA/JPL CNEOS', url: PAGE, api: URL_API },
  retrieved,
  records: body.data.length,
  withoutPlace,
  withoutPath,
};
const text = `${JSON.stringify(head, null, 2).slice(0, -2)},\n  "events": [\n${events
  .map((e) => `    ${JSON.stringify(e)}`)
  .join(',\n')}\n  ]\n}\n`;
console.log(
  `${body.data.length} événements lus le ${retrieved} ; ${events.length} avec un lieu, ${events.filter((e) => e.length > 6).length} avec une trajectoire, ${withoutPath} écartées`
);
if (process.argv.includes('--check')) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text)
    fail('public/assets/fireballs/events.json a dérivé');
  console.log('à jour');
} else {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, text);
  console.log(`écrit, ${text.length} caractères`);
}
