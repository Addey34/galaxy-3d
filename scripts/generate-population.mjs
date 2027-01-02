#!/usr/bin/env node
/* global AbortSignal, Buffer, console, fetch, process */
/**
 * LA TERRE SE REMPLIT (lot 80) : les humains sur le globe depuis 12 000 ans → `public/assets/population/`. `pnpm population:generate`,
 * `--check`, `--refresh`.
 *
 * HYDE 3.3 (Klein Goldewijk et al., université d'Utrecht, CC BY) : le nombre d'habitants de chaque carré de 5 minutes d'arc, reconstruit. Son
 * serveur oppose un contrôle aux scripts : on lit la copie que pastclim en publie sur Zenodo.
 *
 * DEUX FICHIERS. `index.json` : un point par million de personnes, avec l'étape où il apparaît et celle où il disparaît. Un point déjà posé reste
 * tant que sa région n'en a pas un de trop, sinon ils sauteraient d'une étape à l'autre. `people.webp` : les habitants par case d'un demi-degré,
 * pour répondre à l'endroit touché.
 *
 * TÉMOINS. Le total de chaque étape est celui de HYDE ; les Amériques de 1500 sont dans la fourchette d'un autre travail (Koch et al. 2019) ;
 * la moitié de l'humanité tient dans le cercle trouvé par Danny Quah en 2015, à 300 km près.
 */
import { execFileSync } from 'node:child_process';
import {
  createWriteStream,
  existsSync,
  mkdirSync,
  readFileSync,
  renameSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import sharp from 'sharp';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/hyde');
const OUT = join(ROOT, 'public/assets/population');
const PYTHON = join(ROOT, '.cache/tide/venv/Scripts/python.exe');
const check = process.argv.includes('--check');
const refresh = process.argv.includes('--refresh');
const fail = (why) => {
  throw new Error(why);
};

const MIRROR = 'https://zenodo.org/records/23208896';
const DATA = `${MIRROR.replace('/records/', '/api/records/')}/files/population.nc/content`;
/** Les pages citées, et les mots qui doivent s'y trouver. */
const PAGES = {
  farming: {
    url: 'https://education.nationalgeographic.org/resource/development-agriculture/',
    words: ['from some five million people 10,000 years ago'],
  },
  americas: {
    url: 'https://eprints.whiterose.ac.uk/id/eprint/154711/',
    words: [
      'pre-1492 CE population of 60.5 million',
      'European epidemics removed 90%',
    ],
  },
  growth: {
    url: 'https://ourworldindata.org/population-growth',
    words: ['In 1800, there were one billion people'],
  },
  circle: {
    url: 'https://en.wikipedia.org/wiki/Valeriepieris_circle',
    words: ['centered on the township of Mong Khet in Myanmar'],
  },
};
/** Les étapes : mille ans, puis cent, puis dix. */
const YEARS = [
  ...Array.from({ length: 11 }, (_, k) => -10_000 + k * 1000),
  ...Array.from({ length: 17 }, (_, k) => 100 + k * 100),
  ...Array.from({ length: 32 }, (_, k) => 1710 + k * 10),
  2023,
];
/** Les étapes que l'on garde case par case, pour l'endroit touché. */
const KEPT = [
  -10_000, -5000, 0, 1000, 1500, 1600, 1800, 1900, 1950, 2000, 2023,
];
const PLACES = [
  ['cairo', 30.04, 31.24],
  ['dhaka', 23.76, 90.4],
  ['mexico', 19.43, -99.13],
  ['paris', 48.86, 2.35],
  ['tokyo', 35.68, 139.69],
  ['lagos', 6.5, 3.38],
];

mkdirSync(CACHE, { recursive: true });
const ask = async (url) => {
  const answer = await fetch(url, {
    headers: { 'User-Agent': 'small-body-catalogue/1.0' },
    signal: AbortSignal.timeout(1_800_000),
  });
  if (!answer.ok) fail(`${url} : ${answer.status}`);
  return answer;
};
for (const [name, { url, words }] of Object.entries(PAGES)) {
  const file = join(CACHE, `${name}.html`);
  if (refresh || !existsSync(file))
    writeFileSync(file, Buffer.from(await (await ask(url)).arrayBuffer()));
  const text = readFileSync(file, 'utf8')
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&#160;|&nbsp;/g, ' ')
    .replace(/\s+/g, ' ');
  for (const word of words)
    if (!text.includes(word)) fail(`« ${word} » n'est plus dans ${url}`);
}
const nc = join(CACHE, 'population.nc');
const stamp = join(CACHE, 'retrieved.txt');
if (refresh || !existsSync(nc)) {
  await pipeline(
    Readable.fromWeb((await ask(DATA)).body),
    createWriteStream(`${nc}.part`)
  );
  renameSync(`${nc}.part`, nc);
  writeFileSync(stamp, new Date().toISOString().slice(0, 10));
}
const grid = join(CACHE, 'quarters.f32');
const memo = join(CACHE, 'totals.json');
if (refresh || !existsSync(memo))
  writeFileSync(
    memo,
    execFileSync(
      PYTHON,
      [
        '-I',
        join(ROOT, 'scripts/population-grid.py'),
        nc,
        grid,
        JSON.stringify(YEARS),
      ],
      { encoding: 'utf8' }
    )
  );
const totals = JSON.parse(readFileSync(memo, 'utf8'));
if (totals.length !== YEARS.length)
  fail('les étapes ont changé : relancer avec --refresh');
const [ROWS, COLS] = [720, 1440];
const SIZE = ROWS * COLS;
const bytes = readFileSync(grid);
const all = new Float32Array(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)
);
const stageOf = (k) => all.subarray(k * SIZE, (k + 1) * SIZE);

// --- un point par million de personnes
let seed = 80;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let x = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
};
const dots = [];
/** Les points vivants de chaque case. */
const living = new Map();
const table = new Float64Array((ROWS + 1) * (COLS + 1));
const alive = new Int32Array((ROWS + 1) * (COLS + 1));
const sumUp = (out, value) => {
  for (let r = 0; r < ROWS; r++) {
    let line = 0;
    for (let c = 0; c < COLS; c++) {
      line += value(r * COLS + c);
      out[(r + 1) * (COLS + 1) + c + 1] = out[r * (COLS + 1) + c + 1] + line;
    }
  }
};
const within = (out, r, c, h, w) =>
  out[(r + h) * (COLS + 1) + c + w] -
  out[r * (COLS + 1) + c + w] -
  out[(r + h) * (COLS + 1) + c] +
  out[r * (COLS + 1) + c];
/** Partage `n` points entre les deux moitiés, en bougeant le moins possible ceux qui y sont. */
function settle(stage, n, r, c, h, w) {
  const here = within(alive, r, c, h, w);
  if (n === 0 && here === 0) return;
  if (h === 1 && w === 1) {
    const cell = r * COLS + c;
    const list = living.get(cell) ?? [];
    while (list.length > n) dots[list.pop()][3] = stage;
    while (list.length < n) {
      list.push(dots.length);
      dots.push([
        Math.round((r / 4 - 90 + random() / 4) * 100) / 100,
        Math.round((c / 4 - 180 + random() / 4) * 100) / 100,
        stage,
        -1,
      ]);
    }
    living.set(cell, list);
    return;
  }
  const tall = h * 2 > w;
  const half = (tall ? h : w) >> 1;
  const one = tall ? [r, c, half, w] : [r, c, h, half];
  const two = tall ? [r + half, c, h - half, w] : [r, c + half, h, w - half];
  const people = within(table, r, c, h, w);
  const fair = people > 0 ? (n * within(table, ...one)) / people : 0;
  const [a, b] = [within(alive, ...one), within(alive, ...two)];
  // Arrondi au hasard : au plus proche, les points neufs s'aligneraient comme sur une grille.
  // La moitié la plus peuplée l'emporte plus souvent que sa part : tiré tout à fait au hasard, un point tomberait un jour aux Galápagos.
  const part = fair % 1;
  const lucky = random() < part ** 3 / (part ** 3 + (1 - part) ** 3);
  const drawn = Math.floor(fair) + (lucky ? 1 : 0);
  const low = Math.max(0, Math.min(a, n - b));
  const high = Math.min(n, Math.max(a, n - b));
  const near = Math.min(high, Math.max(low, drawn));
  const count = Math.abs(near - fair) <= 1 ? near : Math.min(n, drawn);
  settle(stage, count, ...one);
  settle(stage, n - count, ...two);
}
const MILLION = 1e6;
YEARS.forEach((_, k) => {
  const stage = stageOf(k);
  sumUp(table, (i) => stage[i]);
  sumUp(alive, (i) => living.get(i)?.length ?? 0);
  settle(k, Math.round(totals[k] / MILLION), 0, 0, ROWS, COLS);
});
const shownAt = (k, keep = () => true) =>
  dots.filter((dot) => dot[2] <= k && (dot[3] < 0 || dot[3] > k) && keep(dot))
    .length;
YEARS.forEach((year, k) => {
  if (shownAt(k) !== Math.round(totals[k] / MILLION))
    fail(`${year} : ${shownAt(k)} points pour ${totals[k]} personnes`);
});

// Un point veut dire du monde autour, à moins de quatre degrés.
const around = new Map();
let least = Infinity;
for (const [lat, lon, born] of dots) {
  if (!around.has(born)) {
    const stage = stageOf(born);
    sumUp(table, (i) => stage[i]);
    around.set(born, Float64Array.from(table));
  }
  const r = Math.max(0, Math.min(ROWS - 32, Math.floor((lat + 90) * 4) - 16));
  const c = Math.max(0, Math.min(COLS - 32, Math.floor((lon + 180) * 4) - 16));
  const people = within(around.get(born), r, c, 32, 32);
  least = Math.min(least, people);
}

if (least < 20_000) fail(`un point pour ${least} personnes seulement`);

// --- les Amériques
const inAmericas = (lon) => lon > -170 && lon < -30;
const americas = YEARS.map((_, k) => {
  const stage = stageOf(k);
  let people = 0;
  for (let i = 0; i < SIZE; i++)
    if (inAmericas((i % COLS) / 4 - 180)) people += stage[i];
  return people;
});
const in1500 = americas[YEARS.indexOf(1500)] / MILLION;
if (in1500 < 44.8 || in1500 > 78.2)
  fail(`Amériques de 1500 : ${in1500} millions, hors de Koch et al.`);

// --- le plus petit cercle qui contient la moitié de l'humanité
const RAD = Math.PI / 180;
const today = stageOf(YEARS.length - 1);
const crowd = [];
for (let i = 0; i < SIZE; i++)
  if (today[i] > 0) {
    const lat = (Math.floor(i / COLS) + 0.5) / 4 - 90;
    const lon = ((i % COLS) + 0.5) / 4 - 180;
    crowd.push([
      Math.cos(lat * RAD) * Math.cos(lon * RAD),
      Math.cos(lat * RAD) * Math.sin(lon * RAD),
      Math.sin(lat * RAD),
      today[i],
    ]);
  }
const BIN_KM = 10;
const radiusOfHalf = (lat, lon) => {
  const [x, y, z] = [
    Math.cos(lat * RAD) * Math.cos(lon * RAD),
    Math.cos(lat * RAD) * Math.sin(lon * RAD),
    Math.sin(lat * RAD),
  ];
  const rings = new Float64Array(2002);
  for (const [a, b, c, people] of crowd)
    rings[
      Math.floor(
        (6371 * Math.acos(Math.min(1, Math.max(-1, a * x + b * y + c * z)))) /
          BIN_KM
      )
    ] += people;
  let sum = 0;
  for (let k = 0; k < rings.length; k++) {
    sum += rings[k];
    if (sum >= totals.at(-1) / 2) return (k + 1) * BIN_KM;
  }
  return Infinity;
};
let circle = { lat: 0, lon: 0, km: Infinity };
for (const [step, reach] of [
  [10, null],
  [2, 10],
  [0.5, 2],
]) {
  const from = circle;
  const [south, north] = reach
    ? [from.lat - reach, from.lat + reach]
    : [-60, 70];
  const [west, east] = reach
    ? [from.lon - reach, from.lon + reach]
    : [-180, 170];
  for (let lat = south; lat <= north; lat += step)
    for (let lon = west; lon <= east; lon += step) {
      const km = radiusOfHalf(lat, lon);
      if (km < circle.km) circle = { lat, lon, km };
    }
}
// Autour de Mong Khet (21,8° nord, 99,5° est), Danny Quah trouvait 3 300 km : le même calcul ici doit donner presque autant.
const quah = radiusOfHalf(21.8, 99.5);
if (Math.abs(quah - 3300) > 300 || circle.km > quah)
  fail(`cercle inattendu : ${JSON.stringify(circle)}, Mong Khet ${quah} km`);

// --- par case d'un demi-degré
const [HIGH, WIDE, LOW] = [290, 720, 65];
const STEP = 1.15;
const image = new Uint8Array(HIGH * WIDE * KEPT.length);
KEPT.forEach((year, k) => {
  const stage = stageOf(YEARS.indexOf(year));
  for (let r = 0; r < HIGH; r++)
    for (let c = 0; c < WIDE; c++) {
      const at = (r + LOW - 1) * 2 * COLS + c * 2;
      const people =
        stage[at] + stage[at + 1] + stage[at + COLS] + stage[at + COLS + 1];
      image[(k * HIGH + r) * WIDE + c] =
        people < 1
          ? 0
          : Math.min(255, 1 + Math.round(Math.log(people) / Math.log(STEP)));
    }
});

const files = {
  'people.webp': await sharp(Buffer.from(image), {
    raw: { width: WIDE, height: HIGH * KEPT.length, channels: 1 },
  })
    .webp({ lossless: true, effort: 6 })
    .toBuffer(),
  'index.json': Buffer.from(
    `${JSON.stringify({
      source: 'https://doi.org/10.24416/UU01-94FNH0',
      mirror: MIRROR,
      retrieved: readFileSync(stamp, 'utf8').trim(),
      years: YEARS,
      totals: totals.map((people) => Math.round(people)),
      americas: americas.map((people) => Math.round(people)),
      circle,
      grid: {
        years: KEPT,
        columns: WIDE,
        rows: HIGH,
        count: KEPT.length,
        mean: Number(
          (image.reduce((sum, value) => sum + value, 0) / image.length).toFixed(
            3
          )
        ),
        south: (LOW - 1) / 2 - 90,
        step: STEP,
      },
      places: PLACES.map(([id, lat, lon]) => ({ id, lat, lon })),
      pages: Object.fromEntries(
        Object.entries(PAGES).map(([name, { url }]) => [name, url])
      ),
      dots: dots.flat(),
    })}\n`
  ),
};
mkdirSync(OUT, { recursive: true });
for (const [name, content] of Object.entries(files)) {
  const file = join(OUT, name);
  if (check) {
    if (!existsSync(file) || !readFileSync(file).equals(content))
      fail(`${name} a changé : relancer population:generate`);
  } else writeFileSync(file, content);
  console.log(`${name} : ${content.length} o`);
}
console.log(
  `${dots.length} points, ${shownAt(0)} au début, ${shownAt(YEARS.length - 1)} à la fin ; Amériques ${in1500.toFixed(1)} → ${(americas[YEARS.indexOf(1600)] / MILLION).toFixed(1)} millions ; moitié de l'humanité dans ${circle.km} km autour de ${circle.lat}, ${circle.lon} (${quah} km autour de Mong Khet)`
);
