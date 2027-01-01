#!/usr/bin/env node
/* global AbortSignal, Buffer, console, fetch, process */
/**
 * OÙ TOMBE LA FOUDRE (lot 68) → `public/assets/lightning/`. `pnpm lightning:generate`, `--check`, `--refresh`.
 *
 * LA TERRE. FLASHMAP (Qu et al. 2026, CC BY 4.0) : chaque éclair entendu par des antennes radio au sol, mois par mois, par case d'un demi-degré.
 * Les comptes des satellites de la NASA (LIS et OTD) demandent un compte pour être téléchargés. Un autre relevé ouvert, WGLC, a été écarté : il
 * n'entend presque rien en Afrique, où les satellites voient le deuxième endroit le plus foudroyé du monde.
 * Écrit `earth.json` (lieux, saisons, comptes) et treize cartes `earth-NN.bin` (00 : l'année ; 01 à 12 : les mois), un octet par case, du sud au
 * nord, échelle logarithmique (`core/lightning`).
 *
 * TÉMOINS. L'endroit le plus foudroyé doit être le lac de Maracaibo, et le suivant, loin de l'Amérique, l'est du Congo : c'est ce que disent
 * les satellites.
 *
 * JUPITER. Les listes des éclairs entendus par Juno ne sont pas publiées ; leur CARTE l'est (Imai et al. 2019, figure 3, CC BY 4.0). Ce script y
 * retrouve chaque étoile et chaque croix. Là où elles se recouvrent, une seule marque en vaut plusieurs : le fichier donne des endroits, jamais un
 * compte d'éclairs.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/lightning');
const OUT = join(ROOT, 'public/assets/lightning');
const PYTHON = join(ROOT, '.cache/tide/venv/Scripts/python.exe');
const check = process.argv.includes('--check');
const refresh = process.argv.includes('--refresh');

const RECORD = 'https://zenodo.org/records/18925362';
const DATA =
  'https://zenodo.org/api/records/18925362/files/FLASHMAP_Monthly_Flashes_2019_2025.nc/content';
const FIGURE =
  'https://media.springernature.com/full/springer-static/image/art%3A10.1038%2Fs41467-019-10708-w/MediaObjects/41467_2019_10708_Fig3_HTML.png';
/** Les pages citées, et les mots qui doivent s'y trouver. */
const PAGES = {
  satellites: {
    url: 'https://www.uah.edu/news/research/earth-system-science-centers-lightning-research-is-vital',
    words: ['closer to 46 flashes per second', '297 days (or mostly nights)'],
  },
  maracaibo: {
    url: 'https://www.nasa.gov/centers-and-facilities/marshall/earths-new-lightning-capital-revealed/',
    words: ['about 233 flashes per square kilometer per year'],
  },
  land: {
    url: 'https://science.nasa.gov/earth/earth-observatory/patterns-of-lightning-activity-6679/',
    words: ['daily sunshine heats up the land surface faster than the ocean'],
  },
  storm: {
    url: 'https://www.nssl.noaa.gov/education/svrwx101/lightning/',
    words: ['small hail particles called graupel'],
  },
  safety: {
    url: 'https://www.weather.gov/safety/lightning-safety',
    words: [
      'There is no safe place outside when thunderstorms are in the area',
    ],
  },
  jupiter: {
    url: 'https://science.nasa.gov/photojournal/nasas-juno-mission-captures-lightning-on-jupiter/',
    words: ['can be seen most often near the poles'],
  },
  juno: {
    url: 'https://www.ebi.ac.uk/europepmc/webservices/rest/PMC6588597/fullTextXML',
    words: ['1627 whistlers', '383 detections', '27 August 2016'],
  },
};
const SATELLITE_RATE = 46;

/** Les endroits à choisir. Un lieu est la case la plus foudroyée de sa région ; une ville, la sienne. Noms : en, fr, es, pt-BR. */
const PLACES = [
  [
    'maracaibo',
    [8, 11, -74, -70.5],
    'Lake Maracaibo, Venezuela',
    'Lac de Maracaibo, Venezuela',
    'Lago de Maracaibo, Venezuela',
    'Lago de Maracaibo, Venezuela',
  ],
  [
    'congo',
    [-5, 2, 25, 30],
    'East of the Congo',
    'Est du Congo',
    'Este del Congo',
    'Leste do Congo',
  ],
  [
    'colombia',
    [6, 9, -77, -73.5],
    'North of Colombia',
    'Nord de la Colombie',
    'Norte de Colombia',
    'Norte da Colômbia',
  ],
  [
    'java',
    [-8, -6, 105, 110],
    'Java, Indonesia',
    'Java, Indonésie',
    'Java, Indonesia',
    'Java, Indonésia',
  ],
  [
    'guatemala',
    [13.5, 15, -93, -90],
    'South of Guatemala',
    'Sud du Guatemala',
    'Sur de Guatemala',
    'Sul da Guatemala',
  ],
  [
    'malaysia',
    [1.5, 5, 100, 104],
    'Malaysia',
    'Malaisie',
    'Malasia',
    'Malásia',
  ],
  [
    'kimberley',
    [-18, -13, 122, 130],
    'North-west Australia',
    'Nord-ouest de l’Australie',
    'Noroeste de Australia',
    'Noroeste da Austrália',
  ],
  ['florida', [26, 30, -83, -80], 'Florida', 'Floride', 'Florida', 'Flórida'],
  [
    'bangladesh',
    [23, 26, 89, 93],
    'Bangladesh',
    'Bangladesh',
    'Bangladés',
    'Bangladesh',
  ],
  [
    'alps',
    [44.5, 47, 7, 12],
    'South of the Alps, Italy',
    'Sud des Alpes, Italie',
    'Sur de los Alpes, Italia',
    'Sul dos Alpes, Itália',
  ],
  [
    'singapore',
    [1.35, 103.82],
    'Singapore',
    'Singapour',
    'Singapur',
    'Singapura',
  ],
  ['kinshasa', [-4.32, 15.31], 'Kinshasa', 'Kinshasa', 'Kinsasa', 'Kinshasa'],
  [
    'mexico-city',
    [19.43, -99.13],
    'Mexico City',
    'Mexico',
    'Ciudad de México',
    'Cidade do México',
  ],
  [
    'sao-paulo',
    [-23.55, -46.63],
    'São Paulo',
    'São Paulo',
    'São Paulo',
    'São Paulo',
  ],
  ['lagos', [6.45, 3.4], 'Lagos', 'Lagos', 'Lagos', 'Lagos'],
  [
    'new-york',
    [40.71, -74.01],
    'New York',
    'New York',
    'Nueva York',
    'Nova York',
  ],
  ['delhi', [28.61, 77.21], 'Delhi', 'Delhi', 'Delhi', 'Délhi'],
  ['tokyo', [35.68, 139.69], 'Tokyo', 'Tokyo', 'Tokio', 'Tóquio'],
  ['sydney', [-33.87, 151.21], 'Sydney', 'Sydney', 'Sídney', 'Sydney'],
  ['paris', [48.86, 2.35], 'Paris', 'Paris', 'París', 'Paris'],
  ['madrid', [40.42, -3.7], 'Madrid', 'Madrid', 'Madrid', 'Madri'],
  ['lisbon', [38.72, -9.14], 'Lisbon', 'Lisbonne', 'Lisboa', 'Lisboa'],
  ['london', [51.51, -0.13], 'London', 'Londres', 'Londres', 'Londres'],
  ['cairo', [30.04, 31.24], 'Cairo', 'Le Caire', 'El Cairo', 'Cairo'],
];

const fail = (message) => {
  console.error(`REFUSÉ : ${message}`);
  process.exit(1);
};
async function cached(name, url) {
  const file = join(CACHE, name);
  if (refresh || !existsSync(file)) {
    const answer = await fetch(url, {
      headers: { 'user-agent': 'small-body-catalogue/1.0' },
      signal: AbortSignal.timeout(570_000),
    });
    if (!answer.ok) fail(`${url} : ${answer.status}`);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, Buffer.from(await answer.arrayBuffer()));
    if (name === 'flashmap.nc')
      writeFileSync(
        join(CACHE, 'read.json'),
        JSON.stringify({ retrieved: new Date().toISOString().slice(0, 10) })
      );
  }
  return readFileSync(file);
}
const plain = (bytes) =>
  bytes
    .toString('utf8')
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#160;|&nbsp;/g, ' ')
    .replace(/\s+/g, ' ');
const round = (x, digits) => Number(x.toFixed(digits));
const sum = (list) => list.reduce((a, b) => a + b, 0);

for (const [name, { url, words }] of Object.entries(PAGES)) {
  const text = plain(await cached(`${name}.html`, url));
  for (const word of words)
    if (!text.includes(word)) fail(`« ${word} » n'est plus dans ${url}`);
}

// --- la Terre
await cached('flashmap.nc', DATA);
const { retrieved } = JSON.parse(
  readFileSync(join(CACHE, 'read.json'), 'utf8')
);
const GRID = join(CACHE, 'months.f32');
const { first, years, inCloud } = JSON.parse(
  execFileSync(
    PYTHON,
    [
      '-I',
      join(ROOT, 'scripts/lightning-grid.py'),
      join(CACHE, 'flashmap.nc'),
      GRID,
    ],
    { encoding: 'utf8' }
  )
);
const [ROWS, COLS] = [360, 720];
const SIZE = ROWS * COLS;
const raw = readFileSync(GRID);
const all = new Float32Array(raw.buffer, raw.byteOffset, raw.length / 4);
const months = Array.from({ length: 12 }, (_, m) =>
  all.subarray(m * SIZE, (m + 1) * SIZE)
);
const year = Float32Array.from({ length: SIZE }, (_, i) =>
  sum(months.map((map) => map[i]))
);
const latOf = (i) => Math.floor(i / COLS) / 2 - 89.75;
const lonOf = (i) => (i % COLS) / 2 - 179.75;
const weight = (i) => Math.cos((latOf(i) * Math.PI) / 180);
const highest = ([south, north, west, east]) => {
  let best = -1;
  for (let i = 0; i < SIZE; i++)
    if (
      latOf(i) > south &&
      latOf(i) < north &&
      lonOf(i) > west &&
      lonOf(i) < east &&
      (best < 0 || year[i] > year[best])
    )
      best = i;
  return best;
};
const cellOf = ([lat, lon]) =>
  Math.floor((lat + 90) * 2) * COLS + Math.floor((lon + 180) * 2);
const places = PLACES.map(([id, where, ...names]) => {
  const spot = where.length === 4;
  const i = spot ? highest(where) : cellOf(where);
  return {
    id,
    names,
    city: !spot,
    lat: spot ? latOf(i) : where[0],
    lon: spot ? lonOf(i) : where[1],
    year: round(year[i], 2),
    months: months.map((map) => round(map[i], 2)),
  };
});
const top = highest([-90, 90, -180, 180]);
if (places[0].year !== round(year[top], 2))
  fail(`le plus foudroyé est en ${latOf(top)}, ${lonOf(top)}, pas à Maracaibo`);
const old = highest([-90, 90, -30, 180]);
if (places[1].year !== round(year[old], 2))
  fail(`hors d'Amérique, le plus foudroyé est en ${latOf(old)}, ${lonOf(old)}`);

/** Terre ou mer : le relief déjà lu par `tsunamis:generate`, quatre points par case. */
const depths = join(ROOT, '.cache/tsunamis/depths.nc');
if (!existsSync(depths)) fail('lancer d’abord tsunamis:generate (relief)');
const relief = readFileSync(depths);
const [HIGH, WIDE] = [1081, 2161];
// Une variable d'un fichier NetCDF est complétée à quatre octets.
const from = relief.length - HIGH * WIDE * 2 - ((HIGH * WIDE * 2) % 4);
const metres = (r, c) => relief.readInt16BE(from + (r * WIDE + c) * 2);
if (metres(708, 1602) < 5000) fail('le relief est mal lu (Everest)');
const isLand = (i) => {
  const [r, c] = [Math.floor(i / COLS) * 3, (i % COLS) * 3];
  return (
    metres(r + 1, c + 1) +
      metres(r + 1, c + 2) +
      metres(r + 2, c + 1) +
      metres(r + 2, c + 2) >
    0
  );
};
let [land, sea, landArea, seaArea] = [0, 0, 0, 0];
const north = new Array(12).fill(0);
const whole = new Array(12).fill(0);
for (let i = 0; i < SIZE; i++) {
  const w = weight(i);
  if (isLand(i)) {
    land += year[i] * w;
    landArea += w;
  } else {
    sea += year[i] * w;
    seaArea += w;
  }
  for (let m = 0; m < 12; m++) {
    whole[m] += months[m][i] * w;
    if (latOf(i) > 0) north[m] += months[m][i] * w;
  }
}

/** Un octet : 0, rien ou presque ; 1 à 255, du plus petit au plus grand, en proportion. La carte d'un mois a son échelle, cinq fois plus basse. */
const SCALE = { year: [0.1, 100], month: [0.02, 20] };
const coded = (map, [low, high]) =>
  Buffer.from(
    Uint8Array.from(map, (v) =>
      v < low
        ? 0
        : Math.max(
            1,
            Math.min(
              255,
              Math.round((255 * Math.log(v / low)) / Math.log(high / low))
            )
          )
    )
  );
const files = new Map();
files.set('earth-00.bin', coded(year, SCALE.year));
months.forEach((map, m) =>
  files.set(
    `earth-${String(m + 1).padStart(2, '0')}.bin`,
    coded(map, SCALE.month)
  )
);
const SECONDS = 365.25 * 86_400;
files.set(
  'earth.json',
  `${JSON.stringify({
    source: {
      title: 'FLASHMAP',
      authors: 'Qu et al., 2026',
      url: RECORD,
      licence: 'CC BY 4.0',
      licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
    },
    retrieved,
    pages: Object.fromEntries(
      Object.entries(PAGES).map(([k, v]) => [k, v.url])
    ),
    first,
    last: first + years.length - 1,
    perSecond: round(sum(years) / years.length / SECONDS, 1),
    satellites: SATELLITE_RATE,
    inCloud: round(inCloud, 2),
    landShare: round(land / (land + sea), 3),
    landTimes: round(land / landArea / (sea / seaArea), 1),
    north: north.map((v, m) => round(v / whole[m], 2)),
    rows: ROWS,
    columns: COLS,
    scale: SCALE,
    places: 0,
  }).replace(
    '"places":0',
    `"places":[\n${places.map((p) => JSON.stringify(p)).join(',\n')}\n]`
  )}\n`
);

// --- Jupiter
const image = await sharp(await cached('juno-figure3.png', FIGURE))
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const { width: W, height: H } = image.info;
const rgb = (x, y) => image.data.subarray((y * W + x) * 3, (y * W + x) * 3 + 3);
const near = ([r, g, b], [R, G, B], gap) =>
  Math.abs(r - R) + Math.abs(g - G) + Math.abs(b - B) < gap;
const dark = (x, y) => sum([...rgb(x, y)]) < 300;
/** Le cadre de la carte, par ses graduations : une tous les 30 degrés de latitude, tous les 60 degrés de longitude, sept de chaque côté. */
const ticks = (from, to, at) => {
  const found = [];
  for (let i = from; i < to; i++)
    if (at(i)) {
      if (found.at(-1)?.at(-1) === i - 1) found.at(-1).push(i);
      else found.push([i]);
    }
  const middles = found.map((run) => sum(run) / run.length);
  const step = (middles.at(-1) - middles[0]) / 6;
  if (
    middles.length !== 7 ||
    middles.some((m, k) => Math.abs(m - middles[0] - k * step) > 1.5)
  )
    fail(`graduations de la figure : ${middles.join(' ')}`);
  return [middles[0], middles.at(-1)];
};
const [TOP, BOTTOM] = ticks(85, 590, (y) => dark(104, y));
const [LEFT, RIGHT] = ticks(105, 1000, (x) => dark(x, 589));
const [X0, X1, Y0, Y1] = [LEFT + 2, RIGHT - 2, TOP + 2, BOTTOM - 2].map(
  Math.round
);
const INK = {
  sferic: [168, 159, 0],
  whistler: [255, 153, 0],
  pulse: [102, 204, 255],
};
const masks = Object.fromEntries(
  Object.entries(INK).map(([name, ink]) => {
    const mask = new Uint8Array(W * H);
    for (let y = Y0; y <= Y1; y++)
      for (let x = X0; x <= X1; x++)
        if (near(rgb(x, y), ink, 90)) mask[y * W + x] = 1;
    return [name, mask];
  })
);
/** Une étoile à cinq branches, et une croix, de la taille de celles de la figure. */
const star = [];
const cross = [];
for (let y = -11; y <= 11; y++)
  for (let x = -11; x <= 11; x++) {
    const turn = (Math.atan2(x, -y) / (Math.PI / 5) + 20) % 2;
    const part = Math.abs(turn > 1 ? 2 - turn : turn);
    const [out, inner] = [10.5, 4.6];
    const a = (part * Math.PI) / 5;
    const edge =
      (out * inner * Math.sin(Math.PI / 5)) /
      (out * Math.sin(a) + inner * Math.sin(Math.PI / 5 - a));
    if (Math.hypot(x, y) < edge - 0.8) star.push([x, y]);
    if (
      (Math.abs(y) < 1 && Math.abs(x) < 7) ||
      (Math.abs(x) < 1 && Math.abs(y) < 7)
    )
      cross.push([x, y]);
  }
const APART_PX = 4;
/** Recouvre l'encre par le moins de marques possible : à chaque tour, celle qui en explique le plus. */
function marks(mask, hidden, shape, whole, fresh) {
  const left = Uint8Array.from(mask);
  const fits = [];
  for (let y = Y0; y <= Y1; y++)
    for (let x = X0; x <= X1; x++) {
      let good = 0;
      let bad = 0;
      for (const [dx, dy] of shape) {
        const [px, py] = [x + dx, y + dy];
        if (px < X0 || px > X1 || py < Y0 || py > Y1) continue;
        const i = py * W + px;
        if (mask[i]) good++;
        else if (!hidden.some((other) => other[i])) bad++;
      }
      if (good > shape.length * 0.35 && good >= (good + bad) * whole)
        fits.push([x, y]);
    }
  const found = [];
  for (;;) {
    let best = null;
    let most = shape.length * fresh;
    for (const [x, y] of fits) {
      let gain = 0;
      for (const [dx, dy] of shape) {
        const [px, py] = [x + dx, y + dy];
        if (px >= X0 && px <= X1 && py >= Y0 && py <= Y1 && left[py * W + px])
          gain++;
      }
      if (gain > most) [best, most] = [[x, y], gain];
    }
    if (!best) break;
    found.push(best);
    // Deux marques plus proches que cela seraient la même, lue deux fois.
    for (let k = fits.length - 1; k >= 0; k--)
      if (Math.hypot(fits[k][0] - best[0], fits[k][1] - best[1]) < APART_PX)
        fits.splice(k, 1);
    for (const [dx, dy] of shape) {
      const [px, py] = [best[0] + dx, best[1] + dy];
      if (px >= X0 && px <= X1 && py >= Y0 && py <= Y1) left[py * W + px] = 0;
    }
  }
  return { found, left: sum([...left]) / sum([...mask]) };
}
/** Système III compté vers l'ouest sur la figure, vers l'est ici. */
const placeOf = ([x, y]) => [
  round(90 - (180 * (y - TOP)) / (BOTTOM - TOP), 1),
  round(((360 * (x - LEFT)) / (RIGHT - LEFT)) % 360, 1),
];
const sferics = marks(
  masks.sferic,
  [masks.whistler, masks.pulse],
  star,
  0.93,
  0.3
);
const whistlers = marks(masks.whistler, [masks.pulse], cross, 0.9, 0.45);
console.log(
  `figure ${W}x${H}, cadre ${X0}-${X1} x ${Y0}-${Y1} ; étoiles ${sferics.found.length} (reste ${round(sferics.left * 100, 1)} %), croix ${whistlers.found.length} (reste ${round(whistlers.left * 100, 1)} %)`
);
const byLat = (list) =>
  list.map(placeOf).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
files.set(
  'jupiter.json',
  `${JSON.stringify({
    source: {
      title: 'Nature Communications 10, 2751, fig. 3',
      authors: 'Imai et al., 2019',
      url: 'https://doi.org/10.1038/s41467-019-10708-w',
      licence: 'CC BY 4.0',
      licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
    },
    retrieved,
    page: PAGES.jupiter.url,
    heard: { whistlers: 1627, sferics: 383 },
    from: '2016-08-27',
    to: '2017-09-01',
    flybys: 8,
    sferics: byLat(sferics.found),
    whistlers: byLat(whistlers.found),
  })}\n`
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
console.log(places.map((p) => `${p.id} ${p.year}`).join(', '));
process.exit(drift ? 1 : 0);
