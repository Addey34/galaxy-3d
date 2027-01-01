#!/usr/bin/env node
/* global AbortSignal, console, fetch, process, URL */
/**
 * LES PASSAGES DEVANT LE SOLEIL DE 1600 À 2200 (lot 65) : Mercure et Vénus vus de la Terre, la Terre vue de Mars.
 *
 *   node scripts/generate-sun-transits.mjs            écrit src/config/sunTransits.json
 *   node scripts/generate-sun-transits.mjs --check    relit le cache et compare, code 1 si dérive
 *   node scripts/generate-sun-transits.mjs --refresh  interroge de nouveau JPL Horizons
 *
 * POURQUOI UNE CORRECTION. `astronomy-engine`, que l'application porte, abrège la théorie des planètes : il place Mercure jusqu'à une
 * douzaine de secondes d'angle trop loin du centre du Soleil. C'est invisible partout ailleurs. Ici, cela retire à Vénus son passage entier de
 * 1631 et décale de dix minutes celui de Mercure en 1937. On demande donc au JPL la vraie place des deux mondes au milieu de chaque passage,
 * et on garde l'ÉCART, en dix-millionièmes d'unité astronomique, repère équatorial J2000. Il ne bouge pas en six heures.
 *
 * LA LISTE, elle, se trouve avec `astronomy-engine` seul : un balayage de chaque conjonction. `src/config/sunTransits.test.ts` la confronte aux
 * deux catalogues de la NASA.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { AstroTime, HelioVector } from 'astronomy-engine';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src/config/sunTransits.json');
const CACHE = join(ROOT, '.cache/sun-transits/horizons.json');
const API = 'https://ssd.jpl.nasa.gov/api/horizons.api';
const CHECK = process.argv.includes('--check');
const REFRESH = process.argv.includes('--refresh');

const AU_KM = 149_597_870.7;
const LIGHT_DAYS = 499.004784 / 86_400;
const J2000 = 2_451_545;
const UNIX_JD = 2_440_587.5;
const SUN_KM = 695_700;
const KM = { Mercury: 2439.7, Venus: 6051.8, Earth: 6371 };
const CODE = { Mercury: '199', Venus: '299', Earth: '399', Mars: '499' };
const NAME = { 199: 'Mercury', 299: 'Venus', 399: 'Earth', 499: 'Mars' };
const UNIT = 1e7;

const jdOf = (iso) => Date.parse(iso) / 864e5 + UNIX_JD;
/** La place d'un monde depuis le Soleil à un jour julien TDB. */
const helio = (body, jd) => {
  const v = HelioVector(body, AstroTime.FromTerrestrialTime(jd - J2000));
  return [v.x, v.y, v.z];
};
const sub = (a, b) => a.map((v, i) => v - b[i]);
const norm = (v) => Math.hypot(...v);
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);

/** La planète vue au moment où sa lumière est partie, et le retard en jours. */
function seen(planet, eye, jd) {
  let late = 0;
  let to = [0, 0, 0];
  for (let i = 0; i < 3; i++) {
    to = sub(helio(planet, jd - late), eye);
    late = norm(to) * LIGHT_DAYS;
  }
  return { to, late };
}

/** L'angle entre le centre du Soleil et la planète, compté en sommes des deux rayons : sous 1, elle touche le disque. */
function closeness(planet, from, jd) {
  const eye = helio(from, jd);
  const { to } = seen(planet, eye, jd);
  const sun = eye.map((v) => -v);
  const [far, near] = [norm(sun), norm(to)];
  if (dot(to, sun) / far > far || dot(to, sun) < 0) return Infinity;
  const angle = Math.acos(Math.min(1, dot(to, sun) / far / near));
  return (
    angle /
    (Math.asin(SUN_KM / AU_KM / far) + Math.asin(KM[planet] / AU_KM / near))
  );
}

function scan(planet, from) {
  const found = [];
  const step = 2;
  const end = jdOf('2201-01-01');
  let [a, b] = [Infinity, Infinity];
  for (let jd = jdOf('1600-01-01'); jd < end; jd += step) {
    const c = closeness(planet, from, jd);
    if (b < a && b <= c && b < 60) {
      let [low, high] = [jd - 2 * step, jd];
      while (high - low > 1e-4) {
        const third = (high - low) / 3;
        if (
          closeness(planet, from, low + third) <
          closeness(planet, from, high - third)
        )
          high -= third;
        else low += third;
      }
      const middle = (low + high) / 2;
      if (closeness(planet, from, middle) < 1) found.push(middle);
    }
    [a, b] = [b, c];
  }
  return found;
}

/** Une adresse trop longue reçoit un 502 : trente jours par demande, une demande à la fois. */
async function ask(command, days) {
  const out = [];
  for (let i = 0; i < days.length; i += 30)
    out.push(...(await askSome(command, days.slice(i, i + 30))));
  return out;
}

/** Les positions du JPL depuis le centre du Soleil, aux jours demandés (TDB), dans l'ordre demandé. */
async function askSome(command, days) {
  const url = new URL(API);
  const params = {
    format: 'json',
    COMMAND: `'${command}'`,
    EPHEM_TYPE: 'VECTORS',
    CENTER: "'500@10'",
    TLIST: days.map((d) => `'${d.toFixed(7)}'`).join(' '),
    TLIST_TYPE: 'JD',
    REF_PLANE: "'FRAME'",
    OUT_UNITS: "'AU-D'",
    VEC_TABLE: "'1'",
    CSV_FORMAT: "'YES'",
    OBJ_DATA: "'NO'",
  };
  for (const [key, value] of Object.entries(params))
    url.searchParams.set(key, value);
  const response = await fetch(url, {
    headers: { 'user-agent': 'small-body-catalogue/1.0' },
    signal: AbortSignal.timeout(120_000),
  });
  if (!response.ok) throw new Error(`Horizons : HTTP ${response.status}`);
  const { result = '' } = await response.json();
  const target = /Target body name:\s*(\w+)/.exec(result)?.[1];
  if (target !== NAME[command])
    throw new Error(`Horizons a répondu « ${target} » à ${command}`);
  const rows = (result.split('$$SOE')[1] ?? '')
    .split('$$EOE')[0]
    .trim()
    .split('\n')
    .map((line) => line.split(',').map((cell) => cell.trim()));
  return days.map((day) => {
    const row = rows.find((cells) => Math.abs(Number(cells[0]) - day) < 1e-5);
    if (!row) throw new Error(`Horizons : rien pour ${command} au ${day}`);
    return row.slice(2, 5).map(Number);
  });
}

const wanted = [
  ['venus', 'Venus', 'Earth'],
  ['mercury', 'Mercury', 'Earth'],
  ['earth', 'Earth', 'Mars'],
].map(([id, planet, from]) => ({
  id,
  planet,
  from,
  days: scan(planet, from).map((jd) => Math.round(jd * 1e5) / 1e5),
}));

let kept = existsSync(CACHE) ? JSON.parse(readFileSync(CACHE, 'utf8')) : null;
if (!kept && CHECK) throw new Error(`cache absent : ${CACHE}`);
const key = JSON.stringify(wanted.map(({ days }) => days));
if (REFRESH || !kept || kept.key !== key) {
  if (CHECK) throw new Error('le balayage ne rend plus les mêmes passages');
  const answers = {};
  for (const { id, planet, from, days } of wanted) {
    const lates = days.map((jd) => jd - seen(planet, helio(from, jd), jd).late);
    answers[id] = {
      viewer: await ask(CODE[from], days),
      planet: await ask(CODE[planet], lates),
    };
  }
  kept = { key, retrieved: new Date().toISOString().slice(0, 10), answers };
  mkdirSync(dirname(CACHE), { recursive: true });
  writeFileSync(CACHE, JSON.stringify(kept));
}

const offset = (truth, own) =>
  sub(truth, own).map((v) => Math.round(v * UNIT) || 0);
const transits = {};
for (const { id, planet, from, days } of wanted)
  transits[id] = days.map((jd, i) => {
    const eye = helio(from, jd);
    const { late } = seen(planet, eye, jd);
    const minute = Math.round((jd - UNIX_JD) * 1440) * 60_000;
    return [
      new Date(minute).toISOString().slice(0, 16),
      ...offset(kept.answers[id].planet[i], helio(planet, jd - late)),
      ...offset(kept.answers[id].viewer[i], eye),
    ];
  });

const body = `{
  "source": "${API}",
  "retrieved": "${kept.retrieved}",
${Object.entries(transits)
  .map(
    ([id, rows]) =>
      `  "${id}": [\n${rows.map((row) => `    ${JSON.stringify(row)}`).join(',\n')}\n  ]`
  )
  .join(',\n')}
}
`;
const counts = Object.entries(transits)
  .map(([id, rows]) => `${id} ${rows.length}`)
  .join(', ');
const worst = Math.max(
  ...Object.values(transits)
    .flat()
    .flatMap((row) => row.slice(1).map(Math.abs))
);
console.log(`passages : ${counts} ; plus grand écart ${worst / 10} µUA`);
if (CHECK) {
  if (readFileSync(OUT, 'utf8') !== body) {
    console.error(`${OUT} n'est plus ce que rend le script`);
    process.exit(1);
  }
  console.log('src/config/sunTransits.json à jour');
} else {
  writeFileSync(OUT, body);
}
