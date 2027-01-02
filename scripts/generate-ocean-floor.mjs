/* global AbortSignal, Buffer, console, fetch, process, setTimeout */
/**
 * LES OCÉANS VIDÉS (lot 82) : `pnpm oceanfloor:generate` → `public/assets/ocean-floor/`.
 *
 *  - `depth.webp` : la profondeur d'une case toutes les 5 minutes d'arc (9 km), du pôle Nord vers le sud ; 0 à terre, sinon 1 à 255, la racine
 *    carrée de la profondeur (les hauts-fonds y gardent leur finesse).
 *  - `shade.webp` : l'ombre du relief, fonds et terres, éclairé du nord-ouest et exagéré.
 *  - `index.json` : ce qui est à sec et l'eau qui reste à chaque niveau, et les pages des explications.
 *
 * Relief ETOPO1 de la NOAA (domaine public), avec sa glace, dans le cache de `sealevel:generate`. Seule la mer se vide : une eau qui n'y communique
 * pas (la Caspienne) reste une terre. Témoins : la profondeur moyenne que publie la NOAA, et ce que la NASA voit en vidant les mêmes océans.
 *
 * Cache : `.cache/ocean-floor/`. `--refresh` relit tout, `--check` compare aux fichiers livrés sans les écrire.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/ocean-floor');
const OUT = join(ROOT, 'public/assets/ocean-floor');
const RELIEF = join(ROOT, '.cache/sea-level/ice180.nc');
const SURFACE =
  'https://upwell.pfeg.noaa.gov/erddap/griddap/etopo180.nc?altitude%5B(-90):5:(90)%5D%5B(-180):5:(180)%5D';
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');

const PAGES = {
  drain: {
    url: 'https://svs.gsfc.nasa.gov/3487/',
    words: [
      'mostly visible by a depth of 140 meters',
      'mid-ocean ridges start to appear at a depth of 2000 to 3000 meters',
      'By 6000 meters, most of the ocean is drained except for the deep ocean trenches',
    ],
  },
  depth: {
    url: 'https://oceanservice.noaa.gov/facts/oceandepth.html',
    words: ['is about 3,682 meters', 'approximately 10,935 meters'],
  },
  ridge: {
    url: 'https://oceanexplorer.noaa.gov/ocean-fact/mid-ocean-ridge/',
    words: [
      'nearly 65,000 kilometers',
      'longest and largest mountain range on Earth',
    ],
  },
  hawaii: {
    url: 'https://oceanservice.noaa.gov/facts/highestpoint.html',
    words: ['rises more than 10,210 meters from base to peak'],
  },
  mapped: {
    url: 'https://oceanservice.noaa.gov/facts/exploration.html',
    words: ['As of April 2026, 28.7% of the global seafloor'],
  },
  mediterranean: {
    url: 'https://en.wikipedia.org/wiki/Messinian_salinity_crisis',
    words: ['Mediterranean Sea dried up', '5.96'],
  },
  zealandia: {
    url: 'https://en.wikipedia.org/wiki/Zealandia',
    words: ['(94%) remains submerged'],
  },
  tower: {
    url: 'https://en.wikipedia.org/wiki/Eiffel_Tower',
    words: ['The tower is 330 metres'],
  },
};
/** Ce que la NOAA dit de la profondeur moyenne et du point le plus profond, en mètres. */
const MEAN_M = 3682;
const DEEPEST_M = 10_935;

const [COLS, ROWS] = [4320, 2160];
const SCALE_M = 11_000;
const STEP_M = 100;
const RAD = Math.PI / 180;
/** Le relief ne fait que quelques kilomètres sur un globe de 6 371 : sans l'exagérer, son ombre ne se verrait pas. */
const EXAGGERATION = 9;
const FLAT = 150;

const fail = (message) => {
  console.error(`REFUSÉ : ${message}`);
  process.exit(1);
};
async function get(url, tries = 4) {
  for (let i = 1; ; i++)
    try {
      const answer = await fetch(url, {
        headers: { 'user-agent': 'small-body-catalogue/1.0' },
        signal: AbortSignal.timeout(280_000),
      });
      if (!answer.ok) throw new Error(String(answer.status));
      return Buffer.from(await answer.arrayBuffer());
    } catch (error) {
      if (i === tries) fail(`${url} : ${error.message}`);
      await new Promise((done) => setTimeout(done, 5000));
    }
}
async function cached(file, url) {
  if (refresh || !existsSync(file)) {
    mkdirSync(join(file, '..'), { recursive: true });
    writeFileSync(file, await get(url));
  }
  return readFileSync(file);
}

await Promise.all(
  Object.entries(PAGES).map(async ([name, { url, words }]) => {
    const text = (await cached(join(CACHE, `${name}.html`), url))
      .toString('utf8')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;|&#160;|\u00a0/g, ' ')
      .replace(/\s+/g, ' ')
      .replace(/ ([.,)])/g, '$1');
    for (const word of words)
      if (!text.includes(word)) fail(`${url} ne dit plus « ${word} »`);
  })
);

// ── le relief, du nord au sud ; la dernière rangée, le pôle Sud, est une terre ──
const raw = await cached(RELIEF, SURFACE);
const wide = COLS + 1;
const size = (ROWS + 1) * wide * 2;
const start = raw.length - size - (size % 4);
const height = new Int16Array(ROWS * COLS);
for (let y = 0; y < ROWS; y++)
  for (let x = 0; x < COLS; x++)
    height[y * COLS + x] = raw.readInt16BE(start + ((ROWS - y) * wide + x) * 2);
const cellAt = (lat, lon) =>
  Math.round((90 - lat) * 12) * COLS + (Math.round((lon + 180) * 12) % COLS);

// ── la mer d'un seul tenant, et celles qu'un détroit plus étroit qu'une case en sépare ──
const SEAS = [
  [0, -30],
  [43, 34],
  [40.7, 28],
  [46, 37],
  [58, 20],
  [27, 51],
  [20, 38.5],
  [35, 18],
];
const wet = new Uint8Array(ROWS * COLS);
const queue = SEAS.map(([lat, lon]) => cellAt(lat, lon));
for (const i of queue) {
  if (height[i] >= 0) fail('une mer part d’une terre');
  wet[i] = 1;
}
while (queue.length) {
  const i = queue.pop();
  const [y, x] = [Math.floor(i / COLS), i % COLS];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) {
      if (y + dy < 0 || y + dy >= ROWS) continue;
      const j = (y + dy) * COLS + ((x + dx + COLS) % COLS);
      if (wet[j] || height[j] >= 0) continue;
      wet[j] = 1;
      queue.push(j);
    }
}

// ── la profondeur, et l'ombre ──
const depth = Buffer.alloc(ROWS * COLS);
const shade = Buffer.alloc(ROWS * COLS);
const LIGHT = [-0.5, 0.5, Math.SQRT1_2];
for (let y = 0; y < ROWS; y++) {
  const across = 2 * 9276 * Math.max(0.12, Math.cos((90 - y / 12) * RAD));
  for (let x = 0; x < COLS; x++) {
    const i = y * COLS + x;
    if (wet[i])
      depth[i] =
        1 + Math.round(254 * Math.sqrt(Math.min(1, -height[i] / SCALE_M)));
    const east = height[y * COLS + ((x + 1) % COLS)];
    const west = height[y * COLS + ((x + COLS - 1) % COLS)];
    const north = height[Math.max(0, y - 1) * COLS + x];
    const south = height[Math.min(ROWS - 1, y + 1) * COLS + x];
    const slope = [
      (-(east - west) / across) * EXAGGERATION,
      (-(north - south) / (2 * 9276)) * EXAGGERATION,
    ];
    const lit =
      (slope[0] * LIGHT[0] + slope[1] * LIGHT[1] + LIGHT[2]) /
      Math.hypot(slope[0], slope[1], 1);
    shade[i] = Math.max(0, Math.min(255, (lit / LIGHT[2]) * FLAT));
  }
}

const images = await Promise.all([
  sharp(depth, { raw: { width: COLS, height: ROWS, channels: 1 } })
    .toColourspace('b-w')
    .webp({ lossless: true, effort: 6 })
    .toBuffer(),
  sharp(shade, { raw: { width: COLS, height: ROWS, channels: 1 } })
    .toColourspace('b-w')
    .webp({ quality: 62, effort: 6 })
    .toBuffer(),
]);
const grey = (file) => sharp(file).extractChannel(0).raw().toBuffer();

// ── ce qui est à sec, et l'eau qui reste, tous les cent mètres ──
const levels = SCALE_M / STEP_M + 1;
const area = (y) => Math.cos((90 - y / 12) * RAD);
let [sea, water, deepest] = [0, 0, 0];
const [dry, left] = [Array(levels).fill(0), Array(levels).fill(0)];
for (let y = 0; y < ROWS; y++)
  for (let x = 0; x < COLS; x++) {
    const i = y * COLS + x;
    if (!wet[i]) continue;
    const [metres, part] = [-height[i], area(y)];
    sea += part;
    water += part * metres;
    deepest = Math.max(deepest, metres);
    for (let k = 0; k < levels; k++) {
      if (metres <= k * STEP_M) dry[k] += part;
      else left[k] += part * (metres - k * STEP_M);
    }
  }
const share = (value, whole) => Number(((100 * value) / whole).toFixed(1));
const index = {
  retrieved: '2027-01-02',
  rows: ROWS,
  columns: COLS,
  scaleM: SCALE_M,
  stepM: STEP_M,
  /** La moyenne de chaque image, pour savoir si un navigateur brouille ce qu'il relit. */
  means: [depth, await grey(images[1])].map((bytes) =>
    Number((bytes.reduce((a, b) => a + b, 0) / bytes.length).toFixed(3))
  ),
  flat: FLAT,
  deepestM: DEEPEST_M,
  /** La part du fond à sec, puis celle de l'eau qui reste, en centièmes, à chaque niveau. */
  dry: dry.map((value) => share(value, sea)),
  left: left.map((value) => Number(((100 * value) / water).toPrecision(3))),
  pages: Object.fromEntries(
    Object.entries(PAGES).map(([name, { url }]) => [name, url])
  ),
  relief: 'https://doi.org/10.7289/V5C8276M',
};

// Témoins : la moyenne et le fond publiés, puis les trois paliers que la NASA décrit en vidant les mêmes océans.
const mean = water / sea;
const near = (lat, lon) => -height[cellAt(lat, lon)];
if (Math.abs(mean / MEAN_M - 1) > 0.02)
  fail(`profondeur moyenne de ${mean} m, la NOAA publie ${MEAN_M}`);
if (deepest > DEEPEST_M || deepest < DEEPEST_M - 500)
  fail(`le point le plus profond est à ${deepest} m`);
if (near(50.2, -0.5) > 140 || near(4, 109) > 140)
  fail('la Manche ou la mer de Chine ne sont pas à sec à 140 m');
const crest = (lat, from, to) => {
  let best = Infinity;
  for (let lon = from; lon <= to; lon += 1 / 12)
    best = Math.min(best, near(lat, lon));
  return best;
};
for (const [lat, from, to] of [
  [30, -46, -38],
  [-20, -16, -8],
])
  if (crest(lat, from, to) > 3000)
    fail(`la dorsale n'affleure pas à 3 000 m, à ${lat}°`);
if (index.dry[60] < 97 || index.dry[30] > 35)
  fail(`à sec : ${index.dry[30]} % à 3 000 m, ${index.dry[60]} % à 6 000 m`);
if (depth[cellAt(42, 51)] !== 0) fail('la Caspienne se vide');

const text = `${JSON.stringify(index)}\n`;
if (check) {
  if (
    readFileSync(join(OUT, 'index.json'), 'utf8') !== text ||
    !(await grey(join(OUT, 'depth.webp'))).equals(depth) ||
    !(await grey(join(OUT, 'shade.webp'))).equals(await grey(images[1]))
  )
    fail('les fichiers livrés ne correspondent plus à leurs sources');
} else {
  if (!(await grey(images[0])).equals(depth)) fail('la profondeur a changé');
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'depth.webp'), images[0]);
  writeFileSync(join(OUT, 'shade.webp'), images[1]);
  writeFileSync(join(OUT, 'index.json'), text);
}
console.log(
  `moyenne ${Math.round(mean)} m, fond ${deepest} m ; à sec : ${[1, 2, 10, 20, 30, 40, 50, 60, 80].map((k) => `${k * STEP_M} m ${index.dry[k]} % (reste ${index.left[k]} %)`).join(', ')} ; depth ${images[0].length} o, shade ${images[1].length} o, index ${text.length} o`
);
