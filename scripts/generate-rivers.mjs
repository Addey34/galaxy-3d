#!/usr/bin/env node
/* global AbortSignal, Buffer, console, fetch, process */
/**
 * UNE GOUTTE DE PLUIE JUSQU'À LA MER (lot 81) : vers où coule l'eau de chaque endroit de la Terre → `public/assets/rivers/`.
 * `pnpm rivers:generate`, `--check`, `--refresh`.
 *
 * MERIT Hydro IHU (Eilander et al., d'après MERIT Hydro de Yamazaki et al.) : pour chaque carré de 5 minutes d'arc, le voisin vers lequel il se
 * vide. Son fichier LICENSE laisse choisir entre CC BY-NC et ODbL : Galaxy prend l'ODbL. Les fichiers qui en dérivent vivent donc seuls dans leur
 * dossier, sous ODbL, avec leur notice. Les noms viennent de Natural Earth (domaine public).
 *
 * TROIS FICHIERS. `flow.webp` : le sens de l'eau, une valeur espacée par carré, car certains navigateurs ajoutent du bruit à ce qu'un canevas rend.
 * `bed.webp` : où passe vraiment un grand fleuve dans son carré. `index.json` : les mers, les noms des fleuves, les endroits racontés.
 *
 * TÉMOINS. Toute goutte finit quelque part ; les surfaces recomptées sont celles de la source ; quatre gouttes des Alpes vont à quatre mers et
 * trois du Montana à trois océans, comme l'écrivent la Suisse et le parc de Glacier ; le Mississippi a sa longueur.
 */
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { readStrips } from './lib/tiff-strips.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/rivers');
const OUT = join(ROOT, 'public/assets/rivers');
const check = process.argv.includes('--check');
const refresh = process.argv.includes('--refresh');
const fail = (why) => {
  throw new Error(why);
};

const SOURCE = 'https://zenodo.org/records/7936280';
const FILES = `${SOURCE.replace('/records/', '/api/records/')}/files`;
const NATURAL =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson';
/** Les pages citées, et les mots qui doivent s'y trouver. */
const PAGES = {
  mississippi: {
    url: 'https://www.nps.gov/miss/riverfacts.htm',
    words: [
      'It takes about three months for water that leaves Lake Itasca',
      '2,350 miles',
    ],
  },
  montana: {
    url: 'https://www.nps.gov/places/triple-divide-exhibit-geology-tour.htm',
    words: [
      'into the Gulf of Mexico, into the Columbia River drainage and the Pacific Ocean',
      'eventually Hudson Bay',
    ],
  },
  alps: {
    url: 'https://www.aboutswitzerland.eda.admin.ch/en/lakes-and-rivers',
    words: [
      'The Rhine flows into the North Sea, the Rhone into the Mediterranean, and the Inn into the Black Sea',
    ],
  },
  amazon: {
    url: 'https://en.wikipedia.org/wiki/Amazon_River',
    words: ['20% of the global riverine discharge'],
  },
  closed: {
    url: 'https://en.wikipedia.org/wiki/Endorheic_basin',
    words: [
      'a large portion of Europe drains to the endorheic Caspian Sea',
      'equilibrate through evaporation',
    ],
  },
};

/** L'océan de chaque mer. Hudson et Baffin : l'Arctique, comme le fait le parc de Glacier. */
const OCEANS = {
  atlantic: `North Atlantic Ocean|South Atlantic Ocean|Gulf of Mexico|Black Sea|Caribbean Sea|Labrador Sea|Mediterranean Sea|Bay of Biscay|Gulf of Guinea|Baltic Sea|Irish Sea|North Sea|Norwegian Sea|Sargasso Sea|Scotia Sea|English Channel|Gulf of Honduras|Gulf of Bothnia|Adriatic Sea|Tyrrhenian Sea|Bay of Fundy|Chesapeake Bay|Bristol Channel|Golfo San Jorge|Gulf of Finland|Gulf of Maine|Gulf of Saint Lawrence|Río de la Plata|Aegean Sea|Ionian Sea|Strait of Gibraltar|Straits of Florida|Bahía Blanca|Bahía Grande|Bight of Benin|Bight of Biafra|St. Helena Bay|Golfo San Matías|Gulf of Gabès|Gulf of Riga|Gulf of Sidra|Kattegat|Ligurian Sea|Sea of Azov|Sea of Crete|Davis Strait|Denmark Strait`,
  pacific: `North Pacific Ocean|South Pacific Ocean|Gulf of Alaska|Coral Sea|Philippine Sea|Sea of Japan|Sea of Okhotsk|South China Sea|Tasman Sea|Gulf of Thailand|Banda Sea|Bering Sea|Celebes Sea|East China Sea|Java Sea|Sulu Sea|Yellow Sea|Golfo de California|Bay of Plenty|Bristol Bay|Cook Inlet|Golfo de Panamá|Gulf of Tonkin|Shelikhova Gulf|Bismarck Sea|Bo Hai|Ceram Sea|Inner Sea|Molucca Sea|Solomon Sea|Korea Strait|Makassar Strait|Strait of Singapore|Taiwan Strait|Luzon Strait|East Korea Bay|Hangzhou Bay|Uchiura Bay|Uda Bay|Golfo Corcovado|Golfo de Guayaquil|Golfo de Penas|Golfo de Tehuantepec|Gulf of Kamchatka|Gulf of Papua|Gulf of Sakhalin|Karaginskiy Gulf|Kronotskiy Gulf|Drake Passage`,
  indian: `INDIAN OCEAN|Bay of Bengal|Persian Gulf|Arabian Sea|Red Sea|Mozambique Channel|Andaman Sea|Arafura Sea|Laccadive Sea|Timor Sea|Great Australian Bight|Gulf of Aden|Gulf of Carpentaria|Gulf of Oman|Gulf of Kutch|Gulf of Mannar|Strait of Malacca|Baia de Maputo|Geographe Bay|Shark Bay|Gulf St. Vincent|Gulf of Khambhät|Gulf of Martaban|Gulf of Masira|Joseph Bonaparte Gulf`,
  arctic: `Arctic Ocean|Baffin Bay|Hudson Bay|Beaufort Sea|Barents Sea|Chukchi Sea|Greenland Sea|Kara Sea|Laptev Sea|James Bay|White Sea|Hudson Strait|Melville Bay|Ungava Bay|Amundsen Gulf|Viscount Melville Sound|Disko Bay|Foxe Basin|Frobisher Bay|Kane Basin|Mackenzie Bay|Gulf of Boothia|Gulf of Olen‘k|Gulf of Yana|East Siberian Sea|Lincoln Sea`,
  closed: 'Caspian Sea',
};
const OCEAN = ['closed', 'atlantic', 'pacific', 'indian', 'arctic'];
const oceanOf = new Map(
  Object.entries(OCEANS).flatMap(([ocean, names]) =>
    names.split('|').map((name) => [name, OCEAN.indexOf(ocean)])
  )
);

/** De petites eaux, sous le nom de la mer que l'on connaît. */
const PART_OF = {
  'Golfe du Lion': 'Mediterranean Sea',
  'Balearic Sea': 'Mediterranean Sea',
  'Great Barrier Reef': 'Coral Sea',
  'Boca Grande': 'North Atlantic Ocean',
  'Inner Seas': 'North Atlantic Ocean',
  'Bahía de Campeche': 'Gulf of Mexico',
  'The North Western Passages': 'Arctic Ocean',
};

/** Les gouttes racontées : d'où elles partent, et la mer qui les attend. */
const PLACES = [
  {
    id: 'alps',
    page: 'alps',
    drops: [
      [46.62, 8.63, 'North Sea'],
      [46.46, 8.2, 'Mediterranean Sea'],
      [46.37, 8.71, 'Adriatic Sea'],
      [46.54, 9.96, 'Black Sea'],
    ],
  },
  {
    id: 'montana',
    page: 'montana',
    drops: [
      [48.62, -113.79, 'North Pacific Ocean'],
      [48.71, -113.62, 'Hudson Bay'],
      [48.54, -113.29, 'Gulf of Mexico'],
    ],
  },
  {
    id: 'itasca',
    page: 'mississippi',
    drops: [[47.21, -95.21, 'Gulf of Mexico']],
  },
  { id: 'amazon', page: 'amazon', drops: [[-15.46, -71.71, 'ocean']] },
  { id: 'moscow', page: 'closed', drops: [[55.79, 37.54, 'Caspian Sea']] },
];

mkdirSync(CACHE, { recursive: true });
const ask = async (url) => {
  const answer = await fetch(url, {
    headers: { 'User-Agent': 'small-body-catalogue/1.0' },
    signal: AbortSignal.timeout(900_000),
  });
  if (!answer.ok) fail(`${url} : ${answer.status}`);
  return Buffer.from(await answer.arrayBuffer());
};
const keep = async (name, url) => {
  const file = join(CACHE, name);
  if (refresh || !existsSync(file)) writeFileSync(file, await ask(url));
  return readFileSync(file);
};
for (const [name, { url, words }] of Object.entries(PAGES)) {
  const text = (await keep(`${name}.html`, url))
    .toString('utf8')
    .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
    .replace(/<[^>]+>/g, '')
    .replace(/&#160;|&nbsp;/g, ' ')
    .replace(/\s+/g, ' ');
  for (const word of words)
    if (!text.includes(word)) fail(`« ${word} » n'est plus dans ${url}`);
}
const stamp = join(CACHE, 'retrieved.txt');
if (refresh || !existsSync(stamp))
  writeFileSync(stamp, new Date().toISOString().slice(0, 10));
if (
  !(await keep('README', `${FILES}/README/content`))
    .toString('utf8')
    .includes('Open Database License (ODbL) v1.0')
)
  fail("la source n'est plus offerte sous ODbL");
const grid = async (name) =>
  readStrips(
    await keep(`05min_${name}.tif`, `${FILES}/05min_${name}.tif/content`),
    name
  );
const layer = async (name) =>
  JSON.parse(
    (await keep(`${name}.geojson`, `${NATURAL}/${name}.geojson`)).toString(
      'utf8'
    )
  ).features;

// --- la grille, et la suite de chaque carré
const flow = await grid('flwdir');
const { columns: COLS, rows: ROWS } = flow;
const SIZE = COLS * ROWS;
const NORTH = Math.round(flow.north);
const PER_DEG = Math.round(1 / flow.step);
const OCEAN_CODE = 247;
/** est, sud-est, sud, sud-ouest, ouest, nord-ouest, nord, nord-est. */
const STEPS = [
  [0, 1],
  [1, 1],
  [1, 0],
  [1, -1],
  [0, -1],
  [-1, -1],
  [-1, 0],
  [-1, 1],
];
const neighbour = (cell, k) => {
  const row = Math.floor(cell / COLS) + STEPS[k][0];
  if (row < 0 || row >= ROWS) return -1;
  return row * COLS + (((cell % COLS) + STEPS[k][1] + COLS) % COLS);
};
const latOf = (cell) => NORTH - (Math.floor(cell / COLS) + 0.5) / PER_DEG;
const lonOf = (cell) => ((cell % COLS) + 0.5) / PER_DEG - 180;
const cellAt = (lat, lon) =>
  Math.floor((NORTH - lat) * PER_DEG) * COLS +
  Math.floor((lon + 180) * PER_DEG);

// --- les mers de Natural Earth, peintes sur la grille, les petites par-dessus les grandes
const marine = (await layer('ne_10m_geography_marine_polys'))
  .map(({ properties: p, geometry }) => ({ p, geometry }))
  .sort((a, b) => a.p.scalerank - b.p.scalerank);
for (const name of oceanOf.keys())
  if (!marine.some(({ p }) => p.name === name)) fail(`mer inconnue : ${name}`);
const seas = [];
const NO_SEA = -1;
/** Un estuaire, une lagune, un détroit : de l'eau salée, sous le nom de la mer voisine. */
const UNNAMED = -2;
const water = new Int16Array(SIZE).fill(NO_SEA);
for (const { p: piece, geometry } of marine) {
  const whole = PART_OF[piece.name] ?? piece.name;
  let id = UNNAMED;
  if (oceanOf.has(whole)) {
    const { p } = marine.find((one) => one.p.name === whole);
    const names = {
      en: p.name_en,
      fr: p.name_fr?.replaceAll("'", '’'),
      es: p.name_es,
      'pt-BR': p.name_pt,
    };
    for (const [lang, name] of Object.entries(names))
      if (!name) fail(`${whole} n'a pas de nom en ${lang}`);
    id = seas.findIndex(({ key }) => key === whole);
    if (id < 0)
      id = seas.push({ key: whole, ocean: oceanOf.get(whole), names }) - 1;
  }
  const polygons =
    geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  const edges = polygons.flatMap((rings) =>
    rings.flatMap((ring) => ring.slice(1).map((to, k) => [ring[k], to]))
  );
  const crossings = Array.from({ length: ROWS }, () => []);
  for (const [[x0, y0], [x1, y1]] of edges) {
    if (y0 === y1) continue;
    const [low, high] = y0 < y1 ? [y0, y1] : [y1, y0];
    const first = Math.max(0, Math.ceil((NORTH - high) * PER_DEG - 0.5));
    const last = Math.min(
      ROWS - 1,
      Math.ceil((NORTH - low) * PER_DEG - 0.5) - 1
    );
    for (let row = first; row <= last; row += 1) {
      const y = NORTH - (row + 0.5) / PER_DEG;
      crossings[row].push(x0 + ((y - y0) / (y1 - y0)) * (x1 - x0));
    }
  }
  crossings.forEach((xs, row) => {
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const from = Math.max(0, Math.ceil((xs[k] + 180) * PER_DEG - 0.5));
      const to = Math.min(COLS, Math.ceil((xs[k + 1] + 180) * PER_DEG - 0.5));
      water.fill(id, row * COLS + from, row * COLS + to);
    }
  });
}
const caspian = seas.findIndex(({ key }) => key === 'Caspian Sea');

// --- le sens de l'eau : 0 la mer, 1 à 8 le voisin, 9 la fin
const END = 9;
/** L'écart entre deux valeurs de `flow.webp`. */
const STEP = 28;
const code = new Uint8Array(SIZE);
for (let i = 0; i < SIZE; i += 1) {
  const raw = flow.data[i];
  // La source fait couler la Volga jusqu'au fond de la Caspienne : ici, elle s'arrête au rivage.
  if (raw === OCEAN_CODE || water[i] === caspian) continue;
  code[i] = raw === 0 ? END : Math.log2(raw) + 1;
  if (!Number.isInteger(code[i])) fail(`code ${raw} inconnu`);
}
const next = new Int32Array(SIZE).fill(-1);
for (let i = 0; i < SIZE; i += 1) {
  if (!code[i] || code[i] === END) continue;
  const to = neighbour(i, code[i] - 1);
  if (to < 0 || !code[to]) code[i] = END;
  else next[i] = to;
}

// --- la mer la plus proche de chaque fin, de proche en proche : par l'eau d'abord, puis jusqu'à 40 km dans les terres
const REACH = 5;
const sea = Int16Array.from(water);
const spread = (into, rings) => {
  let edge = [];
  for (let i = 0; i < SIZE; i += 1) if (sea[i] >= 0) edge.push(i);
  for (let ring = 0; edge.length && ring < rings; ring += 1) {
    const wider = [];
    for (const i of edge)
      for (let k = 0; k < 8; k += 1) {
        const to = neighbour(i, k);
        if (to < 0 || sea[to] >= 0 || (into === UNNAMED && sea[to] !== into))
          continue;
        sea[to] = sea[i];
        wider.push(to);
      }
    edge = wider;
  }
};
spread(UNNAMED, Infinity);
spread(NO_SEA, REACH);

// --- l'ordre de l'eau : chaque carré après tous ceux qui coulent vers lui
const waiting = new Uint8Array(SIZE);
for (let i = 0; i < SIZE; i += 1) if (next[i] >= 0) waiting[next[i]] += 1;
const order = [];
for (let i = 0; i < SIZE; i += 1) if (code[i] && !waiting[i]) order.push(i);
for (let k = 0; k < order.length; k += 1) {
  const to = next[order[k]];
  if (to >= 0 && !(waiting[to] -= 1)) order.push(to);
}
const lands = code.reduce((n, c) => n + (c ? 1 : 0), 0);
if (order.length !== lands)
  fail(`${lands - order.length} carrés tournent en rond`);

// --- la surface que draine chaque carré, recomptée comme le fera le navigateur
const KM_PER_DEG = 111.195;
const area = new Float64Array(SIZE);
for (const i of order) {
  area[i] += (KM_PER_DEG / PER_DEG) ** 2 * Math.cos((latOf(i) * Math.PI) / 180);
  if (next[i] >= 0) area[next[i]] += area[i];
}
const upstream = (await grid('uparea')).data;
const biggest = order
  .filter((i) => code[i] === END && upstream[i] > 400_000)
  .sort((a, b) => upstream[b] - upstream[a]);
for (const i of biggest) {
  const off = area[i] / upstream[i] - 1;
  if (Math.abs(off) > 0.03)
    fail(
      `bassin en ${latOf(i).toFixed(1)}, ${lonOf(i).toFixed(1)} : ${(off * 100).toFixed(1)} % d'écart`
    );
}

// --- où passe un grand fleuve dans son carré : seize cases
const BIG_KM2 = 5000;
const [outLon, outLat] = [
  (await grid('outlon')).data,
  (await grid('outlat')).data,
];
const inner = (value) => Math.max(0, Math.min(3, Math.floor(value * 4)));
const bed = Buffer.alloc(SIZE);
const spotOf = (i) => {
  const v = bed[i];
  const k = v ? Math.round((v - 15) / 15) : -1;
  const [down, right] =
    k < 0 ? [0.5, 0.5] : [(Math.floor(k / 4) + 0.5) / 4, ((k % 4) + 0.5) / 4];
  return [
    NORTH - (Math.floor(i / COLS) + down) / PER_DEG,
    ((i % COLS) + right) / PER_DEG - 180,
  ];
};
let bigCells = 0;
for (const i of order) {
  // Une embouchure n'a pas toujours de sortie à elle : elle se dessine au milieu.
  if (area[i] < BIG_KM2 || code[i] === END) continue;
  const down = (NORTH - outLat[i]) * PER_DEG - Math.floor(i / COLS);
  const right = (outLon[i] + 180) * PER_DEG - (i % COLS);
  if (down < -0.01 || down > 1.01 || right < -0.01 || right > 1.01)
    fail(`sortie hors de son carré en ${latOf(i)}, ${lonOf(i)}`);
  bed[i] = 15 + 15 * (inner(down) * 4 + inner(right));
  bigCells += 1;
}

// --- les noms : chaque tracé de Natural Earth posé sur le plus gros cours d'eau à sa portée
const km = ([a, b], [c, d]) => {
  const r = Math.PI / 180;
  const h =
    Math.sin(((c - a) * r) / 2) ** 2 +
    Math.cos(a * r) * Math.cos(c * r) * Math.sin(((d - b) * r) / 2) ** 2;
  return 12_742 * Math.asin(Math.min(1, Math.sqrt(h)));
};
const votes = new Map();
const named = [];
const nameIds = new Map();
for (const file of [
  'ne_10m_rivers_lake_centerlines_scale_rank',
  'ne_10m_rivers_europe',
])
  for (const { properties: p, geometry } of await layer(file)) {
    const en = p.name_en ?? p.name;
    if (!en || !geometry || /canal|delta/i.test(en)) continue;
    const names = {
      en,
      fr: (p.name_fr ?? en).replaceAll("'", '’'),
      es: p.name_es ?? en,
      'pt-BR': p.name_pt ?? en,
    };
    const key = p.wikidataid ?? en;
    if (!nameIds.has(key)) nameIds.set(key, named.push(names) - 1);
    const id = nameIds.get(key);
    const lines =
      geometry.type === 'LineString'
        ? [geometry.coordinates]
        : geometry.coordinates;
    for (const line of lines)
      for (let k = 0; k + 1 < line.length; k += 1) {
        const [[x0, y0], [x1, y1]] = [line[k], line[k + 1]];
        const parts = Math.max(1, Math.ceil(km([y0, x0], [y1, x1]) / 3));
        for (let s = 0; s < parts; s += 1) {
          const middle = cellAt(
            y0 + ((y1 - y0) * s) / parts,
            x0 + ((x1 - x0) * s) / parts
          );
          if (!(middle >= 0 && middle < SIZE)) continue;
          let best = code[middle] ? middle : -1;
          for (let n = 0; n < 8; n += 1) {
            const to = neighbour(middle, n);
            if (to >= 0 && code[to] && (best < 0 || area[to] > 4 * area[best]))
              best = to;
          }
          if (best < 0) continue;
          const here = votes.get(best) ?? votes.set(best, new Map()).get(best);
          here.set(id, (here.get(id) ?? 0) + 1);
        }
      }
  }
// Le plus long fleuve d'abord, ses trous comblés : sinon, le bout de chaque affluent couperait son nom.
const GAP = 15;
const LEAST = 4;
const cellsOf = new Map();
for (const [cell, here] of votes)
  for (const id of here.keys())
    (cellsOf.get(id) ?? cellsOf.set(id, []).get(id)).push(cell);
const nameOf = new Int32Array(SIZE).fill(-1);
for (const [id, cells] of [...cellsOf].sort(
  (a, b) => b[1].length - a[1].length || a[0] - b[0]
)) {
  const his = new Set(cells);
  const seen = new Set();
  for (const head of cells.sort((a, b) => area[a] - area[b] || a - b)) {
    if (seen.has(head)) continue;
    const chain = [head];
    let gap = [];
    for (let i = next[head]; i >= 0 && gap.length < GAP; i = next[i]) {
      gap.push(i);
      if (!his.has(i)) continue;
      chain.push(...gap);
      gap = [];
      if (seen.has(i)) break;
    }
    for (const i of chain) seen.add(i);
    const free = chain.filter((i) => nameOf[i] < 0);
    if (free.length >= LEAST) for (const i of free) nameOf[i] = id;
  }
}

/** La suite d'une goutte, carré par carré. */
const follow = (cell) => {
  const path = [cell];
  while (next[path.at(-1)] >= 0) path.push(next[path.at(-1)]);
  return path;
};

// --- les tronçons nommés, du haut vers le bas, et de combien le fleuve serpente
const bends = (await grid('rivlen')).data;
const runs = [];
const taken = new Uint8Array(SIZE);
let [trueKm, drawnKm] = [0, 0];
const heads = order.filter((i) => nameOf[i] >= 0);
for (const head of heads) {
  if (taken[head]) continue;
  const id = nameOf[head];
  const cells = [];
  let [real, drawn] = [0, 0];
  for (let i = head; i >= 0 && nameOf[i] === id && !taken[i]; i = next[i]) {
    taken[i] = 1;
    cells.push(i);
    if (next[i] < 0) continue;
    real += bends[i] / 1000;
    drawn += km(spotOf(i), spotOf(next[i]));
  }
  if (cells.length < LEAST || !drawn) continue;
  trueKm += real;
  drawnKm += drawn;
  runs.push([id, head, cells.length, Math.round((real / drawn) * 100)]);
}
const usual = Math.round((trueKm / drawnKm) * 100);
/** Ce qu'une goutte parcourt, avec les détours du fleuve. */
const lengthOf = (path) =>
  path.reduce((sum, i) => sum + Math.max(0, bends[i]) / 1000, 0);

// --- les témoins
const told = [];
for (const { id, page, drops } of PLACES) {
  const cells = drops.map(([lat, lon, wanted]) => {
    const path = follow(cellAt(lat, lon));
    const last = path.at(-1);
    const found = sea[last] < 0 ? null : seas[sea[last]];
    if (wanted !== 'ocean' && found?.key !== wanted)
      fail(
        `${id} : ${lat}, ${lon} finit en ${found?.key ?? 'terre'} (${latOf(last).toFixed(1)}, ${lonOf(last).toFixed(1)}), pas en ${wanted}`
      );
    const names = [];
    for (const i of path) {
      const name = nameOf[i] < 0 ? null : named[nameOf[i]].fr;
      if (name && names.at(-1) !== name) names.push(name);
    }
    console.log(
      `${id} : ${Math.round(lengthOf(path))} km, ${names.join(', ')} → ${found?.names.fr}`
    );
    return [lat, lon, Math.round(lengthOf(path))];
  });
  told.push({
    id,
    page: PAGES[page].url,
    drops: cells.map(([lat, lon]) => [lat, lon]),
  });
  if (id === 'itasca' && Math.abs(cells[0][2] / (2350 * 1.609) - 1) > 0.1)
    fail(`le Mississippi : ${cells[0][2]} km`);
}

// --- les mers qui servent, et la mer de chaque case d'un demi-degré où de l'eau finit
const HALF = PER_DEG / 2;
const coast = new Map();
let inland = 0;
for (const i of order) {
  if (code[i] !== END) continue;
  if (sea[i] < 0) {
    inland += area[i];
    continue;
  }
  const cell =
    Math.floor(Math.floor(i / COLS) / HALF) * 720 +
    Math.floor((i % COLS) / HALF);
  const here = coast.get(cell) ?? coast.set(cell, new Map()).get(cell);
  here.set(sea[i], (here.get(sea[i]) ?? 0) + 1);
  if (seas[sea[i]].ocean === 0) inland += area[i];
}
const whole = order.reduce(
  (sum, i) => sum + (code[i] === END ? area[i] : 0),
  0
);
const usedSeas = [
  ...new Set([...coast.values()].flatMap((here) => [...here.keys()])),
].sort((a, b) => a - b);
const shore = [];
let before = 0;
for (const cell of [...coast.keys()].sort((a, b) => a - b)) {
  const [best] = [...coast.get(cell)].sort(
    (a, b) => b[1] - a[1] || a[0] - b[0]
  )[0];
  shore.push(cell - before, usedSeas.indexOf(best));
  before = cell;
}
const usedNames = [...new Set(runs.map(([id]) => id))].sort((a, b) => a - b);
const inLanguages = ({ en, fr, es, 'pt-BR': pt }) => [en, fr, es, pt];
let start = 0;
const index = {
  source: SOURCE,
  licence: 'https://opendatacommons.org/licenses/odbl/1-0/',
  names: 'https://www.naturalearthdata.com/',
  pages: Object.fromEntries(Object.entries(PAGES).map(([k, v]) => [k, v.url])),
  retrieved: readFileSync(stamp, 'utf8').trim(),
  grid: {
    columns: COLS,
    rows: ROWS,
    north: NORTH,
    perDeg: PER_DEG,
    means: [code.map((c) => c * STEP), bed].map((bytes) =>
      Number((bytes.reduce((sum, v) => sum + v, 0) / SIZE).toFixed(3))
    ),
  },
  bigKm2: BIG_KM2,
  inlandShare: Number((inland / whole).toFixed(3)),
  languages: ['en', 'fr', 'es', 'pt-BR'],
  seas: usedSeas.map((id) => [seas[id].ocean, ...inLanguages(seas[id].names)]),
  shore,
  rivers: usedNames.map((id) => inLanguages(named[id])),
  usualBend: usual,
  // Nom, premier carré (écart au précédent), nombre de carrés, et détours en centièmes.
  runs: runs
    .sort((a, b) => a[1] - b[1])
    .flatMap(([id, head, count, bend]) => {
      const row = [usedNames.indexOf(id), head - start, count, bend];
      start = head;
      return row;
    }),
  places: told,
};

const grey = (bytes) =>
  sharp(bytes, { raw: { width: COLS, height: ROWS, channels: 1 } })
    .webp({ lossless: true, effort: 6 })
    .toBuffer();
const notice = `UNE GOUTTE DE PLUIE JUSQU'À LA MER / A RAINDROP'S WAY TO THE SEA

This folder is an adapted database made from MERIT Hydro IHU (D. Eilander et al.,
${SOURCE}, derived from MERIT Hydro by D. Yamazaki et al.).
Copyright of the original is held by its developers, 2020, all rights reserved.
MERIT Hydro IHU is offered under CC BY-NC 4.0 or the Open Database License (ODbL) v1.0;
Galaxy uses it under the ODbL.

This adapted database (flow.webp, bed.webp, index.json) is itself made available under the
Open Database License v1.0: https://opendatacommons.org/licenses/odbl/1-0/

Changes: flow directions recoded 0 to 9 and multiplied by 28; water stops at the shore of the
Caspian Sea; outlets of large rivers rounded to a quarter of a cell; names of rivers and seas
joined from Natural Earth (public domain).
`;
const files = {
  'flow.webp': await grey(Buffer.from(code.map((c) => c * STEP))),
  'bed.webp': await grey(bed),
  'index.json': Buffer.from(JSON.stringify(index)),
  'NOTICE.txt': Buffer.from(notice),
};
mkdirSync(OUT, { recursive: true });
for (const [name, bytes] of Object.entries(files)) {
  const file = join(OUT, name);
  if (check) {
    if (!existsSync(file) || Buffer.compare(readFileSync(file), bytes))
      fail(`${name} n'est pas celui que donne la source`);
  } else writeFileSync(file, bytes);
  console.log(`${name} : ${bytes.length} o`);
}
if (readdirSync(OUT).length !== Object.keys(files).length)
  fail('un fichier de trop dans le dossier');
console.log(
  `${lands} carrés, ${bigCells} de grand fleuve, ${runs.length} tronçons nommés, ${usedNames.length} fleuves, ${usedSeas.length} mers ; ${Math.round(index.inlandShare * 100)} % des terres sans sortie ; détours ${usual}`
);
