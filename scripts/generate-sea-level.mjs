/* global AbortSignal, Buffer, console, fetch, process, setTimeout */
/**
 * LA MER QUI MONTE ET QUI DESCEND (lot 70) : `pnpm sealevel:generate` → `public/assets/sea-level/`.
 *
 *  - `relief.webp` : une case toutes les 5 minutes d'arc (9 km). Rouge : le niveau de la mer, en mètres, à partir duquel l'eau couvre cet endroit
 *    (`OFFSET` en est le zéro) ; vert : le même une fois la glace ôtée, toujours plus petit que le rouge sous une calotte d'aujourd'hui et égal ailleurs ; bleu : la glace d'il y a 20 000
 *    ans dans l'hémisphère nord.
 *  - `index.json` : les niveaux publiés, l'histoire de 800 000 ans, les surfaces calculées.
 *
 * Relief ETOPO1 de la NOAA, avec et sans la glace (domaine public). L'eau ne saute pas par-dessus une crête : une cuvette plus basse que la mer
 * n'est noyée que le jour où la mer passe son seuil (le plus bas des cols qui y mènent). Histoire du niveau : Spratt et Lisiecki 2016. Glace :
 * figure 3a de Batchelor et al. 2019 (CC BY 4.0), calée sur le trait des côtes d'ETOPO1.
 *
 * Cache : `.cache/sea-level/`. `--refresh` relit tout, `--check` compare aux fichiers livrés sans les écrire.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/sea-level');
const OUT = join(ROOT, 'public/assets/sea-level');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');

const PAGES = {
  future: {
    url: 'https://www.usgs.gov/faqs/how-would-sea-level-change-if-all-glaciers-melted',
    words: ['rise approximately 70 meters'],
  },
  iceAge: {
    url: 'https://pubs.usgs.gov/fs/fs2-00/',
    words: [
      'about 125 meters below today',
      'last glacial maximum about 20,000 years ago',
    ],
  },
  today: {
    url: 'https://www.climate.gov/news-features/understanding-climate/climate-change-global-sea-level',
    words: [
      '21–24 centimeters) since 1880',
      '2.5 times the average rate',
      'sea level in 2100 is projected',
    ],
  },
  doggerland: {
    url: 'https://utmsi.utexas.edu/?p=1796',
    words: ['who hunted abundant game', 'vanished by about 8500 years ago'],
  },
  sahul: {
    url: 'https://news.griffith.edu.au/2023/12/21/australian-atlantis-ancient-submerged-landscapes-reveal-a-mosaic-of-human-habitation/',
    words: ['landmass comprising Australia and New Guinea'],
  },
  cosquer: {
    url: 'https://news.cnrs.fr/articles/the-mysteries-of-the-cosquer-cave',
    words: [
      'a depth of 37 metres',
      'six to ten kilometres from the shore',
      'monk seals and great auks',
    ],
  },
  rebound: {
    url: 'https://oceanservice.noaa.gov/facts/glacial-adjustment.html',
    words: [
      'the land once under and around the ice is still rising and falling',
    ],
  },
  bridge: {
    url: 'https://www.nps.gov/bela/learn/beringia.htm',
    words: [
      'flat grassy treeless plain emerged connecting Asia to North America',
      'one thousand miles from north to south',
    ],
  },
};
const ICE_AGE_M = -125;
const ALL_MELTED_M = 70;
const HISTORY =
  'https://www.ncei.noaa.gov/pub/data/paleo/contributions_by_author/spratt2016/spratt2016.txt';
const SURFACE =
  'https://upwell.pfeg.noaa.gov/erddap/griddap/etopo180.nc?altitude%5B(-90):5:(90)%5D%5B(-180):5:(180)%5D';
const bedrock = (from) =>
  `https://pae-paha.pacioos.hawaii.edu/erddap/griddap/etopo1_bedrock.nc?z%5B(${from}):5:(${from + 5})%5D%5B(-180):5:(180)%5D`;
/** Les latitudes où il y a une calotte aujourd'hui : Antarctique et Groenland. */
const ICE_BANDS = [-90, -85, -80, -75, -70, -65, 55, 60, 65, 70, 75, 80];
const FIGURE =
  'https://media.springernature.com/full/springer-static/image/art%3A10.1038%2Fs41467-019-11601-2/MediaObjects/41467_2019_11601_Fig3_HTML.png';

const [ROWS, COLS] = [2161, 4320];
const OFFSET = 140;
/** Les mers que la grille ferme alors qu'un détroit étroit les ouvre : mer Noire, Marmara, Azov, Baltique, golfe Persique, mer Rouge, Méditerranée. */
const OPEN_SEAS = [
  [0, -30],
  [43, 34],
  [40.7, 28],
  [46, 37],
  [58, 20],
  [27, 51],
  [20, 38.5],
  [35, 18],
];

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
async function cached(name, url) {
  const file = join(CACHE, name);
  if (refresh || !existsSync(file)) {
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, await get(url));
  }
  return readFileSync(file);
}

for (const [name, { url, words }] of Object.entries(PAGES)) {
  const text = (await cached(`${name}.html`, url))
    .toString('utf8')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|\u00a0/g, ' ')
    .replace(/\s+/g, ' ');
  for (const word of words)
    if (!text.includes(word)) fail(`${url} ne dit plus « ${word} »`);
}

// ── l'histoire : un niveau tous les mille ans ──
const history = (await cached('spratt2016.txt', HISTORY))
  .toString('utf8')
  .split(/\r?\n/)
  .filter((line) => /^\d/.test(line))
  .map((line) => line.split('\t').map(Number));
if (history.length !== 799 || history.some(([age], i) => age !== i))
  fail(`l'histoire compte ${history.length} lignes`);
/** La version à sept relevés jusqu'à 430 000 ans, celle à cinq au-delà. Calée par ses auteurs sur un niveau nul il y a 5 000 ans : plus près, son bruit dépasse ce qu'a fait la mer. */
const metres = history.map((row, age) =>
  age < 5 ? 0 : Math.round(Number.isFinite(row[1]) ? row[1] : row[5])
);
const spread = history.map((row) =>
  Number.isFinite(row[1]) ? row[2] : row[6]
);
if (
  Math.min(...metres.slice(15, 30)) > -115 ||
  Math.abs(metres[20] - ICE_AGE_M) > 12 ||
  metres[125] < -25
)
  fail("l'histoire ne montre plus la dernière glaciation");

// ── le relief, avec et sans la glace ──
/** Un fichier NetCDF classique : les hauteurs en dernier, gros boutiste. */
function grid(buffer, rows, bytes) {
  const wide = COLS + 1;
  const size = rows * wide * bytes;
  const start = buffer.length - size - (size % 4);
  const out = new Float32Array(rows * COLS);
  for (let y = 0; y < rows; y++)
    for (let x = 0; x < COLS; x++) {
      const at = start + (y * wide + x) * bytes;
      out[y * COLS + x] =
        bytes === 2 ? buffer.readInt16BE(at) : buffer.readFloatBE(at);
    }
  return out;
}
const surface = grid(await cached('ice180.nc', SURFACE), ROWS, 2);
const bed = Float32Array.from(surface);
for (const from of ICE_BANDS) {
  const band = grid(await cached(`bed_${from}.nc`, bedrock(from)), 61, 4);
  bed.set(band, (from + 90) * 12 * COLS);
}
const at = (map, lat, lon) =>
  map[Math.round((lat + 90) * 12) * COLS + Math.round((lon + 180) * 12)];
// Témoins : l'Everest, les Mariannes, le milieu du Groenland creux sous sa glace, le pôle Sud.
if (
  at(surface, 28, 87) < 3500 ||
  at(surface, 11.35, 142.2) > -7000 ||
  at(surface, 72, -40) < 2800 ||
  at(bed, 72, -40) > 500 ||
  at(surface, -89, 0) < 2500 ||
  at(bed, -89, 0) > 800
)
  fail('une grille de relief est décalée');
const icy = (i) => surface[i] - bed[i] > 30;

/**
 * LE SEUIL : le niveau de la mer à partir duquel l'eau couvre chaque case. Sous l'eau aujourd'hui, c'est le fond ; à terre, le plus bas des cols
 * qui mènent à la mer. Files par mètre, de la mer vers les terres.
 */
function thresholds(height) {
  const TOP = 115;
  const level = new Int16Array(ROWS * COLS).fill(TOP);
  const seen = new Uint8Array(ROWS * COLS);
  const queues = Array.from({ length: TOP + 1 }, () => []);
  const around = (i, visit) => {
    const y = Math.floor(i / COLS);
    const x = i % COLS;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        if ((!dy && !dx) || y + dy < 0 || y + dy >= ROWS) continue;
        visit((y + dy) * COLS + ((x + dx + COLS) % COLS));
      }
  };
  for (const [lat, lon] of OPEN_SEAS) {
    const i = Math.round((lat + 90) * 12) * COLS + Math.round((lon + 180) * 12);
    if (height[i] >= 0) fail(`pas d'eau à ${lat}, ${lon}`);
    if (!seen[i]) {
      seen[i] = 1;
      queues[0].push(i);
    }
  }
  for (let now = 0; now <= TOP; now++) {
    const queue = queues[now];
    while (queue.length) {
      const i = queue.pop();
      level[i] = now === 0 ? Math.min(0, Math.round(height[i])) : now;
      around(i, (j) => {
        if (seen[j]) return;
        const needs = Math.max(now, Math.ceil(height[j]));
        if (needs > TOP) return;
        seen[j] = 1;
        queues[needs].push(j);
      });
    }
  }
  return level;
}
const level = thresholds(surface);
const bare = thresholds(bed);

// ── la glace d'il y a 20 000 ans, lue sur la figure ──
const figure = await sharp(await cached('figure3.png', FIGURE))
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const PANEL = { x0: 4, x1: 998, y0: 4, y1: 698 };
const pixel = (x, y) => {
  const i = (Math.round(y) * figure.info.width + Math.round(x)) * 3;
  return [figure.data[i], figure.data[i + 1], figure.data[i + 2]];
};
/** Rouge (LGM seul) et orange (LGM et MIS 4) ; le jaune est l'autre époque seule. */
const isIce = ([r, g, b]) => r > 215 && g < 185 && b < 60;
const isOther = ([r, g, b]) => r > 215 && g >= 185 && b < 90;
const isSea = ([r, , b]) => b > r + 8;
const RAD = Math.PI / 180;
/** Lambert équivalente, centrée sur le pôle Nord, le méridien de Greenwich vers le bas. */
const place = (lat, lon, [cx, cy, scale]) => {
  const rho = 2 * Math.sin(((90 - lat) / 2) * RAD) * scale;
  return [cx + rho * Math.sin(lon * RAD), cy + rho * Math.cos(lon * RAD)];
};
/** Quelle part des endroits tirés a la même couleur (mer ou terre) sur la figure et sur le relief. */
const probes = [];
for (let lat = 35; lat < 88; lat += 1.5)
  for (let lon = -180; lon < 180; lon += 1.5 / Math.cos(lat * RAD)) {
    const height = at(surface, lat, Math.min(179.9, lon));
    if (Math.abs(height) > 25) probes.push([lat, lon, height < 0]);
  }
function agreement(fit) {
  let [same, all] = [0, 0];
  for (const [lat, lon, sea] of probes) {
    const [x, y] = place(lat, lon, fit);
    if (x < PANEL.x0 || x > PANEL.x1 || y < PANEL.y0 || y > PANEL.y1) continue;
    if (x > 815 && y < 120) continue; // la légende
    const ink = pixel(x, y);
    if (isIce(ink) || isOther(ink)) continue;
    all++;
    if (isSea(ink) === sea) same++;
  }
  return all < 500 ? 0 : same / all;
}
let fit = [500, 370, 500];
let best = agreement(fit);
for (const [reach, step] of [
  [140, 20],
  [24, 6],
  [8, 2],
  [2, 0.5],
]) {
  const from = fit;
  for (let dx = -reach; dx <= reach; dx += step)
    for (let dy = -reach; dy <= reach; dy += step)
      for (let ds = -reach * 1.6; ds <= reach * 1.6; ds += step) {
        const next = [from[0] + dx, from[1] + dy, from[2] + ds];
        const score = agreement(next);
        if (score > best) [best, fit] = [score, next];
      }
}
if (best < 0.95)
  fail(`la figure ne se cale qu'à ${Math.round(best * 100)} % (${fit})`);

const shade = Buffer.alloc(ROWS * COLS * 3);
const cell = (y) => (6371 * (RAD / 12)) ** 2 * Math.cos((y / 12 - 90) * RAD);
const areas = { iceAge: 0 };
/** Ce que la terre gagne ou perd, par niveau de la mer, hors des calottes d'aujourd'hui. */
const [FIRST_M, STEP_M] = [-130, 5];
const change = Array((ALL_MELTED_M - FIRST_M) / STEP_M + 1).fill(0);
for (let y = 0; y < ROWS; y++)
  for (let x = 0; x < COLS; x++) {
    const i = y * COLS + x;
    const out = ((ROWS - 1 - y) * COLS + x) * 3;
    shade[out] = Math.max(0, Math.min(255, level[i] + OFFSET));
    // Le vert doit rester lisible comme « sous la glace » même là où les deux dépassent l'échelle.
    shade[out + 1] = icy(i)
      ? Math.max(0, Math.min(shade[out] - 5, bare[i] + OFFSET))
      : shade[out];
    const [lat, lon] = [y / 12 - 90, x / 12 - 180];
    let ice = false;
    if (lat > 35) {
      const [px, py] = place(lat, lon, fit);
      ice =
        px > PANEL.x0 &&
        px < PANEL.x1 &&
        py > PANEL.y0 &&
        py < PANEL.y1 &&
        !(px > 815 && py < 120) &&
        isIce(pixel(px, py));
    }
    shade[out + 2] = ice ? 255 : 0;
    const km2 = cell(y);
    if (!icy(i))
      for (let k = 0; k < change.length; k++) {
        const sea = FIRST_M + k * STEP_M;
        if (sea < 0 && level[i] < 0 && level[i] >= sea) change[k] += km2;
        if (sea > 0 && level[i] >= 0 && level[i] < sea) change[k] -= km2;
      }
    if (ice) areas.iceAge += km2;
  }
// Témoins : la Manche et le détroit de Béring se vident, la Caspienne attend son seuil, le Canada est sous la glace, la Sibérie non.
const code = (channel, lat, lon) =>
  shade[
    ((ROWS - 1 - Math.round((lat + 90) * 12)) * COLS +
      Math.round((lon + 180) * 12)) *
      3 +
      channel
  ];
if (
  code(0, 50.2, -0.5) <= OFFSET + ICE_AGE_M ||
  code(0, 65.9, -169.2) <= OFFSET + ICE_AGE_M ||
  code(0, 46.5, 50) <= OFFSET + 5 ||
  code(0, 27, -81) >= OFFSET + ALL_MELTED_M ||
  code(2, 55, -85) !== 255 ||
  code(2, 63, 17) !== 255 ||
  code(2, 62, 100) !== 0 ||
  code(2, 48.9, 2.3) !== 0
)
  fail('un lieu témoin ne répond pas comme attendu');

const million = (km2) => Number((km2 / 1e6).toFixed(1));
const index = {
  retrieved: '2027-01-01',
  rows: ROWS,
  columns: COLS,
  offset: OFFSET,
  iceAge: { metres: ICE_AGE_M, years: 20_000 },
  allMelted: ALL_MELTED_M,
  since1880Cm: [21, 24],
  firstM: FIRST_M,
  stepM: STEP_M,
  /** Terres gagnées ou perdues à chaque niveau, en millions de kilomètres carrés. */
  land: change.map(million),
  iceAgeIce: million(areas.iceAge),
  spreadM: Math.round(
    spread.reduce((sum, value) => sum + value, 0) / spread.length
  ),
  history: metres,
  pages: Object.fromEntries(
    Object.entries(PAGES).map(([name, { url }]) => [name, url])
  ),
  sources: {
    relief: 'https://doi.org/10.7289/V5C8276M',
    history: 'https://doi.org/10.5194/cp-12-1079-2016',
    ice: 'https://doi.org/10.1038/s41467-019-11601-2',
  },
};
const image = await sharp(shade, {
  raw: { width: COLS, height: ROWS, channels: 3 },
})
  .webp({ lossless: true, effort: 6 })
  .toBuffer();
const text = `${JSON.stringify(index)}\n`;
if (check) {
  const shipped = await sharp(join(OUT, 'relief.webp')).raw().toBuffer();
  if (
    readFileSync(join(OUT, 'index.json'), 'utf8') !== text ||
    !shipped.equals(shade)
  )
    fail('les fichiers livrés ne correspondent plus à leurs sources');
} else {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'relief.webp'), image);
  writeFileSync(join(OUT, 'index.json'), text);
}
console.log(
  `terres : ${index.land.join(' ')} M km² ; glace de la figure calée à ${(best * 100).toFixed(1)} % (${fit.join(', ')}), ${index.iceAgeIce} M km² ; niveau le plus bas ${Math.min(...metres)} m il y a ${metres.indexOf(Math.min(...metres))} 000 ans ; relief.webp ${image.length} octets, index.json ${text.length}`
);
