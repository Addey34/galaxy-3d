/* global AbortSignal, Buffer, console, fetch, process, setTimeout */
/**
 * LES FORÊTS QUI DISPARAISSENT, ET POURQUOI (`pnpm forests:generate`, lot 87) → `public/assets/forest-loss/`. APRÈS `nightlights:generate`.
 *
 * La carte : « Global drivers of forest loss » (World Resources Institute et Google DeepMind, Zenodo 19485190, CC BY 4.0, 300 Mo), la cause
 * principale des arbres perdus de 2001 à 2025, par carré de 1 km. Ici, une case de 5 (ou 8, pour les téléphones) kilomètres garde sa cause la plus
 * fréquente et la part de ses carrés touchés : `causes.webp`, `causes-small.webp`, un octet par case (0 : rien ; sinon 1 + 6 x cause + part).
 * Les surfaces par pays, par an et par cause : Our World in Data, d'après Global Forest Watch (CC BY 4.0). Les pays : ceux de
 * `public/assets/night-lights/lands.webp`, relus par l'application au même endroit.
 *
 * Cache : `.cache/forests/`. `--refresh` relit tout, `--check` compare sans écrire.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { eachTile } from './lib/tiff-strips.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/forests');
const OUT = join(ROOT, 'public/assets/forest-loss');
const LANDS = join(ROOT, 'public/assets/night-lights/index.json');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');

const RECORD = 'https://zenodo.org/api/records/19485190';
const RASTER = 'drivers_forest_loss_1km_2001_2025_v1_3.tif';
const OWID =
  'https://ourworldindata.org/grapher/tree-cover-loss-by-dominant-driver';
/** Ce que disent la fiche et la visite, cherché dans la page citée. */
const PAGES = {
  causes: {
    url: 'https://www.wri.org/insights/forest-loss-drivers-data-trends',
    says: [
      '34% of tree cover losses worldwide from 2001-2025 were likely the result of permanent land use change',
      'Shifting cultivation drives 83% of tree cover loss in DRC',
      'they are replanted or allowed to naturally regenerate',
      'tree cover loss due to hard commodities comprised 30%',
      'increasing fires’ frequency, length and severity',
    ],
  },
  news: {
    url: 'https://www.wri.org/news/release-tropical-rainforest-loss-drops-36-2025-fires-threaten-global-progress',
    says: [
      'Tropical rainforest loss fell 36% in 2025',
      'Much of the global reduction was driven by Brazil',
      'reaching its lowest level on record',
    ],
  },
};
/** Les causes, dans l'ordre de la carte, et leur colonne chez Our World in Data. */
const CAUSES = [
  'permanent_agriculture',
  'hard_commodities',
  'shifting_cultivation',
  'logging',
  'wildfire',
  'settlements__and__infrastructure',
  'other_natural_disturbances',
];
/** Les six groupes montrés : champs, feu, coupe, culture sur brûlis, mines et villes, nature. */
const GROUPS = [[0], [4], [3], [2], [1, 5], [6]];
const WIDE = 36_000;
const HIGH = 14_000;
const NORTH = 84;
const LEVELS = 6;

mkdirSync(CACHE, { recursive: true });
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
async function get(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const answer = await fetch(url, {
        headers: { 'user-agent': 'small-body-catalogue/1.0' },
        signal: AbortSignal.timeout(600_000),
      });
      if (!answer.ok) throw new Error(`${url} : HTTP ${answer.status}`);
      return Buffer.from(await answer.arrayBuffer());
    } catch (error) {
      if (attempt === 4) throw new Error(`${url} illisible`, { cause: error });
      await sleep(3000 * attempt);
    }
  }
}
async function cached(name, url) {
  const file = join(CACHE, name);
  if (refresh || !existsSync(file)) writeFileSync(file, await get(url));
  return readFileSync(file);
}
for (const [name, { url, says }] of Object.entries(PAGES)) {
  const text = (await cached(`page-${name}.html`, url))
    .toString('utf8')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#0?39;|'/g, '’')
    .replace(/(&nbsp;|\s)+/g, ' ');
  for (const said of says)
    if (!text.includes(said)) throw new Error(`« ${said} » absent de ${url}`);
}
const record = JSON.parse(await cached('record.json', RECORD));
if (record.metadata.license?.id !== 'cc-by-4.0')
  throw new Error(`licence changée : ${record.metadata.license?.id}`);
if (!record.files.some(({ key }) => key === RASTER))
  throw new Error(`${RASTER} n'est plus dans la fiche`);
const table = (
  await cached('owid.csv', `${OWID}.csv?csvType=full&useColumnShortNames=true`)
)
  .toString('utf8')
  .trim()
  .split(/\r?\n/);
const read = join(CACHE, 'read.txt');
if (refresh || !existsSync(read))
  writeFileSync(read, new Date().toISOString().slice(0, 10));

/** La cause de chaque carré de 1 km, du nord au sud ; 255 : aucune. */
const causes = new Uint8Array(WIDE * HIGH);
const size = eachTile(
  await cached('drivers.tif', `${RECORD}/files/${RASTER}/content`),
  RASTER,
  (tile, x, y, bands) => {
    for (let j = 0; j < 512 && y + j < HIGH; j++)
      for (let i = 0; i < 512 && x + i < WIDE; i++)
        causes[(y + j) * WIDE + x + i] = tile[(j * 512 + i) * bands];
  }
);
if (size.columns !== WIDE || size.rows !== HIGH)
  throw new Error(`carte inattendue : ${size.columns} x ${size.rows}`);

/** Des cases de `side` carrés de côté : la cause la plus fréquente, et la part des carrés touchés. */
function shrink(side) {
  const [columns, rows] = [WIDE / side, HIGH / side];
  const bytes = Buffer.alloc(columns * rows);
  const seen = new Uint16Array(8);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < columns; x++) {
      seen.fill(0);
      for (let j = 0; j < side; j++)
        for (let i = 0; i < side; i++) {
          const cause = causes[(y * side + j) * WIDE + x * side + i];
          if (cause < 8) seen[cause]++;
        }
      let [all, most] = [0, 1];
      for (let cause = 1; cause < 8; cause++) {
        all += seen[cause];
        if (seen[cause] > seen[most]) most = cause;
      }
      // Un carré isolé sur vingt-cinq n'est pas une forêt perdue à cette échelle.
      if (all < side * side * 0.06) continue;
      const level = Math.floor((all / side ** 2) * LEVELS);
      bytes[y * columns + x] =
        1 + (most - 1) * LEVELS + Math.min(LEVELS - 1, level);
    }
  return { columns, rows, bytes };
}
const maps = [];
const images = [];
for (const [name, side, count] of [
  ['causes.webp', 5, 14],
  ['causes-small.webp', 8, 7],
]) {
  const { columns, rows, bytes } = shrink(side);
  maps.push({
    name,
    columns,
    // L'image se relit par bandes : un téléphone refuse d'en peindre vingt millions de points d'un coup.
    rows: rows / count,
    count,
    mean: Number((bytes.reduce((a, b) => a + b, 0) / bytes.length).toFixed(3)),
  });
  images.push([
    name,
    await sharp(bytes, { raw: { width: columns, height: rows, channels: 1 } })
      .webp({ lossless: true, effort: 6 })
      .toBuffer(),
  ]);
}

/** Les surfaces, en km², par pays et par groupe de causes. */
const columns = table[0].split(',');
const at = CAUSES.map((cause) =>
  columns.indexOf(`tree_cover_loss_ha__category_${cause}`)
);
if (at.includes(-1)) throw new Error(`colonnes : ${table[0]}`);
const first = 2001;
const byCode = new Map();
let last = first;
for (const line of table.slice(1)) {
  // Un nom entre guillemets peut porter une virgule : on compte depuis la fin.
  const cells = line.split(',');
  const shift = cells.length - columns.length;
  const code = cells[1 + shift];
  const year = Number(cells[2 + shift]);
  if (!code) continue;
  last = Math.max(last, year);
  const rows = byCode.get(code) ?? GROUPS.map(() => []);
  byCode.set(code, rows);
  GROUPS.forEach((group, g) => {
    rows[g][year - first] =
      group.reduce((sum, c) => sum + Number(cells[at[c] + shift] || 0), 0) /
      100;
  });
}
const filled = (rows) =>
  rows.map((list) =>
    Array.from({ length: last - first + 1 }, (_, k) => Math.round(list[k] ?? 0))
  );
const { lands, countries, north, south } = JSON.parse(
  readFileSync(LANDS, 'utf8')
);
const shapes = JSON.parse(
  readFileSync(join(ROOT, '.cache/night-lights/countries.geojson'), 'utf8')
);
const longCode = new Map(
  shapes.features.flatMap(({ properties: p }) => {
    const short = [p.ISO_A2_EH, p.ISO_A2].find((v) => /^[A-Z]{2}$/.test(v));
    return short ? [[short, p.ISO_A3_EH]] : [];
  })
);
for (const [short, long] of Object.entries({
  GF: 'GUF',
  MQ: 'MTQ',
  GP: 'GLP',
  RE: 'REU',
  YT: 'MYT',
}))
  longCode.set(short, long);
const losses = {};
for (const short of countries) {
  const rows = byCode.get(longCode.get(short));
  if (!rows) continue;
  const loss = filled(rows);
  if (loss.flat().reduce((a, b) => a + b, 0) > 0) losses[short] = loss;
}
const world = filled(byCode.get('OWID_WRL'));

const sum = (list) => list.reduce((a, b) => a + b, 0);
const share = (loss, group) => sum(loss[group]) / sum(loss.flat());
// Ce que racontent la fiche et la visite. Écrits à l'endroit : une valeur absente échoue elle aussi.
for (const [code, group, least] of [
  ['BR', 0, 0.7],
  ['ID', 0, 0.65],
  ['RU', 1, 0.7],
  ['SE', 2, 0.95],
  ['CD', 3, 0.75],
]) {
  const part = share(losses[code], group);
  console.log(code, part.toFixed(3));
  if (!(part > least)) throw new Error(`témoin : ${code}, ${part}`);
}
if (!(Math.abs(share(world, 0) + share(world, 4) - 0.35) < 0.03))
  throw new Error('témoin : la part perdue pour de bon');
const counted = Object.values(losses).reduce((a, l) => a + sum(l.flat()), 0);
if (!(counted > sum(world.flat()) * 0.985))
  throw new Error(`témoin : pays perdus en route, ${counted}`);

const index = {
  retrieved: readFileSync(read, 'utf8').trim(),
  source: 'https://doi.org/10.5281/zenodo.19485190',
  paper: 'https://doi.org/10.1088/1748-9326/add606',
  table: OWID,
  pages: Object.fromEntries(
    Object.entries(PAGES).map(([key, { url }]) => [key, url])
  ),
  first,
  last,
  mapLast: 2025,
  levels: LEVELS,
  north: NORTH,
  south: NORTH - HIGH / 100,
  maps,
  lands: { ...lands, north, south },
  countries,
  world,
  losses,
};
const outputs = [...images, ['index.json', Buffer.from(JSON.stringify(index))]];
mkdirSync(OUT, { recursive: true });
for (const [name, bytes] of outputs) {
  const path = join(OUT, name);
  if (check) {
    if (!existsSync(path) || !readFileSync(path).equals(bytes))
      throw new Error(`${name} ne correspond plus à sa source`);
  } else writeFileSync(path, bytes);
  console.log(name, bytes.length);
}
console.log(
  `${(sum(world.flat()) / 1e6).toFixed(2)} millions de km² de ${first} à ${last}, ${Object.keys(losses).length} pays`
);
