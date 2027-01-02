/* global AbortSignal, Buffer, console, fetch, process */
/**
 * LE PÔLE NORD QUI SE PROMÈNE (lot 76) : `pnpm magneticpole:generate` → `public/assets/magnetic/field.json`.
 *
 * Le chemin des deux pôles magnétiques, année par année depuis 1590 (NOAA, `NP.xy` et `SP.xy`), et les coefficients du champ magnétique de la
 * Terre depuis 1900 (IGRF, quatorzième édition), dont l'application tire la direction d'une boussole n'importe où. Domaine public l'un et l'autre.
 *
 * Témoins : une place par an, sans saut ; les phrases racontées sont cherchées dans leur page. Celui qui compte est dans
 * `core/magneticPole.test.ts` : là où la NOAA met le pôle, le champ calculé doit être vertical.
 *
 * Cache : `.cache/magnetic-pole/`. `--refresh` relit tout, `--check` compare au fichier livré sans l'écrire.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/magnetic-pole');
const OUT = join(ROOT, 'public/assets/magnetic/field.json');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');
const headers = { 'User-Agent': 'small-body-catalogue/1.0' };

const SITE = 'https://www.ngdc.noaa.gov';
const PAGES = {
  source: {
    url: 'https://www.ncei.noaa.gov/products/wandering-geomagnetic-poles',
    words: [
      'In 1831, James Clark Ross located the north dip pole position in northern Canada',
    ],
  },
  igrf: {
    url: 'https://www.ncei.noaa.gov/products/international-geomagnetic-reference-field',
    words: ['may be used freely by the public'],
  },
  cause: {
    url: 'https://www.esa.int/Applications/Observing_the_Earth/FutureEO/Swarm/Magnetic_north_and_the_elongating_blob',
    words: [
      'swirling liquid iron that makes up the outer core',
      'since the 1990s, this drift has turned into more of a sprint',
    ],
  },
  greenwich: {
    url: 'https://britgeopeople.blogspot.com/2019/08/when-zero-meets-zero-by-ciaran-beggan.html',
    words: [
      'By September 2019, for the first time in about 360 years, the compass needle will point directly to True North at Greenwich',
    ],
  },
  fairbanks: {
    url: 'https://www.ncei.noaa.gov/news/airport-runway-names-shift-magnetic-field',
    words: ['renamed runway 1L-19R to 2L-20R in 2009'],
  },
  resolute: {
    url: 'https://geomag.nrcan.gc.ca/mag_fld/magdec-en.php',
    words: ['a result of the weak horizontal component of the magnetic field'],
  },
  reversal: {
    url: 'https://www.usgs.gov/faqs/it-true-earths-magnetic-field-occasionally-reverses-its-polarity',
    words: ['about 780,000 years ago'],
  },
};
const PLACES = [
  { id: 'greenwich', lat: 51.478, lon: 0 },
  { id: 'fairbanks', lat: 64.815, lon: -147.856 },
  { id: 'resolute', lat: 74.72, lon: -94.97 },
];
const FIRST = 1590;
const FIELD_FIRST = 1900;
const STEP = 5;
const COEFFICIENTS = 195;

async function read(name, url) {
  const file = join(CACHE, name);
  if (existsSync(file) && !refresh) return readFileSync(file, 'utf8');
  const answer = await fetch(url, {
    headers,
    signal: AbortSignal.timeout(60_000),
  });
  if (!answer.ok) throw new Error(`${url} : ${answer.status}`);
  const bytes = Buffer.from(await answer.arrayBuffer());
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(file, bytes);
  return bytes.toString('utf8');
}

const plain = (html) =>
  html
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&rsquo;|&#8217;|&#039;/g, '’')
    .replace(/\s+/g, ' ');

/** Le chemin d'un pôle : [latitude, longitude], une place par an. */
function pathOf(text, name) {
  const places = text
    .split('\n')
    .map((line) => line.trim().split(/\s+/).map(Number))
    .filter((cells) => cells.length === 3 && cells.every(Number.isFinite));
  places.forEach(([, , year], i) => {
    if (year !== FIRST + i)
      throw new Error(`${name} : ${year} au lieu de ${FIRST + i}`);
  });
  const path = places.map(([lon, lat]) => [
    Number(lat.toFixed(3)),
    Number((lon > 180 ? lon - 360 : lon).toFixed(3)),
  ]);
  for (let i = 1; i < path.length; i++)
    if (Math.abs(path[i][0] - path[i - 1][0]) > 1)
      throw new Error(`${name} : un saut en ${FIRST + i}`);
  return path;
}

/** Les coefficients du champ, une liste par date, dans l'ordre g(1,0), g(1,1), h(1,1), g(2,0)… ; la dernière est ce qui change en un an. */
function fieldOf(text) {
  const rows = text
    .split('\n')
    .filter((line) => /^[gh]\s/.test(line))
    .map((line) => line.trim().split(/\s+/));
  const order = [];
  for (let n = 1; n <= 13; n++)
    for (let m = 0; m <= n; m++) {
      order.push(`g ${n} ${m}`);
      if (m) order.push(`h ${n} ${m}`);
    }
  if (rows.length !== COEFFICIENTS || order.length !== COEFFICIENTS)
    throw new Error(`IGRF : ${rows.length} coefficients`);
  const byName = new Map(rows.map((row) => [row.slice(0, 3).join(' '), row]));
  const dates = rows[0].length - 4;
  const heads = text
    .split('\n')
    .find((line) => line.startsWith('g/h'))
    .trim()
    .split(/\s+/)
    .slice(3, -1)
    .map(Number);
  heads.forEach((year, i) => {
    if (year !== FIELD_FIRST + STEP * i)
      throw new Error(`IGRF : ${year} n'est pas attendu`);
  });
  if (heads.length !== dates) throw new Error('IGRF : dates et colonnes');
  return Array.from({ length: dates + 1 }, (_, i) =>
    order.map((name) => Number(byName.get(name)[3 + i]))
  );
}

const pages = {};
for (const [name, { url, words }] of Object.entries(PAGES)) {
  const text = plain(await read(`${name}.html`, url));
  for (const phrase of words)
    if (!text.includes(phrase))
      throw new Error(`phrase absente de ${url} : « ${phrase} »`);
  pages[name] = url;
}
const north = pathOf(
  await read('NP.xy', `${SITE}/geomag/data/poles/NP.xy`),
  'NP.xy'
);
const south = pathOf(
  await read('SP.xy', `${SITE}/geomag/data/poles/SP.xy`),
  'SP.xy'
);
if (north.length !== south.length) throw new Error('deux chemins inégaux');
const field = fieldOf(
  await read('igrf14.txt', `${SITE}/IAGA/vmod/coeffs/igrf14coeffs.txt`)
);

const file = {
  retrieved: statSync(join(CACHE, 'NP.xy')).mtime.toISOString().slice(0, 10),
  first: FIRST,
  north,
  south,
  fieldFirst: FIELD_FIRST,
  fieldStep: STEP,
  field,
  places: PLACES,
  pages,
};
const text = `${JSON.stringify(file)}\n`;
if (check) {
  const live = { ...JSON.parse(readFileSync(OUT, 'utf8')), retrieved: '' };
  if (JSON.stringify(live) !== JSON.stringify({ ...file, retrieved: '' })) {
    console.error('field.json : à relancer, `pnpm magneticpole:generate`');
    process.exit(1);
  }
} else {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, text);
}
console.log(
  `${FIRST} à ${FIRST + north.length - 1}, champ de ${FIELD_FIRST} à ${FIELD_FIRST + STEP * (field.length - 1)} ; ${text.length} o`
);
