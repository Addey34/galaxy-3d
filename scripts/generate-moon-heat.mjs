/* global AbortSignal, console, fetch, process */
/**
 * LE CHAUD ET LE FROID DE LA LUNE (lot 73) : `pnpm moonheat:generate` → `public/assets/moon-heat/`.
 *
 * L'instrument Diviner de la sonde LRO (NASA) mesure la chaleur du sol depuis 2009. Ses tables moyennes (PDS, produit GCP, domaine public)
 * donnent la température de chaque demi-degré à chaque quart d'heure de la journée lunaire : 18 tables de texte, 2,8 Go lus au vol, dont on ne
 * garde que la dernière colonne (50 Mo en cache). Livré : la journée moyenne de chaque latitude (`hours.bin`) et l'écart de chaque lieu à cette
 * moyenne, toutes les deux heures (`ground.webp`, un octet par case, sans perte).
 *
 * Témoins : les températures de l'équateur publiées par l'équipe, la nuit tiède de Tycho (et pas de son image dans un miroir), le froid de
 * Haworth en plein jour.
 *
 * Cache : `.cache/moon-heat/`. `--refresh` relit tout, `--check` compare aux fichiers livrés sans les écrire.
 */
import { Buffer } from 'node:buffer';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/moon-heat');
const OUT = join(ROOT, 'public/assets/moon-heat');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');
const headers = { 'user-agent': 'small-body-catalogue/1.0' };
const TABLES =
  'https://pds-geosciences.wustl.edu/lro/urn-nasa-pds-lro_diviner_derived1/data_derived_gcp/';
const SOURCE = 'https://pds-geosciences.wustl.edu/missions/lro/diviner.htm';
const PAGES = {
  team: {
    url: 'https://www.diviner.ucla.edu/single-post/2018/04/20/new-diviner-level-4-data-products',
    words: [
      '387–397 K',
      '95 K',
      'such as large rocks, remain warmer during the long lunar night',
    ],
  },
  hermite: {
    url: 'https://science.nasa.gov/image-detail/hermite/',
    words: [
      'the coldest place ever measured in the Solar System, with a temperature of -249 degrees Celsius',
    ],
  },
  pit: {
    url: 'https://www.nasa.gov/missions/lro/nasas-lro-finds-lunar-pits-harbor-comfortable-temperatures/',
    words: ['remaining at around 63 F or 17 C'],
  },
  haworth: {
    url: 'https://www.colorado.edu/today/2026/04/07/water-moon-new-study-narrows-down-most-likely-locations',
    words: [
      'has likely been in shadow for more than 3 billion years',
      'a top candidate for storing a lot of ice',
    ],
  },
  pits: {
    url: 'https://lroc.im-ldi.com/atlases/pits/list',
    words: ['Mare Tranquillitatis Pit 8.3355 33.222'],
  },
};
const ROWS = 360;
const COLUMNS = 720;
const QUARTERS = 96;
/** Une image de l'écart toutes les deux heures. */
const STEPS = 12;
const PER_STEP = QUARTERS / STEPS;
const LINE = 113;
const ZERO = 128;

mkdirSync(CACHE, { recursive: true });
const today = new Date().toISOString().slice(0, 10);

const bandName = (south) => {
  const two = (value) => String(Math.abs(value)).padStart(2, '0');
  const way = south >= 0 ? 'n' : 's';
  return `${two(south)}${way}${two(south + 10)}${way}`;
};

/** Une table de dix degrés de latitude, réduite à la température (dixièmes de kelvin, -1 sans mesure). */
async function band(south) {
  const name = bandName(south);
  const file = join(CACHE, `${name}.i16`);
  if (refresh || !existsSync(file)) {
    const answer = await fetch(
      `${TABLES}global_cumul_avg_cyl_${name}_002.tab`,
      {
        headers,
        signal: AbortSignal.timeout(900_000),
      }
    );
    if (!answer.ok) throw new Error(`table ${name} : HTTP ${answer.status}`);
    const cells = new Int16Array(20 * COLUMNS * QUARTERS).fill(-1);
    let rest = Buffer.alloc(0);
    let lines = -1;
    for await (const part of answer.body) {
      const bytes = Buffer.concat([rest, part]);
      let at = 0;
      for (; at + LINE <= bytes.length; at += LINE) {
        // La première ligne nomme les colonnes.
        if (++lines === 0) {
          const head = bytes.toString('latin1', at, at + LINE);
          if (!/^\s*clon,\s*clat,\s*ltim,.*tbol\s*$/.test(head))
            throw new Error(`table ${name} : colonnes inattendues ${head}`);
          continue;
        }
        const row = bytes.toString('latin1', at, at + LINE - 2).split(',');
        const kelvin = Number(row[10]);
        if (kelvin <= 0) continue;
        const r = Math.floor((Number(row[1]) - south) * 2);
        const c = Math.floor((Number(row[0]) + 180) * 2);
        cells[(r * COLUMNS + c) * QUARTERS + Math.floor(Number(row[2]) * 4)] =
          Math.round(kelvin * 10);
      }
      rest = Buffer.from(bytes.subarray(at));
    }
    if (lines !== 20 * COLUMNS * QUARTERS)
      throw new Error(`table ${name} : ${lines} lignes`);
    writeFileSync(file, Buffer.from(cells.buffer));
  }
  const bytes = readFileSync(file);
  return new Int16Array(bytes.buffer, bytes.byteOffset, bytes.length / 2);
}

async function page({ url, words }, name) {
  const file = join(CACHE, `${name}.html`);
  if (refresh || !existsSync(file)) {
    const answer = await fetch(url, {
      headers,
      signal: AbortSignal.timeout(60_000),
    });
    if (!answer.ok) throw new Error(`${url} : HTTP ${answer.status}`);
    writeFileSync(file, await answer.text());
  }
  const text = readFileSync(file, 'utf8')
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|\s+/g, ' ')
    .replace(/∼/g, '');
  for (const word of words)
    if (!text.includes(word)) throw new Error(`${url} : « ${word} » absent`);
}

const stamp = join(CACHE, 'retrieved.txt');
if (refresh || !existsSync(stamp)) writeFileSync(stamp, today);
const retrieved = readFileSync(stamp, 'utf8');

const souths = Array.from({ length: 18 }, (_, i) => i * 10 - 90);
const measured = new Int16Array(ROWS * COLUMNS * QUARTERS);
for (let i = 0; i < souths.length; i += 3)
  for (const [south, cells] of await Promise.all(
    souths.slice(i, i + 3).map(async (s) => [s, await band(s)])
  ))
    measured.set(cells, (south + 90) * 2 * COLUMNS * QUARTERS);
for (const [name, target] of Object.entries(PAGES)) await page(target, name);

/** La journée moyenne de chaque latitude, en kelvins. */
const hours = new Float32Array(ROWS * QUARTERS);
for (let r = 0; r < ROWS; r++)
  for (let h = 0; h < QUARTERS; h++) {
    let sum = 0;
    let n = 0;
    for (let c = 0; c < COLUMNS; c++) {
      const value = measured[(r * COLUMNS + c) * QUARTERS + h];
      if (value < 0) continue;
      sum += value;
      n++;
    }
    if (n < 40)
      throw new Error(`latitude ${r / 2 - 90}, ${h / 4} h : ${n} mesures`);
    hours[r * QUARTERS + h] = Math.round(sum / n) / 10;
  }

/** L'écart de chaque lieu, toutes les deux heures ; une heure sans mesure prend ses voisines. */
const wrap = (i, n) => ((i % n) + n) % n;
const cells = ROWS * COLUMNS;
const image = new Uint8Array(cells * STEPS);
let filled = 0;
let cut = 0;
for (let i = 0; i < cells; i++) {
  const sum = new Float64Array(STEPS);
  const weight = new Float64Array(STEPS);
  const row = Math.floor(i / COLUMNS) * QUARTERS;
  for (let h = 0; h < QUARTERS; h++) {
    const value = measured[i * QUARTERS + h];
    if (value < 0) continue;
    const x = (h + 0.5) / PER_STEP - 0.5;
    const k = Math.floor(x);
    for (const [step, share] of [
      [k, 1 - (x - k)],
      [k + 1, x - k],
    ]) {
      sum[wrap(step, STEPS)] += (value / 10 - hours[row + h]) * share;
      weight[wrap(step, STEPS)] += share;
    }
  }
  const known = (step) => weight[wrap(step, STEPS)] > 0.3;
  const mean = (step) => sum[wrap(step, STEPS)] / weight[wrap(step, STEPS)];
  for (let step = 0; step < STEPS; step++) {
    let gap;
    if (known(step)) gap = mean(step);
    else {
      filled++;
      let [a, b] = [1, 1];
      while (a < STEPS && !known(step - a)) a++;
      while (b < STEPS && !known(step + b)) b++;
      gap =
        a === STEPS ? 0 : (mean(step - a) * b + mean(step + b) * a) / (a + b);
    }
    const byte = Math.round(gap) + ZERO;
    if (byte < 0 || byte > 255) cut++;
    image[step * cells + i] = Math.max(0, Math.min(255, byte));
  }
}
if (filled + cut > image.length / 1000)
  throw new Error(`${filled} cases sans mesure, ${cut} hors d'échelle`);

/** Ce que l'application recompose, en kelvins. */
const heatAt = (lat, lon, hour) => {
  const r = Math.min(ROWS - 1, Math.floor((lat + 90) * 2));
  const i = r * COLUMNS + wrap(Math.floor((lon + 180) * 2), COLUMNS);
  const between = (x, n, read) => {
    const k = Math.floor(x);
    return read(wrap(k, n)) * (1 - (x - k)) + read(wrap(k + 1, n)) * (x - k);
  };
  return (
    between(hour * 4 - 0.5, QUARTERS, (h) => hours[r * QUARTERS + h]) +
    between(hour / 2 - 0.5, STEPS, (s) => image[s * cells + i] - ZERO)
  );
};

// Témoins.
const equator = (hour) => (heatRow(179, hour) + heatRow(180, hour)) / 2;
const heatRow = (r, hour) => hours[r * QUARTERS + Math.floor(hour * 4)];
if (equator(12) < 387 || equator(12) > 397 || Math.abs(equator(5) - 95) > 2)
  throw new Error(
    `équateur : ${equator(12)} K à midi, ${equator(5)} K la nuit`
  );
const gazetteer = JSON.parse(
  readFileSync(join(ROOT, 'public/assets/gazetteer/moon.json'), 'utf8')
);
const east = (lon) => (lon > 180 ? lon - 360 : lon);
const crater = (name) => {
  const { lat, lon, diameterKm } = gazetteer.find(
    (place) => place.name === name
  );
  return { lat, lon: east(lon), diameterKm };
};
const sites = JSON.parse(
  readFileSync(join(ROOT, 'src/config/landingSites.json'), 'utf8')
).bodies.moon;
const site = (name) => {
  const { lat, lon } = sites.find((place) => place.name === name);
  return { lat, lon: east(lon) };
};
const tycho = crater('Tycho');
const night = (lon) => heatAt(tycho.lat, lon, 4) - heatRow(93, 4);
if (night(tycho.lon) < 25 || Math.abs(night(-tycho.lon)) > 8)
  throw new Error(
    `Tycho : ${night(tycho.lon)} K de plus, ${night(-tycho.lon)}`
  );

/** L'endroit le plus froid, au plus chaud de sa journée, dans ce cratère. */
const coldest = ({ lat, lon, diameterKm }) => {
  const reach = diameterKm / 2 / 30.3;
  let best = null;
  for (let la = Math.floor(lat - reach) + 0.25; la < lat + reach; la += 0.5)
    for (let lo = -179.75; lo < 180; lo += 0.5) {
      const [a, b] = [la, lat].map((v) => (v * Math.PI) / 180);
      const far =
        (Math.acos(
          Math.sin(a) * Math.sin(b) +
            Math.cos(a) * Math.cos(b) * Math.cos(((lo - lon) * Math.PI) / 180)
        ) *
          180) /
        Math.PI;
      if (!(far < reach)) continue;
      const top = Math.max(
        ...Array.from({ length: 24 }, (_, h) => heatAt(la, lo, h + 0.5))
      );
      if (!best || top < best.top) best = { lat: la, lon: lo, top };
    }
  return best;
};
const places = [
  ['apollo-11', site('Apollo 11'), 300],
  ['pit', { lat: 8.3355, lon: 33.222 }, 300],
  ['tycho', tycho, 300],
  ['chang-e-4', site("Chang'e 4"), 300],
  ['hermite', coldest(crater('Hermite')), 350],
  ['haworth', coldest(crater('Haworth')), 350],
].map(([id, { lat, lon }, frameKm]) => ({
  id,
  lat: Number(lat.toFixed(4)),
  lon: Number(lon.toFixed(4)),
  frameKm,
}));
for (const { id, lat, lon } of places) {
  const day = Array.from({ length: 96 }, (_, h) => heatAt(lat, lon, h / 4));
  console.log(
    id,
    lat,
    lon,
    `${Math.min(...day).toFixed(0)} à ${Math.max(...day).toFixed(0)} K, midi ${heatAt(lat, lon, 12).toFixed(0)}, 4 h ${heatAt(lat, lon, 4).toFixed(0)}`
  );
}
if (places.at(-1).lat > -86 || coldest(crater('Haworth')).top > 75)
  throw new Error('Haworth : il y ferait chaud');

const index = {
  retrieved,
  source: SOURCE,
  team: PAGES.team.url,
  from: 2009,
  to: 2015,
  rows: ROWS,
  columns: COLUMNS,
  steps: STEPS,
  quarters: QUARTERS,
  zero: ZERO,
  mean: Number(
    (image.reduce((sum, byte) => sum + byte, 0) / image.length).toFixed(3)
  ),
  pitC: 17,
  recordC: -249,
  places: places.map((place) => ({
    ...place,
    ...(PAGES[place.id] ? { page: PAGES[place.id].url } : {}),
  })),
};
const outputs = {
  'index.json': Buffer.from(`${JSON.stringify(index)}\n`),
  'hours.bin': Buffer.from(
    Uint16Array.from(hours, (kelvin) => Math.round(kelvin * 10)).buffer
  ),
  'ground.webp': await sharp(image, {
    raw: { width: COLUMNS, height: ROWS * STEPS, channels: 1 },
  })
    .webp({ lossless: true, effort: 6 })
    .toBuffer(),
};
const pixels = async (bytes) =>
  (await sharp(bytes).extractChannel(0).raw().toBuffer()).equals(
    Buffer.from(image)
  );
if (!(await pixels(outputs['ground.webp'])))
  throw new Error('ground.webp ne rend pas ses octets');
mkdirSync(OUT, { recursive: true });
for (const [name, bytes] of Object.entries(outputs)) {
  const file = join(OUT, name);
  if (!check) writeFileSync(file, bytes);
  else if (
    !existsSync(file) ||
    !(name.endsWith('.webp')
      ? await pixels(readFileSync(file))
      : readFileSync(file).equals(bytes))
  ) {
    console.error(`${name} n'est plus à jour : pnpm moonheat:generate`);
    process.exit(1);
  }
  console.log(`${name} : ${bytes.length} o`);
}
console.log(
  `${filled} heures sans mesure comblées, ${cut} écarts hors d'échelle, sur ${image.length}`
);
