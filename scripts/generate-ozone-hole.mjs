/* global AbortSignal, Buffer, console, fetch, process, setTimeout */
/**
 * LE TROU DANS LA COUCHE D'OZONE (`pnpm ozone:generate`, lot 86) → `public/assets/ozone-hole/`.
 *
 * NASA Ozone Watch (données publiques, domaine public) : l'ozone au-dessus de chaque point de la Terre, jour par jour depuis 1979, mesuré par
 * cinq satellites qui se sont relayés. Une carte par an, la moyenne du 7 septembre au 13 octobre, la saison où le trou est mûr et celle
 * que la NASA retient pour comparer les années ; puis deux jours célèbres. `years.webp` : les cartes l'une sous l'autre, un octet par case de
 * deux degrés de longitude et un de latitude (unités Dobson divisées par deux, 0 : pas de mesure, du sud au nord). 1995 n'a pas été mesuré.
 *
 * Témoin : la surface du trou recalculée case par case (moins de 220 unités Dobson) contre la table de la NASA, année par année.
 * Cache : `.cache/ozone/` (1 700 jours, 300 Mo). `--refresh` relit la dernière année, `--check` compare sans écrire.
 */
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync, gzipSync } from 'node:zlib';
import sharp from 'sharp';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/ozone');
const OUT = join(ROOT, 'public/assets/ozone-hole');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');

const SOURCE = 'https://ozonewatch.gsfc.nasa.gov';
const AREAS = `${SOURCE}/meteorology/figures/ozone/to3area_0907-1013_toms+omi+omps.txt`;
/** Le plus bas qu'on ait mesuré chaque jour dans le trou, en moyenne du 21 septembre au 16 octobre. */
const DEPTHS = AREAS.replace('to3area_0907-1013', 'to3min_0921-1016');
/** Ce que disent la fiche et la visite, cherché dans la page citée. */
const PAGES = {
  licence: {
    url: `${SOURCE}/data/README.txt`,
    says: ['public data whose release is authorized by NASA'],
  },
  hole: {
    url: `${SOURCE}/facts/hole_SH.html`,
    says: [
      'values of less than 220 Dobson Units were not observed prior to 1979',
    ],
  },
  history: {
    url: `${SOURCE}/facts/history_SH.html`,
    says: ['In 1985, a group of scientists', 'springtime losses of ozone'],
  },
  thickness: {
    url: `${SOURCE}/facts/dobson_SH.html`,
    says: ['0.01 millimeters thick', 'a layer that is 3 millimeters thick'],
  },
  gases: {
    url: 'https://science.nasa.gov/svs/antarctic-ozone-hole-maximum-area-1979-2025/',
    says: [
      'used for many years as refrigerants and in aerosol spray cans',
      'in 1987 negotiated the Montreal Protocol',
    ],
  },
  everyone: {
    url: 'https://www.epa.gov/ozone-layer-protection/international-actions-montreal-protocol-substances-deplete-ozone-layer',
    says: ['universal ratification'],
  },
  split: {
    url: 'https://science.nasa.gov/earth/earth-observatory/the-antarctic-ozone-hole-in-2002-2832/',
    says: ['On September 24, 2002'],
  },
  recovery: {
    url: 'https://wmo.int/media/press-release/ozone-layer-recovery-track-helping-avoid-global-warming-05degc',
    says: ['by around 2066 over the Antarctic'],
  },
};
const FIRST = 1979;
const COLUMNS = 180;
const ROWS = 180;
const HOLE = 220;
/** Les jours racontés : le plus grand trou jamais vu, et le trou coupé en deux. */
const DAYS = { record: '2000-09-09', split: '2002-09-24' };

const sourceOf = (year) =>
  year < 1993
    ? 'nimbus7'
    : year < 1995
      ? 'meteor3'
      : year < 1996
        ? null
        : year < 2005
          ? 'eptoms'
          : year < 2016
            ? 'omi'
            : 'omps';

mkdirSync(join(CACHE, 'days'), { recursive: true });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
async function get(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const answer = await fetch(url, {
        headers: { 'user-agent': 'small-body-catalogue/1.0' },
        signal: AbortSignal.timeout(60_000),
      });
      if (!answer.ok) throw new Error(`${url} : HTTP ${answer.status}`);
      return await answer.text();
    } catch (error) {
      if (attempt === 4) throw new Error(`${url} illisible`, { cause: error });
      await sleep(3000 * attempt);
    }
  }
}
async function cached(name, url) {
  const file = join(CACHE, name);
  if (refresh || !existsSync(file)) writeFileSync(file, await get(url));
  return readFileSync(file, 'utf8');
}
for (const [name, { url, says }] of Object.entries(PAGES)) {
  const text = (await cached(`page-${name}.html`, url))
    .replace(/<[^>]+>/g, ' ')
    .replace(/(&nbsp;|\s)+/g, ' ');
  for (const said of says)
    if (!text.includes(said)) throw new Error(`« ${said} » absent de ${url}`);
}

if (refresh || !existsSync(join(CACHE, 'read.txt')))
  writeFileSync(join(CACHE, 'read.txt'), new Date().toISOString().slice(0, 10));
/** La table de la NASA : surface moyenne du trou, en millions de km². */
const published = new Map(
  [
    ...(await cached('areas.txt', AREAS)).matchAll(
      /^(\d{4})\s+(-?[\d.]+)\s+(-?[\d.]+)\s+(-?[\d.]+)/gm
    ),
  ].map(([, year, mean, least, most]) => [
    Number(year),
    { mean: Number(mean), least: Number(least), most: Number(most) },
  ])
);
const depths = new Map(
  [
    ...(await cached('depths.txt', DEPTHS)).matchAll(/^(\d{4})\s+([\d.]+)/gm),
  ].map(([, year, least]) => [Number(year), Number(least)])
);
const last = Math.max(...published.keys());
if (refresh)
  for (const name of readdirSync(join(CACHE, 'days')))
    if (name.startsWith(String(last))) rmSync(join(CACHE, 'days', name));

const inSeason = (day) => day >= '0907' && day <= '1013';
/** Les jours d'une année : un seul fichier de `.cache/ozone/days/` par jour, comprimé. */
async function seasonOf(year) {
  const source = sourceOf(year);
  if (!source) return [];
  const list = join(CACHE, 'days', `${year}.json`);
  if (!existsSync(list)) {
    const folder = `${SOURCE}/data/${source}/Y${year}/`;
    const names = [
      ...(await get(folder)).matchAll(/href="([^"?/]+\.txt)"/g),
    ].map(([, name]) => name);
    const days = new Map();
    for (const name of names) {
      const [, day] = new RegExp(`_${year}m?(\\d{4})[_.]`).exec(name) ?? [];
      if (day && inSeason(day)) days.set(day, folder + name);
    }
    writeFileSync(list, JSON.stringify([...days]));
  }
  const days = JSON.parse(readFileSync(list, 'utf8'));
  const read = [];
  const queue = days.slice();
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      for (let next; (next = queue.shift());) {
        const [day, url] = next;
        const file = join(CACHE, 'days', `${year}${day}.gz`);
        if (!existsSync(file)) writeFileSync(file, gzipSync(await get(url)));
        read.push([day, file]);
      }
    })
  );
  return read.sort(([a], [b]) => a.localeCompare(b));
}

/** Un jour : 180 bandes d'un degré, du sud au nord ; 288 ou 360 cases par bande. */
function readDay(file) {
  const text = gunzipSync(readFileSync(file)).toString('latin1');
  const wide = Number(/Longitudes:\s+(\d+) bins/.exec(text)?.[1]);
  const body = text.split(/\r?\n/).slice(3);
  const rows = [];
  let run = '';
  for (const line of body) {
    const [values, lat] = line.split('lat =');
    run += values.replace(/^ /, '').slice(0, 75);
    if (lat === undefined) continue;
    rows.push(
      Array.from({ length: wide }, (_, k) =>
        Number(run.slice(k * 3, k * 3 + 3))
      )
    );
    run = '';
  }
  if (rows.length !== ROWS || rows.some((r) => r.some((v) => !(v >= 0))))
    throw new Error(`jour illisible : ${file}`);
  return rows;
}
const BAND = Array.from(
  { length: ROWS },
  (_, j) =>
    2 *
    Math.PI *
    6371 ** 2 *
    (Math.sin(((j - 89) * Math.PI) / 180) -
      Math.sin(((j - 90) * Math.PI) / 180))
);
/** La surface sous 220 unités, en millions de km², au sud de 40 degrés sud. La nuit du pôle est comptée avec le bord qui l'entoure. */
function holeArea(rows) {
  let area = 0;
  let inner = null;
  for (let j = 49; j >= 0; j--) {
    const seen = rows[j].filter((v) => v > 0);
    const share = seen.length
      ? seen.filter((v) => v < HOLE).length / seen.length
      : null;
    if (share !== null && seen.length > rows[j].length / 3) inner = share;
    area += BAND[j] * (inner ?? 0);
  }
  return area / 1e6;
}
/** Un jour ramené à deux degrés de longitude. */
function add(sum, count, rows) {
  for (let j = 0; j < ROWS; j++)
    for (let i = 0; i < COLUMNS; i++) {
      const wide = rows[j].length;
      let [total, seen] = [0, 0];
      for (
        let k = Math.floor((i * wide) / COLUMNS);
        k < Math.ceil(((i + 1) * wide) / COLUMNS);
        k++
      )
        if (rows[j][k] > 0) {
          total += rows[j][k];
          seen++;
        }
      if (!seen) continue;
      sum[j * COLUMNS + i] += total / seen;
      count[j * COLUMNS + i]++;
    }
}
/** La carte moyenne, trous bouchés par leurs voisins de la même bande, puis par la bande d'à côté. */
function mapOf(days) {
  const sum = new Float64Array(COLUMNS * ROWS);
  const count = new Uint16Array(COLUMNS * ROWS);
  for (const rows of days) add(sum, count, rows);
  return Uint8Array.from(sum, (total, k) =>
    count[k] ? Math.min(255, Math.max(1, Math.round(total / count[k] / 2))) : 0
  );
}

const maps = [];
const years = [];
const days = {};
for (let year = FIRST; year <= last; year++) {
  const season = await seasonOf(year);
  const rows = season.map(([, file]) => readDay(file));
  const areas = rows.map(holeArea);
  const mean = areas.reduce((a, b) => a + b, 0) / (areas.length || 1);
  const said = published.get(year);
  maps.push(mapOf(rows));
  const known = said.mean >= 0;
  // Le plus creux : ce qu'il reste d'ozone au fond du trou.
  years.push(known ? { ...said, depth: depths.get(year) } : null);
  if (known && !(depths.get(year) > 50))
    throw new Error(`profondeur absente : ${year}`);
  for (const [name, date] of Object.entries(DAYS))
    if (date.startsWith(String(year))) {
      const k = season.findIndex(
        ([day]) => day === date.slice(5).replace('-', '')
      );
      if (k < 0) throw new Error(`jour absent : ${date}`);
      days[name] = { date, area: areas[k], map: mapOf([rows[k]]) };
    }
  console.log(
    year,
    season.length,
    'jours',
    mean.toFixed(2),
    known ? said.mean : '-'
  );
  if (known !== season.length > 10)
    throw new Error(`${year} : ${season.length} jours`);
  if (known && !(Math.abs(mean - said.mean) < 1.5))
    throw new Error(`témoin : surface de ${year}, ${mean} contre ${said.mean}`);
}
// La table de la NASA dit le plus grand jour de chaque année ; le nôtre, compté case par case, doit y retomber.
const record = published.get(2000).most;
if (!(Math.abs(days.record.area - record) < 1))
  throw new Error(
    `témoin : record de 2000, ${days.record.area} contre ${record}`
  );
if (Math.max(...[...published.values()].map(({ most }) => most)) !== record)
  throw new Error('le record n’est plus celui de 2000 : réécrire la visite');

const stack = Buffer.concat([...maps, days.record.map, days.split.map]);
const count = maps.length + 2;
const image = await sharp(stack, {
  raw: { width: COLUMNS, height: ROWS * count, channels: 1 },
})
  .webp({ lossless: true, effort: 6 })
  .toBuffer();
const index = {
  retrieved: readFileSync(join(CACHE, 'read.txt'), 'utf8').trim(),
  source: SOURCE,
  table: AREAS,
  pages: Object.fromEntries(
    Object.entries(PAGES).map(([key, { url }]) => [key, url])
  ),
  first: FIRST,
  columns: COLUMNS,
  rows: ROWS,
  count,
  mean: Number((stack.reduce((a, b) => a + b, 0) / stack.length).toFixed(3)),
  years,
  days: Object.fromEntries(
    Object.entries(days).map(([name, { date, area }]) => [
      name,
      // Pour le record, le nombre que la NASA publie ; pour le jour du partage, le nôtre : sa table ne le donne pas.
      {
        date,
        area: Number((name === 'record' ? record : area).toFixed(1)),
      },
    ])
  ),
};
const outputs = {
  'years.webp': image,
  'index.json': Buffer.from(JSON.stringify(index)),
};
mkdirSync(OUT, { recursive: true });
for (const [name, bytes] of Object.entries(outputs)) {
  const path = join(OUT, name);
  if (check) {
    if (!existsSync(path) || !readFileSync(path).equals(bytes))
      throw new Error(`${name} ne correspond plus à sa source`);
  } else writeFileSync(path, bytes);
}
console.log(
  `${maps.length} années, record ${days.record.area.toFixed(1)}, coupé en deux ${days.split.area.toFixed(1)} ; ${image.length} o`
);
