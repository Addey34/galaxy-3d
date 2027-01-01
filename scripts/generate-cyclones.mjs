#!/usr/bin/env node
/* global AbortSignal, console, fetch, process */
/**
 * LES CYCLONES (`pnpm cyclones:generate`, lot 59) : la route et le vent de tous ceux qui ont atteint la force d'un ouragan depuis 2000, l'année
 * où les satellites commencent à photographier chaque jour les nuages que Galaxy montre.
 *
 *   node scripts/generate-cyclones.mjs [--check] [--refresh]
 *
 * Écrit `public/assets/cyclones/tracks.json`. Cache `.cache/cyclones/` (un CSV de 145 Mo). `--check` n'écrit rien, code 1 si le fichier a dérivé.
 *
 * SOURCE : IBTrACS v04r01 (NOAA), dont on ne lit QUE les colonnes `USA_*`. Ce sont les relevés des services des États-Unis (National Hurricane
 * Center, Joint Typhoon Warning Center), qui couvrent tous les océans avec la même mesure, le vent soutenu pendant UNE minute ; les autres
 * agences moyennent sur deux, trois ou dix minutes, et leurs nombres ne se comparent pas. Travaux du gouvernement américain, domaine public.
 *
 * Les points livrés sont ceux de la route officielle, toutes les six heures ; les points intermédiaires d'IBTrACS sont interpolés par lui. Le
 * vent le plus fort compte aussi les instants ajoutés par l'agence (arrivée sur la côte).
 *
 * TÉMOINS : Katrina, Patricia et Haiyan ont le vent que leur rapport publie ; l'échelle de Saffir-Simpson est relue sur la page de la NOAA.
 */
import {
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/cyclones');
const OUT = join(ROOT, 'public/assets/cyclones/tracks.json');
const CSV =
  'https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/ibtracs.since1980.list.v04r01.csv';
const SCALE = 'https://www.nhc.noaa.gov/aboutsshws.php';
const NAMES = 'https://oceanservice.noaa.gov/facts/cyclone.html';
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');

const FROM = '2000';
const HURRICANE_KT = 64;
const STEP_MS = 6 * 3_600_000;
const EPOCH = Date.UTC(2000, 0, 1);
/** Le nom du phénomène change avec l'océan (page de la NOAA relue plus bas) : 0 ouragan, 1 typhon, 2 cyclone. */
const KIND = { NA: 0, EP: 0, WP: 1, SI: 2, SP: 2, NI: 2, SA: 2 };

const fail = (message) => {
  console.error(`REFUSÉ : ${message}`);
  process.exit(1);
};
async function cached(name, url) {
  const file = join(CACHE, name);
  if (refresh || !existsSync(file)) {
    const answer = await fetch(url, {
      headers: { 'user-agent': 'small-body-catalogue/1.0' },
      signal: AbortSignal.timeout(900_000),
    });
    if (!answer.ok) fail(`${url} : ${answer.status}`);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, new Uint8Array(await answer.arrayBuffer()));
  }
  return file;
}
const plain = (file) =>
  readFileSync(file, 'utf8')
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ');

/** Une ligne de CSV. IBTrACS n'emploie pas de guillemets ; s'il en venait, la lecture serait fausse : on s'arrête. */
function cells(line) {
  if (line.includes('"')) fail(`guillemets dans le CSV : ${line.slice(0, 80)}`);
  return line.split(',');
}

async function read(file) {
  const storms = new Map();
  let at = null;
  for await (const line of createInterface({
    input: createReadStream(file),
    crlfDelay: Infinity,
  })) {
    if (!at) {
      at = Object.fromEntries(cells(line).map((name, i) => [name, i]));
      for (const name of ['SID', 'NAME', 'BASIN', 'ISO_TIME', 'USA_WIND'])
        if (at[name] === undefined) fail(`colonne ${name} absente`);
      continue;
    }
    if (!/^\d{4}/.test(line) || line.slice(0, 4) < FROM) continue;
    const row = cells(line);
    const get = (name) => row[at[name]].trim();
    if (!get('USA_LAT') || !get('USA_WIND')) continue;
    const sid = get('SID');
    if (!storms.has(sid)) storms.set(sid, []);
    storms.get(sid).push({
      name: get('NAME'),
      basin: get('BASIN'),
      time: Date.parse(`${get('ISO_TIME').replace(' ', 'T')}Z`),
      lat: Number(get('USA_LAT')),
      lon: Number(get('USA_LON')),
      wind: Number(get('USA_WIND')),
      record: get('USA_RECORD') !== '',
      land: get('DIST2LAND') === '0',
      provisional: get('TRACK_TYPE').includes('PROVISIONAL'),
    });
  }
  return storms;
}

/** « KATRINA » → « Katrina » ; une tempête que deux services ont nommée garde les deux noms. */
const title = (name) =>
  /^(UNNAMED|NOT_NAMED)$/.test(name)
    ? ''
    : name
        .split(':')
        .map((part) =>
          part
            .toLowerCase()
            .replace(/(^|[-\s])\p{L}/gu, (letter) => letter.toUpperCase())
        )
        .join(' / ');

let filled = 0;
/** Un relevé provisoire saute parfois un point : il est tracé en ligne droite, sur un jour et demi au plus, et compté. */
function withoutGaps(points) {
  const out = points.slice(0, 1);
  for (const next of points.slice(1)) {
    const from = out.at(-1);
    const steps = (next.time - from.time) / STEP_MS;
    if (steps > 6) fail(`${next.name} : ${steps * 6} heures sans relevé`);
    const turn = Math.round((from.lon - next.lon) / 360) * 360;
    for (let i = 1; i < steps; i++) {
      const mix = (a, b) => a + ((b - a) * i) / steps;
      filled++;
      out.push({
        ...from,
        time: from.time + i * STEP_MS,
        lat: mix(from.lat, next.lat),
        lon: mix(from.lon, next.lon + turn),
        wind: Math.round(mix(from.wind, next.wind)),
      });
    }
    out.push(next);
  }
  return out;
}

function encode(rows) {
  const official = rows.filter(
    ({ time, record }) => time % STEP_MS === 0 || record
  );
  const peak = Math.max(...official.map(({ wind }) => wind));
  const points = withoutGaps(rows.filter(({ time }) => time % STEP_MS === 0));
  if (peak < HURRICANE_KT || points.length < 3) return null;
  const strongest = points.reduce((a, b) => (b.wind > a.wind ? b : a));
  const land = Math.max(0, ...rows.filter((r) => r.land).map((r) => r.wind));
  const track = [];
  let [lat, lon, wind] = [0, 0, 0];
  points.forEach((point, i) => {
    const la = Math.round(point.lat * 10);
    let lo = Math.round(point.lon * 10);
    // La route ne saute pas d'un tour au passage du 180e méridien.
    if (i) lo += Math.round((lon - lo) / 3600) * 3600;
    if (i && Math.hypot(la - lat, lo - lon) > 120)
      fail(
        `${point.name} : un saut de ${Math.hypot(la - lat, lo - lon) / 10}°`
      );
    track.push(la - lat, lo - lon, point.wind - wind);
    [lat, lon, wind] = [la, lo, point.wind];
  });
  return [
    title(strongest.name),
    KIND[strongest.basin] ?? fail(`bassin ${strongest.basin}`),
    (points[0].time - EPOCH) / STEP_MS,
    peak,
    land,
    points.some(({ provisional }) => provisional) ? 1 : 0,
    track,
  ];
}

const csv = await cached('since1980.csv', CSV);
const scale = plain(await cached('scale.html', SCALE));
for (const said of [
  '64-82 kt',
  '83-95 kt',
  '96-112 kt',
  '113-136 kt',
  '137 kt or higher',
])
  if (!scale.includes(said))
    fail(`l'échelle de la NOAA ne dit plus « ${said} »`);
const naming = plain(await cached('names.html', NAMES));
if (
  !/only difference between a hurricane and a typhoon is the location/.test(
    naming
  )
)
  fail('la phrase de la NOAA sur les noms a changé');

const storms = [...(await read(csv)).values()]
  .map(encode)
  .filter(Boolean)
  .sort((a, b) => a[2] - b[2] || a[0].localeCompare(b[0]));

const yearOf = ([, , start]) =>
  new Date(EPOCH + start * STEP_MS).getUTCFullYear();
for (const [name, year, kt] of [
  ['Katrina', 2005, 150],
  ['Patricia', 2015, 185],
  ['Haiyan', 2013, 170],
]) {
  const found = storms.filter((s) => s[0] === name && yearOf(s) === year);
  if (found.length !== 1 || found[0][3] !== kt)
    fail(`témoin ${name} ${year} : ${found.map((s) => s[3]).join(', ')} nœuds`);
}

const retrieved = statSync(csv).mtime.toISOString().slice(0, 10);
const text = `${JSON.stringify({
  source: {
    publisher: 'NOAA NCEI',
    title: 'IBTrACS v04r01',
    url: 'https://doi.org/10.25921/82ty-9e16',
    agencies: 'NOAA National Hurricane Center, Joint Typhoon Warning Center',
  },
  scale: SCALE,
  names: NAMES,
  retrieved,
}).slice(
  0,
  -1
)},"storms":[\n${storms.map((s) => JSON.stringify(s)).join(',\n')}\n]}\n`;
console.log(
  `${storms.length} cyclones, ${storms.reduce((n, s) => n + s[6].length / 3, 0)} points dont ${filled} comblés, ${text.length} o`
);
if (check) {
  const same = existsSync(OUT) && readFileSync(OUT, 'utf8') === text;
  console.log(same ? 'à jour' : 'DÉRIVE');
  process.exit(same ? 0 : 1);
}
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, text);
