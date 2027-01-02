/* global AbortSignal, Buffer, console, fetch, process */
/**
 * LA TERRE QUI SE RÉCHAUFFE (lot 74) : `pnpm warming:generate` → `public/assets/warming/`.
 *
 * GISTEMP v4, de la NASA : l'écart de la température de chaque maille de 2 degrés à sa moyenne de 1951 à 1980, mois par mois depuis 1880 (NetCDF
 * classique, 26 Mo compressés). Livré : l'écart de chaque ANNÉE (`years.webp`, sans perte, un dixième de degré par pas, 0 = pas assez de
 * mesures), et la moyenne du globe publiée par la NASA.
 *
 * Témoins : la moyenne du globe recalculée sur la grille retombe sur celle que la NASA publie ; les phrases racontées sont cherchées dans leur page.
 *
 * Cache : `.cache/warming-earth/`. `--refresh` relit tout, `--check` compare aux fichiers livrés sans les écrire. À rejouer chaque année, en
 * janvier (`smallbodies:age` prévient).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import sharp from 'sharp';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/warming-earth');
const OUT = join(ROOT, 'public/assets/warming');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');
const headers = { 'User-Agent': 'small-body-catalogue/1.0' };

const SITE = 'https://data.giss.nasa.gov';
const GRID = `${SITE}/pub/gistemp/gistemp1200_GHCNv4_ERSSTv5.nc.gz`;
const TABLE = `${SITE}/gistemp/tabledata_v4/GLB.Ts+dSST.csv`;
const PAGES = {
  source: {
    url: `${SITE}/gistemp/`,
    words: ['GISS Surface Temperature Analysis (GISTEMP), version 4'],
  },
  indicator: {
    url: 'https://science.nasa.gov/earth/explore/earth-indicators/global-temperature/',
    words: ['The 10 most recent years are the warmest on record'],
  },
  arctic: {
    url: 'https://science.nasa.gov/earth/earth-observatory/arctic-amplification-81214/',
    words: ['The loss of sea ice is one of the most cited reasons'],
  },
  'cold-spot': {
    url: 'https://www.psu.edu/news/earth-and-mineral-sciences/story/ocean-atmosphere-equally-responsible-atlantic-cold-blob-scientists',
    words: [
      'just south of Greenland is cooling while much of the world warms',
      'weakening ocean currents',
    ],
  },
  'el-nino': {
    url: 'https://oceanservice.noaa.gov/facts/ninonina.html',
    words: ['trade winds weaken', 'Warm water is pushed back east'],
  },
};
const FIRST = 1880;
const ZERO = 128;
/** Une année compte si neuf de ses mois sont mesurés. */
const MONTHS = 9;
/** Le début du relevé, que l'on compare aux dix dernières années complètes. */
const EARLY = [1880, 1909];

mkdirSync(CACHE, { recursive: true });
const stamp = join(CACHE, 'retrieved.txt');
async function cached(name, url) {
  const file = join(CACHE, name);
  if (refresh || !existsSync(file)) {
    const answer = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(300_000),
    });
    if (!answer.ok) throw new Error(`${url} : HTTP ${answer.status}`);
    writeFileSync(file, Buffer.from(await answer.arrayBuffer()));
    writeFileSync(stamp, new Date().toISOString().slice(0, 10));
  }
  return readFileSync(file);
}

for (const [name, { url, words }] of Object.entries(PAGES)) {
  const text = (await cached(`${name}.html`, url))
    .toString('utf8')
    .replace(/<[^>]*>/g, ' ')
    .replace(/\s+/g, ' ');
  for (const word of words)
    if (!text.includes(word)) throw new Error(`${name} : « ${word} » absent`);
}

/** L'en-tête d'un NetCDF classique : où commence chaque variable, sa forme, ses attributs. */
function readHeader(bytes) {
  if (bytes.toString('latin1', 0, 4) !== 'CDF\u0001')
    throw new Error('grille : pas un NetCDF classique');
  let at = 4;
  const int = () => bytes.readInt32BE((at += 4) - 4);
  const pad = (n) => (n + 3) & ~3;
  const name = () => {
    const n = int();
    const text = bytes.toString('latin1', at, at + n);
    at += pad(n);
    return text;
  };
  const SIZE = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 4, 6: 8 };
  const READ = {
    1: (p) => bytes.readInt8(p),
    3: (p) => bytes.readInt16BE(p),
    4: (p) => bytes.readInt32BE(p),
    5: (p) => bytes.readFloatBE(p),
    6: (p) => bytes.readDoubleBE(p),
  };
  const list = (read) => {
    int();
    return Array.from({ length: int() }, read);
  };
  const attributes = () =>
    Object.fromEntries(
      list(() => {
        const key = name();
        const type = int();
        const count = int();
        const value =
          type === 2
            ? bytes.toString('latin1', at, at + count)
            : Array.from({ length: count }, (_, k) =>
                READ[type](at + k * SIZE[type])
              );
        at += pad(count * SIZE[type]);
        return [key, value];
      })
    );
  int();
  const sizes = list(() => [name(), int()][1]);
  attributes();
  return Object.fromEntries(
    list(() => {
      const key = name();
      const shape = Array.from({ length: int() }, () => sizes[int()]);
      const own = attributes();
      const type = int();
      int();
      return [key, { shape, attributes: own, type, begin: int() }];
    })
  );
}

const bytes = gunzipSync(await cached('gistemp1200.nc.gz', GRID));
const { tempanomaly, lat: latitudes, time } = readHeader(bytes);
const [months, ROWS, COLUMNS] = tempanomaly.shape;
if (
  ROWS !== 90 ||
  COLUMNS !== 180 ||
  bytes.readFloatBE(latitudes.begin) !== -89
)
  throw new Error('grille : pas les mailles de 2 degrés attendues');
const day = (k) =>
  new Date(Date.UTC(1800, 0, 1 + bytes.readInt32BE(time.begin + 4 * k)));
if (
  day(0).getUTCFullYear() !== FIRST ||
  day(months - 1).getUTCMonth() !== (months - 1) % 12
)
  throw new Error('grille : mois inattendus');
const cells = ROWS * COLUMNS;
const fill = tempanomaly.attributes._FillValue[0];
const scale = tempanomaly.attributes.scale_factor[0];
const years = Math.ceil(months / 12);
/** Les mois mesurés de la dernière année : douze si elle est finie. */
const lastMonths = months - (years - 1) * 12;
const shown = lastMonths >= MONTHS ? years : years - 1;

const exact = new Float32Array(shown * cells).fill(NaN);
const image = new Uint8Array(shown * cells);
for (let y = 0; y < shown; y++)
  for (let i = 0; i < cells; i++) {
    let sum = 0;
    let count = 0;
    for (let m = y * 12; m < Math.min(months, y * 12 + 12); m++) {
      const value = bytes.readInt16BE(tempanomaly.begin + 2 * (m * cells + i));
      if (value === fill) continue;
      sum += value * scale;
      count++;
    }
    if (count < MONTHS) continue;
    const mean = sum / count;
    const step = ZERO + Math.round(mean * 10);
    if (step < 1 || step > 255)
      throw new Error(`écart hors d'échelle : ${mean}`);
    exact[y * cells + i] = mean;
    image[y * cells + i] = step;
  }

/** La moyenne publiée : la colonne « J-D », de janvier à décembre, et pour l'année en cours celle de ses mois. */
const rows = (await cached('global.csv', TABLE))
  .toString('utf8')
  .split('\n')
  .map((line) => line.trim().split(','))
  .filter(([year]) => /^\d{4}$/.test(year));
const globe = Array.from({ length: shown }, (_, y) => {
  const row = rows.find(([year]) => Number(year) === FIRST + y);
  const known = row.slice(1, 13).filter((value) => value !== '***');
  const value =
    row[13] === '***'
      ? known.reduce((sum, month) => sum + Number(month), 0) / known.length
      : Number(row[13]);
  return Number(value.toFixed(2));
});

const weight = (r) => Math.cos(((r + 0.5) * 2 - 90) * (Math.PI / 180));
const meanOf = (y, from = -90, to = 90) => {
  let [sum, total] = [0, 0];
  for (let r = (from + 90) / 2; r < (to + 90) / 2; r++)
    for (let c = 0; c < COLUMNS; c++) {
      const value = exact[y * cells + r * COLUMNS + c];
      if (Number.isNaN(value)) continue;
      sum += value * weight(r);
      total += weight(r);
    }
  return sum / total;
};
// Témoin : la grille redonne la moyenne de la NASA. Les premières années, à moitié vides, s'en écartent un peu plus.
let worst = 0;
for (let y = 0; y < shown; y++) {
  const gap = Math.abs(meanOf(y) - globe[y]);
  worst = Math.max(worst, gap);
  if (gap > (y < 20 ? 0.12 : 0.05))
    throw new Error(`${FIRST + y} : ${meanOf(y)} contre ${globe[y]}`);
}

/** Les dix dernières années complètes. */
const lastFull = FIRST + years - (lastMonths === 12 ? 1 : 2);
const over = (i, from, to) => {
  const values = [];
  for (let year = from; year <= to; year++) {
    const value = exact[(year - FIRST) * cells + i];
    if (!Number.isNaN(value)) values.push(value);
  }
  return values.length === to - from + 1
    ? values.reduce((sum, value) => sum + value, 0) / values.length
    : null;
};
const change = (i) => {
  const before = over(i, ...EARLY);
  const now = over(i, lastFull - 9, lastFull);
  return before === null || now === null ? null : now - before;
};
/** L'endroit de l'Atlantique Nord qui s'est le plus refroidi. */
let cold = null;
for (let lat = 41; lat < 65; lat += 2)
  for (let lon = -59; lon < -10; lon += 2) {
    const value = change(((lat + 89) / 2) * COLUMNS + (lon + 179) / 2);
    if (value !== null && (!cold || value < cold.value))
      cold = { lat, lon, value };
  }
if (!(cold?.value < -0.1)) throw new Error('Atlantique Nord : rien de froid');

const arctic =
  Array.from({ length: 10 }, (_, k) =>
    meanOf(lastFull - FIRST - k, 64, 90)
  ).reduce((sum, value) => sum + value, 0) / 10;
const webp = await sharp(Buffer.from(image), {
  raw: { width: COLUMNS, height: ROWS * shown, channels: 1 },
})
  .webp({ lossless: true, effort: 6 })
  .toBuffer();
const index = {
  retrieved: readFileSync(stamp, 'utf8'),
  source: PAGES.source.url,
  first: FIRST,
  rows: ROWS,
  columns: COLUMNS,
  zero: ZERO,
  mean: Number(
    (image.reduce((sum, byte) => sum + byte, 0) / image.length).toFixed(3)
  ),
  lastMonths: shown === years ? lastMonths : 12,
  /** Les dix dernières années complètes au nord de 64°, et sur le globe. */
  lastFull,
  arcticDecade: Number(arctic.toFixed(2)),
  globe,
  places: [
    { id: 'arctic', lat: 78.2, lon: 15.6, page: PAGES.arctic.url },
    {
      id: 'cold-spot',
      lat: cold.lat,
      lon: cold.lon,
      page: PAGES['cold-spot'].url,
    },
    { id: 'el-nino', lat: -1, lon: -145, page: PAGES['el-nino'].url },
  ],
};
const files = {
  'index.json': Buffer.from(`${JSON.stringify(index)}\n`),
  'years.webp': webp,
};
mkdirSync(OUT, { recursive: true });
for (const [name, content] of Object.entries(files)) {
  const file = join(OUT, name);
  if (check) {
    if (!existsSync(file) || !readFileSync(file).equals(content))
      throw new Error(`${name} a changé : relancer warming:generate`);
  } else writeFileSync(file, content);
  console.log(`${name} : ${content.length} o`);
}
console.log(
  `${shown} années, jusqu'à ${FIRST + shown - 1} (${index.lastMonths} mois) ; écart à la NASA ${worst.toFixed(3)} au pire ; Arctique ${arctic.toFixed(2)} ; le plus froid ${JSON.stringify(cold)}`
);
