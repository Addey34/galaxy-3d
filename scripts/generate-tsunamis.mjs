#!/usr/bin/env node
/* global AbortSignal, Buffer, console, fetch, process */
/**
 * LES TSUNAMIS ET LES GRANDS SÉISMES DE LA TERRE (`pnpm tsunamis:generate`, lot 67).
 *
 *   node scripts/generate-tsunamis.mjs [--check] [--refresh]
 *
 * Écrit `public/assets/tsunamis/` : `index.json` (tous les tsunamis connus et les grands séismes), et pour chaque tsunami raconté `<id>.json` (les
 * côtes touchées, la hauteur et l'heure relevées) et `<id>.bin` (l'heure de passage CALCULÉE, une valeur par degré, minutes sur 16 bits, 65535 :
 * terre). Cache `.cache/tsunamis/`. `--check` n'écrit rien, code 1 si un fichier a dérivé.
 *
 * SOURCES, domaine public : la base de la NOAA (NCEI/WDS Global Historical Tsunami Database et Significant Earthquake Database) et le relief
 * ETOPO1 de la NOAA, un point sur dix.
 *
 * LE CALCUL (`lib/ocean-travel.mjs`) n'emploie que la profondeur de l'eau. Il est JUGÉ par les marégraphes : pour chaque tsunami qui en a quinze, la
 * moitié des heures calculées doit tomber à moins de 10 % de l'heure relevée, sinon rien n'est écrit. Deux failles si longues qu'un point ne
 * suffit pas (Sumatra 2004, Alaska 1964) font partir la vague de toute leur longueur, publiée et relue.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { nearestWater, oceanGrid, travelMinutes } from './lib/ocean-travel.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/tsunamis');
const OUT = join(ROOT, 'public/assets/tsunamis');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');

const API = 'https://www.ngdc.noaa.gov/hazel/hazard-service/api/v1/';
const DEPTHS =
  'https://upwell.pfeg.noaa.gov/erddap/griddap/etopo180.nc?altitude%5B(-90):10:(90)%5D%5B(-180):10:(180)%5D';
const PAGES = {
  speed: {
    url: 'https://www.tsunami.gov/?page=tsunamiFAQ',
    words: [
      'as fast as a jet plane, over 500 mph',
      'generated the deadliest tsunami in history',
      'It is considered the largest tsunami ever recorded',
      'tsunamis (88%) in the Global Historical Tsunami Database',
      'exploded and collapsed',
    ],
  },
  sumatra: {
    url: 'https://www.usgs.gov/centers/pcmsc/science/tsunami-generation-2004-m91-sumatra-andaman-earthquake',
    words: ['took approximately 8 minutes', '1200 km away'],
  },
  tonga: {
    url: 'https://www.usgs.gov/centers/pcmsc/news/depth-surprising-tsunamis-caused-explosive-eruption-tonga',
    words: ['710 mph', 'Krakatau', 'Port San Luis'],
  },
  alaska: {
    url: 'https://pubs.usgs.gov/of/2010/1152/presentations/of2010-1152_poster_b_plafker-savage.pdf',
    words: ['800 km'],
  },
  sanFrancisco: {
    url: 'https://earthquake.usgs.gov/earthquakes/events/1906calif/18april/casualties.php',
    words: ['More than 3,000', 'over 3000 deaths'],
  },
};
/** La notice de chaque base, à citer. */
const SOURCE = {
  publisher: 'NOAA NCEI/WDS',
  tsunamis: 'https://doi.org/10.7289/V5PN93H7',
  quakes: 'https://doi.org/10.7289/V5TD9V7K',
  depths: 'https://doi.org/10.7289/V5C8276M',
};

/**
 * Les tsunamis racontés, du plus ancien au plus récent. `from` : d'où part la vague quand le lieu publié ne suffit pas (une faille entière ; pour
 * Krakatoa, l'entrée du détroit, que la grille ferme). `local` : une baie ou un détroit, la grille est trop grossière pour y suivre la vague.
 */
const TOLD = [
  { id: 'lisbon-1755', event: 456 },
  {
    id: 'krakatoa-1883',
    event: 1142,
    from: [[-6.3, 104.9]],
  },
  { id: 'sanriku-1896', event: 1234 },
  { id: 'aleutians-1946', event: 1762 },
  { id: 'lituya-1958', event: 1880, local: true },
  { id: 'chile-1960', event: 1902 },
  {
    id: 'alaska-1964',
    event: 1954,
    from: [
      [61, -147.5],
      [59.5, -147],
      [58, -150],
      [56, -154.5],
    ],
    lengthKm: [700, 850],
  },
  {
    id: 'sumatra-2004',
    event: 2439,
    from: [
      [3.3, 95.5],
      [6, 94.2],
      [10, 92.6],
      [14, 92.9],
    ],
    lengthKm: [1150, 1300],
  },
  { id: 'japan-2011', event: 5413 },
  { id: 'tonga-2022', event: 5824 },
  { id: 'kamchatka-2025', event: 6044 },
];
/** Les grands séismes de la liste, par leur numéro dans la base. */
const TOLD_QUAKES = {
  'antioch-115': 64,
  'shaanxi-1556': 732,
  'san-francisco-1906': 2768,
  'tokyo-1923': 3227,
  'tangshan-1976': 4735,
  'sichuan-2008': 7843,
  'haiti-2010': 8732,
  'turkey-2023': 10662,
};
const TIDE_GAUGE = 2;
/** Au-delà, la première vague est souvent trop faible pour être vue sur un relevé : elle ne juge plus le calcul. */
const JUDGED_MINUTES = 600;

const fail = (message) => {
  console.error(`REFUSÉ : ${message}`);
  process.exit(1);
};
async function get(url) {
  const answer = await fetch(url, {
    headers: { 'user-agent': 'small-body-catalogue/1.0' },
    signal: AbortSignal.timeout(300_000),
  });
  if (!answer.ok) fail(`${url} : ${answer.status}`);
  return answer;
}
async function cached(name, read) {
  const file = join(CACHE, name);
  if (refresh || !existsSync(file)) {
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, await read());
  }
  return readFileSync(file);
}
/** Une liste entière de la base, page par page. */
const listed = async (name, path) => {
  const { retrieved, items } = JSON.parse(
    await cached(`${name}.json`, async () => {
      const all = [];
      let total = 1;
      for (let page = 1; page <= total; page++) {
        const answer = await (
          await get(`${API}${path}?itemsPerPage=200&page=${page}`)
        ).json();
        total = answer.totalPages;
        all.push(...answer.items);
        if (page === total && all.length !== answer.totalItems)
          fail(`${path} : ${all.length} lignes sur ${answer.totalItems}`);
      }
      return JSON.stringify({
        retrieved: new Date().toISOString().slice(0, 10),
        items: all,
      });
    })
  );
  return { retrieved, items };
};
const round = (x, digits) => Number(x.toFixed(digits));
const title = (text) =>
  text
    .replace(/\s+/g, ' ')
    .replace(/, [A-Z]{2}$/, '')
    .toLowerCase()
    .replace(/(^|[\s,(/:'-])(\p{L})/gu, (_, before, letter) =>
      before === "'" ? before + letter : before + letter.toUpperCase()
    )
    .trim();

for (const [name, { url, words }] of Object.entries(PAGES)) {
  const pdf = url.endsWith('.pdf');
  const raw = await cached(`${name}.${pdf ? 'pdf' : 'html'}`, async () =>
    Buffer.from(await (await get(url)).arrayBuffer())
  );
  const text = (
    pdf
      ? execFileSync('pdftotext', ['-raw', join(CACHE, `${name}.pdf`), '-'], {
          encoding: 'utf8',
        })
      : raw.toString('utf8').replace(/<[^>]+>/g, ' ')
  ).replace(/\s+/g, ' ');
  for (const word of words)
    if (!text.includes(word)) fail(`${url} ne dit plus « ${word} »`);
}

const [events, runups, quakes] = [
  await listed('events', 'tsunamis/events'),
  await listed('runups', 'tsunamis/runups'),
  await listed('quakes', 'earthquakes'),
];

// La grille de profondeurs : un fichier NetCDF classique, les hauteurs en dernier, deux octets par valeur, complétées à quatre octets.
const [ROWS, WIDE] = [1081, 2161];
const COLS = WIDE - 1;
const nc = await cached('depths.nc', async () =>
  Buffer.from(await (await get(DEPTHS)).arrayBuffer())
);
const start = nc.length - ROWS * WIDE * 2 - ((ROWS * WIDE * 2) % 4);
const metres = new Int16Array(ROWS * COLS);
for (let y = 0; y < ROWS; y++)
  for (let x = 0; x < COLS; x++)
    metres[y * COLS + x] = nc.readInt16BE(start + (y * WIDE + x) * 2);
const metresAt = (lat, lon) =>
  metres[Math.round((lat + 90) * 6) * COLS + Math.round((lon + 180) * 6)];
// Témoins : le toit du monde à sa case exacte, la fosse des Mariannes, le désert, l'Atlantique.
if (
  metresAt(28, 87) < 4000 ||
  metresAt(11.333, 142.333) > -8000 ||
  metresAt(24, 10) < 200 ||
  metresAt(30, -50) > -3000
)
  fail('la grille de profondeurs est décalée');
const grid = oceanGrid(metres, ROWS, COLS);

/**
 * LE TRAIT DES CÔTES, pour se repérer du côté de la nuit : la ligne d'altitude zéro de la même grille, moyennée au demi-degré, en lignes brisées
 * simplifiées à un quart de degré. Une île de moins de six points est laissée de côté.
 */
function coastLines() {
  const [rows, cols] = [361, 720];
  const mean = new Float64Array(rows * cols);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < cols; x++) {
      let sum = 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++)
          sum +=
            metres[
              Math.max(0, Math.min(ROWS - 1, y * 3 + dy)) * COLS +
                ((x * 3 + dx + COLS) % COLS)
            ];
      // Un écart au zéro : une case exactement à zéro couperait la ligne.
      mean[y * cols + x] = Math.max(-300, Math.min(300, sum / 9)) || 0.5;
    }
  const ends = new Map();
  const legs = [];
  const join = (key, leg) => ends.set(key, [...(ends.get(key) ?? []), leg]);
  for (let y = 0; y < rows - 1; y++)
    for (let x = 0; x < cols - 1; x++) {
      const v = [
        mean[y * cols + x],
        mean[y * cols + x + 1],
        mean[(y + 1) * cols + x + 1],
        mean[(y + 1) * cols + x],
      ];
      const crossings = [];
      const corner = [
        [y, x],
        [y, x + 1],
        [y + 1, x + 1],
        [y + 1, x],
      ];
      for (let side = 0; side < 4; side++) {
        // Toujours dans le même sens d'un carré à son voisin, pour que le point soit le même des deux côtés.
        let [a, b] = [side, (side + 1) % 4];
        if (v[a] < 0 === v[b] < 0) continue;
        if (side >= 2) [a, b] = [b, a];
        const part = v[a] / (v[a] - v[b]);
        crossings.push(
          corner[a].map((c, i) =>
            round((c + (corner[b][i] - c) * part) / 2 - (i ? 180 : 90), 2)
          )
        );
      }
      for (let i = 0; i + 1 < crossings.length; i += 2) {
        const leg = { a: crossings[i], b: crossings[i + 1], used: false };
        legs.push(leg);
        join(String(leg.a), leg);
        join(String(leg.b), leg);
      }
    }
  const lines = [];
  for (const first of legs) {
    if (first.used) continue;
    first.used = true;
    const line = [first.a, first.b];
    for (const atEnd of [true, false])
      for (;;) {
        const tip = atEnd ? line[line.length - 1] : line[0];
        const next = ends.get(String(tip)).find((leg) => !leg.used);
        if (!next) break;
        next.used = true;
        const other = String(next.a) === String(tip) ? next.b : next.a;
        if (atEnd) line.push(other);
        else line.unshift(other);
      }
    if (line.length >= 6) lines.push(line);
  }
  return lines.map((line) => {
    // Une boucle se simplifie en deux moitiés, sinon tout tombe sur son unique bout.
    const half = line.length >> 1;
    const points = [
      ...thinned(line.slice(0, half + 1)),
      ...thinned(line.slice(half)).slice(1),
    ];
    return points.flatMap(([lat, lon]) => [round(lat, 1), round(lon, 1)]);
  });
}
/** Douglas-Peucker, à un quart de degré. */
function thinned(line) {
  if (line.length < 3) return line;
  const [a, b] = [line[0], line[line.length - 1]];
  const narrow = Math.cos((a[0] * Math.PI) / 180);
  const [dx, dy] = [(b[1] - a[1]) * narrow, b[0] - a[0]];
  const long = Math.hypot(dx, dy);
  let far = 0;
  let split = 0;
  for (let i = 1; i < line.length - 1; i++) {
    const [px, py] = [(line[i][1] - a[1]) * narrow, line[i][0] - a[0]];
    const off = long ? Math.abs(px * dy - py * dx) / long : Math.hypot(px, py);
    if (off > far) [far, split] = [off, i];
  }
  return far < 0.25
    ? [a, b]
    : [
        ...thinned(line.slice(0, split + 1)),
        ...thinned(line.slice(split)).slice(1),
      ];
}

const R = Math.PI / 180;
const distanceKm = ([a, b], [c, d]) =>
  2 *
  6371 *
  Math.asin(
    Math.sqrt(
      Math.sin(((c - a) * R) / 2) ** 2 +
        Math.cos(a * R) * Math.cos(c * R) * Math.sin(((d - b) * R) / 2) ** 2
    )
  );
/** Les cases d'eau le long d'une ligne brisée. */
function along(points) {
  const cells = new Set();
  const legs = points.length > 1 ? points.length - 1 : 1;
  for (let i = 0; i < legs; i++) {
    const a = points[i];
    const b = points[i + 1] ?? a;
    for (let k = 0; k <= 60; k++) {
      const cell = nearestWater(
        grid,
        a[0] + ((b[0] - a[0]) * k) / 60,
        a[1] + ((b[1] - a[1]) * k) / 60,
        points.length > 1 ? 3 : 6
      );
      if (cell >= 0) cells.add(cell);
    }
  }
  return [...cells];
}
const median = (values) =>
  [...values].sort((a, b) => a - b)[values.length >> 1];
const startOf = (e) =>
  e.hour === undefined
    ? null
    : new Date(
        Date.UTC(e.year, e.month - 1, e.day, e.hour, e.minute ?? 0)
      ).toISOString();

const files = new Map();
const told = [];
for (const { id, event, from, lengthKm, local } of TOLD) {
  const e = events.items.find((one) => one.id === event);
  if (!e || e.year !== Number(id.slice(-4))) fail(`${id} : événement ${event}`);
  if (lengthKm) {
    const long = from
      .slice(1)
      .reduce((sum, point, i) => sum + distanceKm(from[i], point), 0);
    if (long < lengthKm[0] || long > lengthKm[1])
      fail(`${id} : faille de ${Math.round(long)} km`);
  }
  const times = local
    ? null
    : travelMinutes(grid, along(from ?? [[e.latitude, e.longitude]]));
  const cells = new Map();
  const judged = [];
  let rows = 0;
  for (const r of runups.items) {
    if (r.tsunamiEventId !== event || r.doubtful === 'y') continue;
    if (r.latitude === undefined || r.longitude === undefined) continue;
    // « Toute l'Indonésie », et les hauteurs que la base elle-même ne retient pas comme la plus forte.
    if (/^ALL OF /.test(r.locationName ?? '')) continue;
    const height =
      r.runupHt > 0 && r.runupHt <= e.maxWaterHeight ? r.runupHt : null;
    const seen =
      r.travHours === undefined && r.travMins === undefined
        ? null
        : (r.travHours ?? 0) * 60 + (r.travMins ?? 0);
    if (height === null && seen === null) continue;
    rows++;
    const water = times
      ? nearestWater(grid, r.latitude, r.longitude, 4, times)
      : -1;
    const reckoned = water < 0 ? null : Math.round(times[water]);
    if (
      r.typeMeasurementId === TIDE_GAUGE &&
      seen !== null &&
      reckoned !== null &&
      reckoned < JUDGED_MINUTES
    )
      judged.push({ seen, reckoned });
    // Un point par quart de degré : le plus haut, et la première heure relevée.
    const key = `${Math.round(r.latitude * 4)}|${Math.round(r.longitude * 4)}`;
    const was = cells.get(key);
    const taller = !was || (height ?? 0) > (was.height ?? 0);
    cells.set(key, {
      ...(taller
        ? {
            name: title(r.locationName ?? ''),
            lat: r.latitude,
            lon: r.longitude,
            height,
          }
        : was),
      seen:
        was && was.seen !== null && (seen === null || was.seen <= seen)
          ? was.seen
          : seen,
      // L'heure relevée peut venir d'un autre point de la case : son nom et SA hauteur l'accompagnent.
      clock:
        seen !== null &&
        (!was ||
          was.seen === null ||
          seen < was.seen ||
          (seen === was.seen && (height ?? 0) > (was.clock.height ?? 0)))
          ? { name: title(r.locationName ?? ''), height }
          : (was?.clock ?? null),
      reckoned: was?.reckoned ?? reckoned,
    });
  }
  const misses = judged.map(({ seen, reckoned }) => Math.abs(reckoned - seen));
  const shares = judged
    .filter(({ seen }) => seen >= 60)
    .map(({ seen, reckoned }) => Math.abs(reckoned / seen - 1));
  const fit =
    judged.length >= 15
      ? { gauges: judged.length, medianMinutes: median(misses) }
      : null;
  if (fit && median(shares) > 0.1)
    fail(`${id} : écart médian ${round(median(shares) * 100, 1)} %`);
  const places = [...cells.values()]
    .sort((a, b) => (b.height ?? 0) - (a.height ?? 0))
    .map(({ name, lat, lon, height, seen, reckoned, clock }) => [
      name,
      round(lat, 2),
      round(lon, 2),
      height,
      seen,
      reckoned,
      ...(clock && (clock.name !== name || clock.height !== height)
        ? [clock.name, clock.height]
        : []),
    ]);
  files.set(
    `${id}.json`,
    `{"places":[\n${places.map((row) => JSON.stringify(row)).join(',\n')}\n]}\n`
  );
  if (times) {
    const coarse = new Uint16Array(181 * 360).fill(65535);
    for (let row = 0; row < 181; row++)
      for (let col = 0; col < 360; col++) {
        const t = times[row * 6 * COLS + col * 6];
        if (isFinite(t)) coarse[row * 360 + col] = Math.min(65534, t);
      }
    files.set(`${id}.bin`, Buffer.from(coarse.buffer));
  }
  const at = startOf(e);
  if (!at) fail(`${id} : pas d'heure`);
  told.push({
    id,
    at,
    lat: e.latitude,
    lon: e.longitude,
    magnitude: e.eqMagnitude ?? null,
    highest: e.maxWaterHeight,
    deaths: e.deathsTotal ?? null,
    rows,
    places: places.length,
    timed: places.filter(([, , , , seen]) => seen !== null).length,
    front: !!times,
    fit,
  });
  console.log(
    id,
    rows,
    places.length,
    judged.length,
    fit,
    shares.length ? `${round(median(shares) * 100, 1)} %` : ''
  );
}

const known = events.items.filter(
  (e) => e.eventValidity >= 3 && e.latitude !== undefined
);
/** Séisme, même avec un glissement de terrain ou un volcan ; volcan seul ; glissement seul ; le reste. */
const causeOf = (code) =>
  [1, 2, 3, 4, 5].includes(code)
    ? 0
    : [6, 7].includes(code)
      ? 1
      : code === 8
        ? 2
        : 3;
const all = known
  .sort((a, b) => a.year - b.year || (a.month ?? 0) - (b.month ?? 0))
  .map((e) => [
    e.year,
    round(e.latitude, 1),
    round(e.longitude, 1),
    e.maxWaterHeight ?? null,
    causeOf(e.causeCode),
  ]);
/** San Francisco, 1906 : la base garde le compte de l'époque (700) ; l'USGS retient « plus de 3 000 » (page lue plus haut). */
const RECOUNTED = { [TOLD_QUAKES['san-francisco-1906']]: 3000 };
const deathsOf = (q) => RECOUNTED[q.id] ?? q.deathsTotal ?? q.deaths ?? null;
const great = quakes.items.filter(
  (q) =>
    q.latitude !== undefined &&
    ((q.eqMagnitude ?? 0) >= 8 || (deathsOf(q) ?? 0) >= 10_000)
);
const toldQuakes = Object.entries(TOLD_QUAKES).map(([id, number]) => {
  const q = quakes.items.find((one) => one.id === number);
  if (!q || !id.endsWith(`-${q.year}`))
    fail(`${id} : séisme ${number}, ${q?.year} ${q?.locationName}`);
  return {
    id,
    year: q.year,
    day: q.day
      ? `${String(q.year).padStart(4, '0')}-${String(q.month).padStart(2, '0')}-${String(q.day).padStart(2, '0')}`
      : null,
    lat: q.latitude,
    lon: q.longitude,
    magnitude: q.eqMagnitude ?? null,
    deaths: deathsOf(q),
  };
});
const coasts = coastLines();
console.log(
  coasts.length,
  'côtes,',
  coasts.reduce((sum, line) => sum + line.length / 2, 0),
  'points'
);
files.set(
  'index.json',
  `{"source":${JSON.stringify(SOURCE)},"retrieved":"${events.retrieved}","pages":${JSON.stringify(Object.fromEntries(Object.entries(PAGES).map(([k, v]) => [k, v.url])))},
"told":[
${told.map((one) => JSON.stringify(one)).join(',\n')}
],"toldQuakes":[
${toldQuakes.map((one) => JSON.stringify(one)).join(',\n')}
],"tsunamis":[
${all.map((row) => JSON.stringify(row)).join(',\n')}
],"coasts":[
${coasts.map((line) => JSON.stringify(line)).join(',\n')}
],"quakes":[
${great
  .sort((a, b) => a.year - b.year)
  .map((q) =>
    JSON.stringify([
      q.year,
      round(q.latitude, 1),
      round(q.longitude, 1),
      q.eqMagnitude ?? null,
      deathsOf(q),
    ])
  )
  .join(',\n')}
]}
`
);

let drift = 0;
mkdirSync(OUT, { recursive: true });
for (const [name, body] of files) {
  const file = join(OUT, name);
  const next = Buffer.from(body);
  if (check) {
    if (!existsSync(file) || !readFileSync(file).equals(next)) {
      drift++;
      console.error(`DÉRIVE : ${name}`);
    }
  } else writeFileSync(file, next);
}
console.log(
  `${all.length} tsunamis, ${great.length} séismes, ${told.length} racontés`
);
process.exit(drift ? 1 : 0);
