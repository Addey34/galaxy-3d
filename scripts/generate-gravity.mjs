/* global AbortSignal, Buffer, console, fetch, process, setTimeout */
/**
 * PLUS LOURD ICI, PLUS LÉGER LÀ (lot 78) : `pnpm gravity:generate` → `public/assets/gravity/`.
 *
 * La pesanteur de la Lune (GRAIL, modèle GRGM660PRIM de la NASA, Lemoine et al. 2013) et de Mars (GMM-3, Genova et al. 2016), cartes du PDS,
 * domaine public : de combien l'attraction de chaque endroit s'écarte de celle du monde entier, en milligals, ramenée à une même altitude.
 * Livré : une carte d'un demi-degré par monde, un octet par maille (une racine, pour garder les petits écarts).
 *
 * Témoins : les cinq grandes masses de la face visible, dans des mers rondes, ressortent à leur place et pas à leur place en miroir ; Olympus
 * Mons est le plus fort de Mars ; les phrases racontées cherchées dans leur page.
 *
 * Cache : `.cache/moon-gravity/` (153 Mo). `--refresh` relit tout, `--check` compare sans écrire.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/moon-gravity');
const OUT = join(ROOT, 'public/assets/gravity');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');
const headers = { 'User-Agent': 'small-body-catalogue/1.0' };

const PAGES = {
  orbit: {
    url: 'https://webarchive.library.unt.edu/eot2008/20090514225409mp_/http://science.nasa.gov/headlines/y2006/06nov_loworbit.htm',
    words: [
      'only 35 days and 425 orbits after its release',
      'there are five big ones on the front side of the Moon facing Earth, all in lunar maria',
    ],
  },
  rings: {
    url: 'https://news.mit.edu/2013/an-answer-to-why-lunar-gravity-is-so-uneven-0530',
    words: [
      'a center of strong, or positive, gravity surrounded by alternating rings of negative and positive gravity',
      'draws more dense material to the surface, creating a mascon',
    ],
  },
  mars: {
    url: 'https://www.purdue.edu/newsroom/releases/2013/Q2/purdue-led-team-solves-one-of-the-moons-mysteries.html',
    words: ['they have also been observed on Mars and Mercury'],
  },
  tharsis: {
    url: 'https://svs.gsfc.nasa.gov/12181/',
    words: [
      'higher-gravity regions produced by Mars',
      'low-gravity regions produced by Valles Marineris',
    ],
  },
};
const PDS = 'https://pds-geosciences.wustl.edu';
const WORLDS = {
  moon: {
    source: 'https://pds-geosciences.wustl.edu/missions/grail/',
    file: `${PDS}/grail/grail-l-lgrs-5-rdr-v1/grail_1001/rsdmap/gggrx_0660pm_anom_l320`,
    rows: 721,
    columns: 1440,
    bits: 32,
    west: -180,
    // Les valeurs sont aux nœuds de la grille, d'un pôle à l'autre.
    nodes: true,
    radiusKm: 1738,
    first: 2012,
    last: 2012,
    reach: 1100,
    places: [
      { id: 'serenity', lat: 27.3, lon: 18.4, page: 'orbit' },
      { id: 'crises', lat: 16.2, lon: 59.1, page: 'orbit' },
      { id: 'orientale', lat: -19.9, lon: -94.7, page: 'rings' },
    ],
  },
  mars: {
    source: 'https://pgda.gsfc.nasa.gov/products/57',
    file: `${PDS}/mro/mro-m-rss-5-sdp-v1/mrors_1xxx/data/rsdmap/ggmro_120_anom_100`,
    rows: 2880,
    columns: 5760,
    bits: 64,
    west: 0,
    nodes: false,
    radiusKm: 3396,
    first: 1998,
    last: 2015,
    reach: 3200,
    places: [
      { id: 'olympus', lat: 18.65, lon: -133.8, page: 'tharsis' },
      { id: 'valles', lat: -11.5, lon: -69.5, page: 'tharsis' },
      { id: 'isidis', lat: 12.9, lon: 87, page: 'mars' },
    ],
  },
};
const ROWS = 360;
const COLUMNS = 720;

mkdirSync(CACHE, { recursive: true });
const stamp = join(CACHE, 'retrieved.txt');
async function cached(name, url) {
  const file = join(CACHE, name);
  if (refresh || !existsSync(file)) {
    for (let attempt = 1; ; attempt++)
      try {
        const answer = await fetch(url, {
          headers,
          signal: AbortSignal.timeout(300_000),
        });
        if (!answer.ok) throw new Error(`${url} : HTTP ${answer.status}`);
        writeFileSync(file, Buffer.from(await answer.arrayBuffer()));
        break;
      } catch (error) {
        if (attempt === 4) throw error;
        await new Promise((done) => setTimeout(done, 10_000));
      }
    writeFileSync(stamp, new Date().toISOString().slice(0, 10));
  }
  return readFileSync(file);
}

for (const [name, { url, words }] of Object.entries(PAGES)) {
  const text = (await cached(`${name}.html`, url))
    .toString('utf8')
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/\s+/g, ' ');
  for (const word of words)
    if (!text.includes(word)) throw new Error(`${name} : « ${word} » absent`);
}

const files = {};
const index = { worlds: {} };
for (const [world, plan] of Object.entries(WORLDS)) {
  const name = plan.file.split('/').at(-1);
  const label = (await cached(`${name}.lbl`, `${plan.file}.lbl`)).toString();
  const raw = await cached(`${name}.img`, `${plan.file}.img`);
  const { rows, columns, bits, west, nodes } = plan;
  for (const [key, value] of [
    ['LINES', rows],
    ['LINE_SAMPLES', columns],
    ['SAMPLE_BITS', bits],
  ])
    if (!new RegExp(`\\b${key}\\s*=\\s*${value}\\b`).test(label))
      throw new Error(`${world} : ${key} n'est plus ${value}`);
  if (raw.length !== (rows * columns * bits) / 8)
    throw new Error(`${world} : ${raw.length} octets`);
  // Espaces des milliers, notation E : la constante de gravitation, lue dans l'étiquette.
  const gm = Number(/GM = ([\d.]+(?:E[+-]\d+)?)/.exec(label)[1]);
  const at = (row, column) =>
    bits === 32
      ? raw.readFloatLE((row * columns + column) * 4)
      : raw.readDoubleLE((row * columns + column) * 8);

  // Chaque maille livrée : la moyenne des valeurs de la carte qui tombent dedans. Du sud au nord, de 180° ouest à 180° est.
  const sum = new Float64Array(ROWS * COLUMNS);
  const count = new Float64Array(ROWS * COLUMNS);
  for (let r = 0; r < rows; r++) {
    const lat = nodes
      ? 90 - (r * 180) / (rows - 1)
      : 90 - ((r + 0.5) * 180) / rows;
    for (let c = 0; c < columns; c++) {
      const value = at(r, c);
      if (!Number.isFinite(value) || Math.abs(value) > 5000)
        throw new Error(`${world} : ${value} en ${r}, ${c}`);
      const lon =
        ((west + ((c + (nodes ? 0 : 0.5)) * 360) / columns + 180 + 720) % 360) -
        180;
      // Une valeur posée sur un bord compte pour moitié de chaque côté.
      for (const dy of [-1e-6, 1e-6])
        for (const dx of [-1e-6, 1e-6]) {
          const row = Math.floor(((lat + dy + 90) * ROWS) / 180);
          const column =
            (Math.floor(((lon + dx + 180) * COLUMNS) / 360) + COLUMNS) %
            COLUMNS;
          if (row < 0 || row >= ROWS) continue;
          sum[row * COLUMNS + column] += value;
          count[row * COLUMNS + column]++;
        }
    }
  }
  const bytes = Uint8Array.from(sum, (total, i) => {
    const value = total / count[i];
    const part = Math.sqrt(Math.abs(value) / plan.reach);
    if (!(part <= 1)) throw new Error(`${world} : ${value} déborde`);
    return 128 + Math.round(Math.sign(value) * part * 127);
  });
  const read = (lat, lon) => {
    const byte =
      bytes[
        Math.floor(((lat + 90) * ROWS) / 180) * COLUMNS +
          (Math.floor(((lon + 180) * COLUMNS) / 360) % COLUMNS)
      ] - 128;
    return Math.sign(byte) * (byte / 127) ** 2 * plan.reach;
  };
  if (world === 'moon')
    for (const [name_, lat, lon] of [
      ['Imbrium', 34.7, -14.9],
      ['Serenitatis', 27.3, 18.4],
      ['Crisium', 16.2, 59.1],
      ['Nectaris', -15.2, 34.6],
      ['Humorum', -24.5, -38.6],
    ]) {
      if (!(read(lat, lon) > 180)) throw new Error(`${name_} ne ressort pas`);
      for (const [y, x] of [
        [-lat, lon],
        [lat, -lon],
      ])
        if (read(y, x) > 180)
          throw new Error(`${name_} ressort aussi en miroir`);
    }
  else {
    const top = bytes.reduce((a, b) => Math.max(a, b), 0);
    const where = bytes.indexOf(top);
    const lat = (Math.floor(where / COLUMNS) + 0.5) / 2 - 90;
    const lon = ((where % COLUMNS) + 0.5) / 2 - 180;
    if (Math.hypot(lat - 18.65, lon + 133.8) > 2)
      throw new Error(`le plus fort de Mars est en ${lat}, ${lon}`);
  }
  files[`${world}.webp`] = await sharp(Buffer.from(bytes), {
    raw: { width: COLUMNS, height: ROWS, channels: 1 },
  })
    .webp({ lossless: true, effort: 6 })
    .toBuffer();
  index.worlds[world] = {
    source: plan.source,
    first: plan.first,
    last: plan.last,
    columns: COLUMNS,
    rows: ROWS,
    count: 1,
    mean: Number((bytes.reduce((a, b) => a + b, 0) / bytes.length).toFixed(3)),
    reach: plan.reach,
    // L'attraction moyenne au rayon de la carte, en milligals : 1 km³/s² / km² = 10⁸ mGal.
    averageMgal: Math.round((gm / plan.radiusKm ** 2) * 1e8),
    places: plan.places.map((place) => ({
      ...place,
      page: PAGES[place.page].url,
    })),
  };
  console.log(
    world,
    plan.places
      .map(({ id, lat, lon }) => `${id} ${Math.round(read(lat, lon))}`)
      .join(', ')
  );
}
index.retrieved = readFileSync(stamp, 'utf8');
files['index.json'] = Buffer.from(`${JSON.stringify(index)}\n`);
mkdirSync(OUT, { recursive: true });
for (const [name, content] of Object.entries(files)) {
  const file = join(OUT, name);
  if (check) {
    if (!existsSync(file) || !readFileSync(file).equals(content))
      throw new Error(`${name} a changé : relancer gravity:generate`);
  } else writeFileSync(file, content);
  console.log(`${name} : ${content.length} o`);
}
