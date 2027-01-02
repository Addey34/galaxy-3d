/* global AbortSignal, Buffer, console, fetch, process */
/**
 * LA BANQUISE DEPUIS 1979 (lot 75) : `pnpm seaice:generate` → `public/assets/sea-ice/`.
 *
 * Sea Ice Index, version 4 (NSIDC, G02135), œuvre du gouvernement américain : mois par mois, aux deux pôles, les mailles de 25 km où la glace
 * couvre au moins 15 % de la mer, et l'étendue publiée en millions de km². Livré : un bit par maille (`north.webp`, `south.webp`, sans perte), mois
 * de l'année par mois de l'année, chaque carte ne gardant que ce qui change depuis l'année d'avant.
 *
 * La glace déborde de deux mailles sur la terre : la côte, plus fine que 25 km, la coupe à l'écran (`components/celestial/SeaIceShell`).
 *
 * Témoins : l'étendue recalculée sur la carte, maille par maille avec sa vraie surface, retombe sur celle que le NSIDC publie aux mois où la
 * glace bouge peu ; les phrases racontées sont cherchées dans leur page.
 *
 * Cache : `.cache/sea-ice/`. `--refresh` relit les listes, les étendues et les pages, et ce qui manque des cartes ; `--check` compare aux fichiers
 * livrés sans les écrire. À rejouer deux ou trois fois par an (`smallbodies:age` prévient).
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/sea-ice');
const OUT = join(ROOT, 'public/assets/sea-ice');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');
const headers = { 'User-Agent': 'small-body-catalogue/1.0' };

const STORE = 'https://noaadata.apps.nsidc.org/NOAA/G02135';
const PAGES = {
  source: {
    url: 'https://nsidc.org/data/g02135/versions/4',
    words: ['https://doi.org/10.7265/a98x-0f50'],
  },
  licence: {
    url: 'https://catalog.data.gov/dataset/sea-ice-index-version-4',
    words: ['https://www.usa.gov/government-works'],
  },
  threshold: {
    url: 'https://nsidc.org/learn/parts-cryosphere/sea-ice/science-sea-ice',
    words: [
      'typically ranging from 2 to 4 meters',
      'reflects between 50 and 70 percent of solar energy, compared to only 6 percent',
      'The Sea Ice Index products have a threshold of 15 percent',
    ],
  },
  poles: {
    url: 'https://www.climate.gov/news-features/understanding-climate/understanding-climate-antarctic-sea-ice-extent',
    words: [
      'The Arctic is an ocean basin largely surrounded by land',
      'The Antarctic is a continent surrounded by a vast ocean',
      'hitting both near-record highs and record lows',
    ],
  },
  level: {
    url: 'https://science.nasa.gov/earth/earth-observatory/sea-ice/',
    words: ['Melting sea ice won’t raise ocean levels'],
  },
};
const FIRST = 1979;
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');
/** La grille du NSIDC : stéréographique polaire, ellipsoïde de Hughes, 25 km vrais à 70° de latitude. */
const GRIDS = {
  north: { letter: 'N', width: 304, height: 448, x0: -3850, y0: 5850 },
  south: { letter: 'S', width: 316, height: 332, x0: -3950, y0: 4350 },
};
const CELL = 25;
/** Les mois où la glace bouge peu : la carte du mois et la moyenne de ses jours y disent la même chose. */
const STILL = { north: [2, 3, 9], south: [2] };
const AGREE = 0.35;
/** Largeur des images livrées, et hauteur d'un bloc relu d'un coup. */
const COLUMNS = 4096;
const ROWS = 256;

mkdirSync(CACHE, { recursive: true });
const stamp = join(CACHE, 'retrieved.txt');
async function cached(name, url, again = refresh) {
  const file = join(CACHE, name);
  if (again || !existsSync(file)) {
    for (let attempt = 1; ; attempt++)
      try {
        const answer = await fetch(url, {
          headers,
          signal: AbortSignal.timeout(60_000),
        });
        if (!answer.ok) throw new Error(`${url} : HTTP ${answer.status}`);
        writeFileSync(file, Buffer.from(await answer.arrayBuffer()));
        break;
      } catch (error) {
        if (attempt === 5) throw error;
      }
    writeFileSync(stamp, new Date().toISOString().slice(0, 10));
  }
  return readFileSync(file);
}

for (const [name, { url, words }] of Object.entries(PAGES)) {
  const text = (await cached(`${name}.html`, url))
    .toString('utf8')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&rsquo;|&#8217;/g, '’')
    .replace(/\s+/g, ' ');
  for (const word of words)
    if (!text.includes(word)) throw new Error(`${name} : « ${word} » absent`);
}

/** La surface vraie de chaque maille, en millions de km². */
function cellAreas({ width, height, x0, y0 }) {
  const [a, e, truth] = [6378.273, 0.081816153, (70 * Math.PI) / 180];
  const skew = (p) =>
    ((1 - e * Math.sin(p)) / (1 + e * Math.sin(p))) ** (e / 2);
  const t = (p) => Math.tan(Math.PI / 4 - p / 2) / skew(p);
  const m = (p) => Math.cos(p) / Math.sqrt(1 - (e * Math.sin(p)) ** 2);
  return Float64Array.from({ length: width * height }, (_, i) => {
    const rho = Math.hypot(
      x0 + CELL * ((i % width) + 0.5),
      y0 - CELL * (Math.floor(i / width) + 0.5)
    );
    const at = (rho * t(truth)) / (a * m(truth));
    let lat = Math.PI / 2 - 2 * Math.atan(at);
    for (let k = 0; k < 6; k++)
      lat = Math.PI / 2 - 2 * Math.atan(at * skew(lat));
    return (CELL / (rho / (a * m(lat)))) ** 2 / 1e6;
  });
}

/** La carte d'un mois : 1 la glace, 0 la mer, 2 la terre, 3 la côte. Les anciennes sont en couleurs, les récentes en nombres. */
async function readMap(file, { width, height }) {
  const { data, info } = await sharp(file)
    .raw()
    .toBuffer({ resolveWithObject: true });
  if (info.width !== width || info.height !== height)
    throw new Error(`${file} : pas la grille attendue`);
  const coloured = (await sharp(file).metadata()).channels === 3;
  const meaning = coloured
    ? { '9,60,112': 0, '255,255,255': 1, '119,119,119': 2, '0,0,0': 3 }
    : { 0: 0, 1: 1, 253: 3, 254: 2 };
  return Uint8Array.from({ length: width * height }, (_, i) => {
    const at = i * info.channels;
    const key = coloured
      ? `${data[at]},${data[at + 1]},${data[at + 2]}`
      : data[at];
    const value = meaning[key];
    if (value === undefined) throw new Error(`${file} : valeur ${key}`);
    return value;
  });
}

/** La glace gagne les mailles de terre qui la touchent, deux fois. */
function spill(map, { width, height }) {
  let now = map;
  for (let turn = 0; turn < 2; turn++) {
    const next = Uint8Array.from(now);
    for (let r = 1; r < height - 1; r++)
      for (let c = 1; c < width - 1; c++) {
        const i = r * width + c;
        if (now[i] < 2) continue;
        let [ice, sea] = [0, 0];
        for (const j of [-width - 1, -width, -width + 1, -1, 1].concat([
          width - 1,
          width,
          width + 1,
        ])) {
          if (now[i + j] === 1) ice++;
          if (now[i + j] === 0) sea++;
        }
        if (ice || sea) next[i] = ice >= sea ? 1 : 0;
      }
    now = next;
  }
  return now.map((value) => (value === 1 ? 1 : 0));
}

const poles = {};
const images = {};
let lastKey = 0;
const maps = {};
for (const [pole, grid] of Object.entries(GRIDS)) {
  const { letter, width, height } = grid;
  const areas = cellAreas(grid);
  const wanted = [];
  const published = new Map();
  for (const [i, name] of MONTHS.entries()) {
    const month = String(i + 1).padStart(2, '0');
    const csv = `${letter}_${month}_extent_v4.0.csv`;
    for (const line of (
      await cached(csv, `${STORE}/${pole}/monthly/data/${csv}`)
    )
      .toString('utf8')
      .split('\n')
      .slice(1)) {
      // La source, au milieu, contient parfois une virgule : l'étendue se compte depuis la fin.
      const cells = line.split(',').map((cell) => cell.trim());
      const [year, extent] = [cells[0], cells.at(-2)];
      if (year && Number(extent) > 0)
        published.set(`${year}${month}`, Number(extent));
    }
    const folder = `${STORE}/${pole}/monthly/geotiff/${month}_${name}/`;
    const list = (await cached(`${letter}_${month}.html`, folder)).toString(
      'utf8'
    );
    for (const [, file] of list.matchAll(
      /href="([NS]_\d{6}_extent_v4\.0\.tif)"/g
    ))
      if (Number(file.slice(2, 6)) >= FIRST) wanted.push([file, folder + file]);
  }
  const queue = [...wanted];
  await Promise.all(
    Array.from({ length: 6 }, async () => {
      for (let next; (next = queue.pop());) await cached(...next, false);
    })
  );
  const own = (maps[pole] = new Map());
  for (const [file] of wanted) {
    const key = file.slice(2, 8);
    const extent = published.get(key);
    if (!extent) throw new Error(`${pole} ${key} : carte sans étendue publiée`);
    const map = await readMap(join(CACHE, file), grid);
    const seen = map.reduce((sum, v, i) => (v === 1 ? sum + areas[i] : sum), 0);
    if (
      STILL[pole].includes(Number(key.slice(4))) &&
      Math.abs(seen - extent) > AGREE
    )
      throw new Error(`${pole} ${key} : ${seen} contre ${extent} publiés`);
    own.set(key, { extent, ice: spill(map, grid) });
    grid.land = map.map((value) => (value === 2 ? 1 : 0));
    lastKey = Math.max(lastKey, Number(key));
  }
  // La fenêtre où il y a eu de la glace, une fois au moins.
  let [left, top, right, bottom] = [width, height, 0, 0];
  for (const { ice } of own.values())
    ice.forEach((on, i) => {
      if (!on) return;
      const [c, r] = [i % width, Math.floor(i / width)];
      left = Math.min(left, c);
      right = Math.max(right, c);
      top = Math.min(top, r);
      bottom = Math.max(bottom, r);
    });
  // Une marge d'une maille vide : le lissage de l'écran s'y éteint.
  left = Math.max(0, left - 1);
  top = Math.max(0, top - 1);
  const columns = Math.ceil((Math.min(width, right + 2) - left) / 8) * 8;
  const rows = Math.min(height, bottom + 2) - top;
  poles[pole] = {
    columns,
    rows,
    x: grid.x0 + CELL * left,
    y: grid.y0 - CELL * top,
    left,
    top,
  };
}

const years = Math.floor(lastKey / 100) - FIRST + 1;
for (const [pole, own] of Object.entries(maps)) {
  const { width } = GRIDS[pole];
  const { columns, rows, left, top } = poles[pole];
  const size = (columns / 8) * rows;
  const bits = new Uint8Array((12 * years + 1) * size);
  const extent = [];
  for (let month = 0; month < 12; month++) {
    let before = null;
    extent.push([]);
    for (let y = 0; y < years; y++) {
      const known = own.get(
        `${FIRST + y}${String(month + 1).padStart(2, '0')}`
      );
      extent[month].push(known?.extent ?? null);
      if (!known) continue;
      const from = (month * years + y) * size;
      for (let r = 0; r < rows; r++)
        for (let c = 0; c < columns && left + c < width; c++) {
          const i = (top + r) * width + left + c;
          if (known.ice[i] !== (before?.[i] ?? 0))
            bits[from + r * (columns / 8) + (c >> 3)] |= 1 << (c & 7);
        }
      before = known.ice;
    }
  }
  // Au sud, une dernière carte : la terre du NSIDC, qui compte les grandes plateformes de glace.
  if (pole === 'south')
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < columns && left + c < width; c++)
        if (GRIDS.south.land[(top + r) * width + left + c])
          bits[12 * years * size + r * (columns / 8) + (c >> 3)] |=
            1 << (c & 7);
  const count = Math.ceil(bits.length / (COLUMNS * ROWS));
  const padded = Buffer.alloc(COLUMNS * ROWS * count);
  padded.set(bits);
  images[`${pole}.webp`] = await sharp(padded, {
    raw: { width: COLUMNS, height: ROWS * count, channels: 1 },
  })
    .webp({ lossless: true, effort: 6 })
    .toBuffer();
  delete poles[pole].left;
  delete poles[pole].top;
  Object.assign(poles[pole], {
    count,
    mean: Number(
      (padded.reduce((sum, byte) => sum + byte, 0) / padded.length).toFixed(3)
    ),
    extent,
  });
}

const index = {
  retrieved: readFileSync(stamp, 'utf8').trim(),
  source: PAGES.source.url,
  first: FIRST,
  years,
  image: { columns: COLUMNS, rows: ROWS },
  poles,
  pages: Object.fromEntries(
    ['threshold', 'poles', 'level'].map((name) => [name, PAGES[name].url])
  ),
};
images['index.json'] = Buffer.from(`${JSON.stringify(index)}\n`);

if (!check) mkdirSync(OUT, { recursive: true });
for (const [name, bytes] of Object.entries(images)) {
  const file = join(OUT, name);
  if (check) {
    if (!readFileSync(file).equals(bytes))
      throw new Error(`${name} : le fichier livré diffère`);
  } else writeFileSync(file, bytes);
}
const mean = (pole, month, from, to) =>
  poles[pole].extent[month - 1]
    .slice(from - FIRST, to - FIRST + 1)
    .reduce((sum, v) => sum + v, 0) /
  (to - from + 1);
console.log(
  `jusqu'à ${lastKey} ; ${Object.entries(images)
    .map(([name, { length }]) => `${name} ${length} o`)
    .join(
      ', '
    )} ; septembre au nord : ${mean('north', 9, 1979, 1988).toFixed(2)} puis ${mean('north', 9, 2017, 2026).toFixed(2)}`
);
