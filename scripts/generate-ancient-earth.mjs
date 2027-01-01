#!/usr/bin/env node
/* global AbortSignal, Buffer, console, fetch, process, setTimeout */
/**
 * LA TERRE D'AUTREFOIS, ET LES PLAQUES D'AUJOURD'HUI (lot 63, 2027-01-01) → `public/assets/ancient-earth/`.
 *
 * LES CARTES : les PaleoDEM de Christopher Scotese et Nicky Wright (2018, CC BY 4.0, Zenodo 5460860), le relief et le fond des mers tous
 * les cinq millions d'années depuis 540 millions d'années. Ce sont des RECONSTRUCTIONS : les roches disent mer peu profonde, désert ou
 * montagne, et le mouvement des plaques dit où. Galaxy choisit les teintes et l'ombrage, rien d'autre.
 *
 * LES LIEUX : le modèle de plaques du même atlas (PALEOMAP, CC BY 4.0 : « PALEOMAP PaleoAtlas for GPlates », Zenodo 10596610 ; fichiers
 * du dépôt de GPlates). Chaque ville est rangée dans le morceau de croûte qui la porte, et le mouvement de ce morceau est livré pour
 * chaque carte, en quaternions. Un morceau né à telle date n'a pas de place avant.
 *
 * TÉMOINS : le service public de GPlates, interrogé pour douze villes à cinq âges, doit rendre les mêmes lieux à un dixième de degré près ;
 * les villes d'aujourd'hui sont sur la terre ferme de la carte d'aujourd'hui ; et aux âges anciens elles tombent hors des grands fonds,
 * ce que leurs positions en miroir ne font pas.
 *
 * LES PLAQUES : les bords de Peter Bird (2003), mis en GeoJSON par Hugo Ahlenius (Nordpil), Open Data Commons Attribution. Chaque pas a son
 * genre et la vitesse entre les deux plaques.
 *
 *   node scripts/generate-ancient-earth.mjs            # cache .cache/ancient-earth/ (210 Mo, une fois)
 *   node scripts/generate-ancient-earth.mjs --check    # recalcule et compare, n'écrit rien
 *   node scripts/generate-ancient-earth.mjs --refresh  # retélécharge
 */
import { execFileSync, spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE = join(ROOT, '.cache/ancient-earth');
const OUT = join(ROOT, 'public/assets/ancient-earth');
const PYTHON = join(ROOT, '.cache/tide/venv/Scripts/python.exe');
const HEADERS = { 'User-Agent': 'small-body-catalogue/1.0' };
const check = process.argv.includes('--check');
const refresh = process.argv.includes('--refresh');

const GWS = 'https://gws.gplates.org/reconstruct/reconstruct_points/';
const SOURCES = {
  'dem6.zip':
    'https://zenodo.org/api/records/5460860/files/Scotese_Wright_2018_Maps_1-88_6minX6min_PaleoDEMS_nc.zip/content',
  'rot.zip': 'https://repo.gplates.org/webdav/pmm/paleomap/Rotations.zip',
  'poly.zip': 'https://repo.gplates.org/webdav/pmm/paleomap/StaticPolygons.zip',
  'plates.json':
    'https://raw.githubusercontent.com/fraxen/tectonicplates/master/GeoJSON/PB2002_steps.json',
};

const STEP = 5;
const OLDEST = 540;
const AGES = Array.from({ length: OLDEST / STEP + 1 }, (_, i) => i * STEP);
const [COLUMNS, ROWS] = [3600, 1800];
const [WIDTH, HEIGHT] = [2048, 1024];
/** Niveau de zoom de Natural Earth jusqu'où une ville est proposée : environ 230, les plus connues. */
const CITY_ZOOM = 4;
/** En dessous, ce n'est plus une mer posée sur un continent : la mer de la craie, sur l'Europe, avait quelques centaines de mètres. */
const DEEP_METRES = -1000;
const MOUNTAIN_METRES = 1500;

/** La teinte selon la hauteur, en mètres : choix de Galaxy. Entre -1 et 0 la côte est franche. */
const PALETTE = [
  [-7000, 7, 24, 56],
  [-4500, 11, 42, 84],
  [-2500, 22, 74, 124],
  [-1000, 44, 112, 157],
  [-200, 92, 160, 189],
  [-1, 150, 203, 214],
  [0, 122, 150, 98],
  [250, 150, 166, 110],
  [800, 190, 180, 128],
  [1800, 172, 142, 104],
  [3200, 150, 118, 92],
  [4500, 214, 206, 198],
  [7000, 255, 255, 255],
];
const PERIODS = [
  'Cambrian',
  'Ordovician',
  'Silurian',
  'Devonian',
  'Carboniferous',
  'Permian',
  'Triassic',
  'Jurassic',
  'Cretaceous',
  'Paleogene',
  'Neogene',
  'Quaternary',
];
/** Les étages et époques que la table de l'atlas nomme sans dire leur période. */
const WITHIN = {
  Mississippian: 'Carboniferous',
  Pennsylvanian: 'Carboniferous',
  Paleocene: 'Paleogene',
  Eocene: 'Paleogene',
  Oligocene: 'Paleogene',
  Miocene: 'Neogene',
  Pliocene: 'Neogene',
  Pleistocene: 'Quaternary',
  Holocene: 'Quaternary',
};
/** Les frontières que la table écrit en abrégé. */
const LIMITS = {
  'KT Boundary': ['Cretaceous', 'Paleogene'],
  'Permo-Triassic Boundary': ['Permian', 'Triassic'],
  'Devono-Carboniferous Boundary': ['Devonian', 'Carboniferous'],
  'Cambro-Ordovician Boundary': ['Cambrian', 'Ordovician'],
  'Jurassic/Cretaceous Boundary': ['Jurassic', 'Cretaceous'],
  'Cambrian/Precambrian boundary': ['Cambrian'],
  // Entre le dernier étage du Trias et le premier du Jurassique, 201,3 : c'est leur frontière, sans le mot.
  'Late Triassic (Rhaetian/Hettangian': ['Triassic', 'Jurassic'],
};

/** Un point au cœur de chaque morceau de continent dont le nom se lit sur la carte. */
const LANDS = {
  africa: [5, 20],
  'south-america': [-10, -55],
  'north-america': [45, -100],
  // Le contour de l'Antarctique enferme le pôle : aucun test de contour plat n'y répond, sa plaque est donc nommée (GPlates dit la même).
  antarctica: [-78, 80, 802],
  australia: [-25, 134],
  india: [22, 79],
  europe: [56, 32],
  siberia: [64, 105],
  china: [28, 112],
  arabia: [23, 45],
  greenland: [72, -40],
};

/** Ce que le service de GPlates doit confirmer. */
const WITNESS = {
  ages: [50, 100, 200, 300, 450],
  cities: [
    'Paris',
    'New York City',
    'New Delhi',
    'Cape Town',
    'Sydney',
    'Rio de Janeiro',
    'Beijing',
    'Moscow',
    'Cairo',
    'Los Angeles',
    'Lima',
    'Riyadh',
  ],
  tolerance: 0.1,
};

const KINDS = {
  OSR: 'apart',
  CRB: 'apart',
  OTF: 'slide',
  CTF: 'slide',
  SUB: 'close',
  OCB: 'close',
  CCB: 'close',
};

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const fail = (text) => {
  throw new Error(text);
};
const rad = (deg) => (deg * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;
const round = (n, digits) => Number(n.toFixed(digits));

async function source(name) {
  const path = join(CACHE, name);
  if (!refresh && existsSync(path)) return path;
  await mkdir(CACHE, { recursive: true });
  const response = await fetch(SOURCES[name], {
    headers: HEADERS,
    signal: AbortSignal.timeout(900_000),
  });
  if (!response.ok) fail(`HTTP ${response.status} ${SOURCES[name]}`);
  await writeFile(path, Buffer.from(await response.arrayBuffer()));
  return path;
}
const unzip = (path, entry) =>
  execFileSync('unzip', ['-p', path, entry], {
    encoding: 'utf8',
    maxBuffer: 64e6,
  });

// ── Rotations ──────────────────────────────────────────────────────────────

const turn = (lat, lon, angle) => {
  const half = rad(angle) / 2;
  const s = Math.sin(half);
  return [
    s * Math.cos(rad(lat)) * Math.cos(rad(lon)),
    s * Math.cos(rad(lat)) * Math.sin(rad(lon)),
    s * Math.sin(rad(lat)),
    Math.cos(half),
  ];
};
/** D'abord `b`, ensuite `a`. */
const then = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
const between = (a, b, share) => {
  let dot = a.reduce((sum, v, i) => sum + v * b[i], 0);
  const sign = dot < 0 ? -1 : 1;
  dot = Math.min(1, dot * sign);
  const angle = Math.acos(dot);
  if (angle < 1e-9) return a;
  const [wa, wb] = [
    Math.sin((1 - share) * angle) / Math.sin(angle),
    (Math.sin(share * angle) / Math.sin(angle)) * sign,
  ];
  return a.map((v, i) => v * wa + b[i] * wb);
};
const carry = (q, [lat, lon]) => {
  const v = [
    Math.cos(rad(lat)) * Math.cos(rad(lon)),
    Math.cos(rad(lat)) * Math.sin(rad(lon)),
    Math.sin(rad(lat)),
  ];
  const [x, y, z, w] = q;
  const t = [
    2 * (y * v[2] - z * v[1]),
    2 * (z * v[0] - x * v[2]),
    2 * (x * v[1] - y * v[0]),
  ];
  const out = [
    v[0] + w * t[0] + y * t[2] - z * t[1],
    v[1] + w * t[1] + z * t[0] - x * t[2],
    v[2] + w * t[2] + x * t[1] - y * t[0],
  ];
  return [deg(Math.asin(out[2])), deg(Math.atan2(out[1], out[0]))];
};

/** Les lignes du fichier : plaque, âge, pôle, angle, plaque par rapport à laquelle elle tourne. */
function readRotations(text) {
  const plates = new Map();
  for (const line of text.split(/\r?\n/)) {
    const [plate, age, lat, lon, angle, fixed] = line
      .split('!')[0]
      .trim()
      .split(/\s+/)
      .map(Number);
    if (!plate || plate === 999 || fixed === undefined || age < 0) continue;
    const list = plates.get(plate) ?? [];
    list.push({ age, fixed, q: turn(lat, lon, angle) });
    plates.set(plate, list);
  }
  const total = (plate, age, depth = 0) => {
    if (plate === 0) return [0, 0, 0, 1];
    if (depth > 30) fail(`boucle de plaques en ${plate}`);
    const list = plates.get(plate);
    const i = list?.findIndex(
      (a, k) =>
        list[k + 1]?.fixed === a.fixed &&
        a.age <= age &&
        list[k + 1].age >= age &&
        list[k + 1].age > a.age
    );
    if (i === undefined || i < 0) return null;
    const [a, b] = [list[i], list[i + 1]];
    const base = total(a.fixed, age, depth + 1);
    return (
      base && then(base, between(a.q, b.q, (age - a.age) / (b.age - a.age)))
    );
  };
  return total;
}

function readPieces(text) {
  const pieces = [];
  for (const feature of text.split('<gml:featureMember>').slice(1)) {
    const plate = Number(
      /reconstructionPlateId>[\s\S]*?<gpml:value>(\d+)/.exec(feature)?.[1]
    );
    const born = Number(
      /<gml:begin>[\s\S]*?timePosition[^>]*>([^<]*)</
        .exec(feature)?.[1]
        .replace('http://gplates.org/times/distantPast', '4500')
    );
    const gone = /<gml:end>[\s\S]*?timePosition[^>]*>([^<]*)</.exec(
      feature
    )?.[1];
    // Un morceau « de 0 à 0 » est le fond des océans d'aujourd'hui, un autre a fini avant nous : ni l'un ni l'autre ne porte une ville.
    if (!plate || !born || Number(gone) > 0) continue;
    for (const [, list] of feature.matchAll(/posList[^>]*>([^<]*)</g)) {
      const flat = list.trim().split(/\s+/).map(Number);
      const ring = [];
      for (let i = 0; i < flat.length; i += 2)
        ring.push([flat[i], flat[i + 1]]);
      pieces.push({ plate, born, ring });
    }
  }
  return pieces;
}
function holds(ring, [lat, lon]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [[a, b], [c, d]] = [ring[i], ring[j]];
    if (a > lat !== c > lat && lon < ((d - b) * (lat - a)) / (c - a) + b)
      inside = !inside;
  }
  return inside;
}

// ── Table des âges ─────────────────────────────────────────────────────────

/** « 43,"Late Triassic (Rhaetian/Hettangian, 201.3 Ma)",200,48 » : la période de chaque carte, lue dans la table de l'atlas. */
function readPeriods(table) {
  const periods = new Map();
  for (const line of table.split(/[\r\n]+/)) {
    const [, quoted, bare, age] =
      /^\s*[\d.]+,(?:"([^"]+)"|([^",]+)),(\d+),/.exec(line) ?? [];
    if (!age) continue;
    const text = (quoted ?? bare).trim();
    const limit = Object.entries(LIMITS).find(([key]) => text.startsWith(key));
    // Plusieurs lignes pour un âge de modèle (les glaciations du Quaternaire pour 0) : la première fait foi.
    if (periods.has(Number(age)) || Number(age) > OLDEST) continue;
    if (limit) {
      periods.set(Number(age), limit[1]);
      continue;
    }
    const head = text.replace(/\(.*$/, '');
    const named =
      PERIODS.find((p) => text.includes(p)) ??
      Object.entries(WITHIN).find(([w]) => text.includes(w))?.[1];
    if (!named && head.includes('Boundary'))
      fail(`frontière inconnue : ${text}`);
    if (named) periods.set(Number(age), [named]);
  }
  return AGES.map((age) =>
    (periods.get(age) ?? fail(`pas de période pour ${age}`)).map((p) =>
      PERIODS.indexOf(p)
    )
  );
}

// ── Cartes ─────────────────────────────────────────────────────────────────

const LOW = -12_000;
const RAMP = (() => {
  const ramp = new Float32Array(24_001 * 3);
  for (let h = LOW; h <= 12_000; h++) {
    let i = PALETTE.findIndex(([at]) => at > h);
    if (i < 0) i = PALETTE.length;
    const a = PALETTE[Math.max(0, i - 1)];
    const b = PALETTE[Math.min(PALETTE.length - 1, i)];
    const share = a === b ? 0 : Math.max(0, (h - a[0]) / (b[0] - a[0]));
    for (let c = 0; c < 3; c++)
      ramp[(h - LOW) * 3 + c] = a[c + 1] + (b[c + 1] - a[c + 1]) * share;
  }
  return ramp;
})();
const CELL_METRES = 11_119;

function paint(heights) {
  const out = Buffer.alloc(COLUMNS * ROWS * 3);
  for (let row = 0; row < ROWS; row++) {
    const lat = rad(90 - (row + 0.5) * 0.1);
    const dx = 2 * CELL_METRES * Math.max(Math.cos(lat), 0.15);
    const up = Math.max(0, row - 1) * COLUMNS;
    const down = Math.min(ROWS - 1, row + 1) * COLUMNS;
    for (let col = 0; col < COLUMNS; col++) {
      const i = row * COLUMNS + col;
      const h = heights[i];
      // Ombrage venu du nord-ouest, relief exagéré : sans lui un continent n'est qu'un aplat.
      const steep = h >= 0 ? 7 : 3.5;
      const gx =
        ((heights[row * COLUMNS + ((col + 1) % COLUMNS)] -
          heights[row * COLUMNS + ((col + COLUMNS - 1) % COLUMNS)]) /
          dx) *
        2 *
        steep;
      const gy =
        ((heights[down + col] - heights[up + col]) / (2 * CELL_METRES)) *
        2 *
        steep;
      const light =
        ((gx + gy) / 2 + Math.SQRT1_2) /
        Math.sqrt(1 + gx * gx + gy * gy) /
        Math.SQRT1_2;
      const shade = Math.min(1.3, Math.max(0.45, 0.35 + 0.65 * light));
      for (let c = 0; c < 3; c++)
        out[i * 3 + c] = Math.min(255, RAMP[(h - LOW) * 3 + c] * shade);
    }
  }
  return sharp(out, { raw: { width: COLUMNS, height: ROWS, channels: 3 } })
    .resize(WIDTH, HEIGHT)
    .webp({ quality: 80, effort: 5 })
    .toBuffer();
}

/** La part du globe au-dessus de l'eau, en pour cent. */
function landShare(heights) {
  let [land, all] = [0, 0];
  for (let row = 0; row < ROWS; row++) {
    const area = Math.cos(rad(90 - (row + 0.5) * 0.1));
    let dry = 0;
    for (let col = 0; col < COLUMNS; col++)
      if (heights[row * COLUMNS + col] >= 0) dry++;
    land += dry * area;
    all += COLUMNS * area;
  }
  return round((100 * land) / all, 1);
}

/** Le sol autour d'un lieu, par la médiane de vingt-cinq mailles : grand fond, mer, terre, montagne. */
function groundAt(heights, [lat, lon]) {
  const row = Math.floor((90 - lat) * 10);
  const col = Math.floor((lon + 180) * 10);
  const near = [];
  for (let dr = -2; dr <= 2; dr++)
    for (let dc = -2; dc <= 2; dc++)
      near.push(
        heights[
          Math.min(ROWS - 1, Math.max(0, row + dr)) * COLUMNS +
            ((col + dc + COLUMNS) % COLUMNS)
        ]
      );
  const h = near.sort((a, b) => a - b)[12];
  return h < DEEP_METRES ? 'd' : h < 0 ? 's' : h < MOUNTAIN_METRES ? 'l' : 'm';
}

/** Chaque grille à son tour, sans les garder toutes en mémoire. */
async function* reliefs(path) {
  const script = join(ROOT, 'scripts/ancient-earth-relief.py');
  const child = spawn(PYTHON, ['-I', script, path, ...AGES.map(String)], {
    stdio: ['ignore', 'pipe', 'inherit'],
  });
  const size = COLUMNS * ROWS * 2;
  let parts = [];
  let held = 0;
  for await (const chunk of child.stdout) {
    parts.push(chunk);
    held += chunk.length;
    while (held >= size) {
      const all = Buffer.concat(parts);
      const own = new Uint8Array(size);
      own.set(all.subarray(0, size));
      yield new Int16Array(own.buffer);
      parts = [all.subarray(size)];
      held -= size;
    }
  }
}

// ── Plaques d'aujourd'hui ──────────────────────────────────────────────────

function readEdges(json) {
  const lines = [];
  for (const { properties: p } of json.features) {
    const kind = KINDS[p.STEPCLASS] ?? fail(`genre inconnu ${p.STEPCLASS}`);
    const pair = p.PLATEBOUND;
    const from = [round(p.STARTLAT, 2), round(p.STARTLONG, 2)];
    const to = [round(p.FINALLAT, 2), round(p.FINALLONG, 2)];
    const last = lines.at(-1);
    const end = last?.at.at(-1);
    if (
      last?.kind === kind &&
      last.pair === pair &&
      end[0] === from[0] &&
      end[1] === from[1]
    ) {
      last.at.push(to);
      last.speeds.push(p.VELOCITYLE);
    } else lines.push({ kind, pair, speeds: [p.VELOCITYLE], at: [from, to] });
  }
  return lines.map(({ kind, pair, speeds, at }) => ({
    kind,
    pair,
    mm: speeds.map((v) => Math.round(v)),
    at: at.flat(),
  }));
}

async function witness(cities, total) {
  const known = WITNESS.cities.map(
    (name) => cities.find((c) => c.name === name) ?? fail(`pas de ${name}`)
  );
  const path = join(CACHE, 'witness.json');
  let answers = null;
  if (!refresh && existsSync(path))
    answers = JSON.parse(await readFile(path, 'utf8'));
  if (!answers) {
    answers = {};
    for (const age of WITNESS.ages) {
      const points = known.map(({ lat, lon }) => `${lon},${lat}`).join(',');
      const response = await fetch(
        `${GWS}?points=${points}&time=${age}&model=PALEOMAP&fc&return_null_points`,
        { headers: HEADERS, signal: AbortSignal.timeout(60_000) }
      );
      if (!response.ok) fail(`HTTP ${response.status} GPlates`);
      answers[age] = (await response.json()).features.map(
        ({ geometry, properties }) => ({
          at: geometry?.coordinates ?? null,
          plate: properties.pid,
        })
      );
      await sleep(1000);
    }
    await writeFile(path, JSON.stringify(answers));
  }
  let worst = 0;
  const kept = [];
  for (const age of WITNESS.ages)
    known.forEach((city, i) => {
      const { at, plate } = answers[age][i];
      if (plate !== city.plate)
        fail(`${city.name} : plaque ${city.plate}, GPlates dit ${plate}`);
      if (!at) return;
      const q = total(city.plate, age);
      const mine = carry(q, [city.lat, city.lon]);
      const [a, b] = [mine, [at[1], at[0]]].map(([la, lo]) => [
        Math.cos(rad(la)) * Math.cos(rad(lo)),
        Math.cos(rad(la)) * Math.sin(rad(lo)),
        Math.sin(rad(la)),
      ]);
      const gap = deg(Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]));
      worst = Math.max(worst, gap);
      if (gap > WITNESS.tolerance)
        fail(
          `${city.name} à ${age} : ${mine.map((v) => v.toFixed(2))}, GPlates ${at}`
        );
      kept.push({
        city: city.name,
        age,
        lat: round(at[1], 2),
        lon: round(at[0], 2),
      });
    });
  console.log(
    `GPlates confirme ${kept.length} lieux, écart le plus grand ${worst.toFixed(3)}°`
  );
  return kept;
}

async function main() {
  const [dem, rot, poly, steps] = await Promise.all(
    Object.keys(SOURCES).map(source)
  );
  const total = readRotations(unzip(rot, 'Rotations/PALEOMAP_PlateModel.rot'));
  const pieces = readPieces(
    unzip(poly, 'StaticPolygons/PALEOMAP_PlatePolygons.gpml')
  );
  const periods = readPeriods(
    unzip(dem, '*/PaleoAtlasTimeIntervalsv22b copy.csv')
  );
  const pieceOf = (at) =>
    pieces
      .filter(({ ring }) => holds(ring, at))
      .sort((a, b) => b.born - a.born)[0];

  const names = JSON.parse(
    await readFile(join(ROOT, 'public/assets/earth-names/earth.json'), 'utf8')
  );
  const cities = [];
  for (const { name, kind, lat, lon, minZoom, names: others } of names) {
    if (kind !== 'populated place' && !kind.includes('capital')) continue;
    if (minZoom > CITY_ZOOM) continue;
    const piece = pieceOf([lat, lon]);
    if (!piece) {
      console.log(`sans morceau de croûte : ${name}`);
      continue;
    }
    cities.push({
      name,
      names: others,
      lat: round(lat, 2),
      lon: round(lon, 2),
      plate: piece.plate,
      born: piece.born,
      ground: '',
    });
  }
  const lands = Object.entries(LANDS).map(([id, [lat, lon, known]]) => {
    const plate = known ?? pieceOf([lat, lon])?.plate;
    return { id, lat, lon, plate: plate ?? fail(`pas de morceau pour ${id}`) };
  });
  const witnesses = await witness(cities, total);

  const plates = {};
  for (const { plate } of [...cities, ...lands]) {
    if (plates[plate]) continue;
    const packed = new Int16Array(AGES.length * 4);
    AGES.forEach((age, i) => {
      const q = total(plate, age);
      // Un quaternion nul : le modèle ne sait pas où est ce morceau à cet âge.
      q?.forEach((v, c) => (packed[i * 4 + c] = Math.round(v * 32_767)));
    });
    plates[plate] = Buffer.from(packed.buffer).toString('base64');
  }

  await mkdir(join(OUT, 'maps'), { recursive: true });
  const land = [];
  const mirror = { deep: 0, all: 0 };
  let bytes = 0;
  let index = 0;
  let same = true;
  const put = async (path, data) => {
    const was = existsSync(path) ? await readFile(path) : null;
    if (was?.equals(Buffer.from(data))) return;
    same = false;
    if (!check) await writeFile(path, data);
  };
  for await (const heights of reliefs(dem)) {
    const age = AGES[index++];
    land.push(landShare(heights));
    for (const city of cities) {
      const q = total(city.plate, age);
      if (age > city.born || !q) {
        city.ground += '-';
        continue;
      }
      const [lat, lon] = carry(q, [city.lat, city.lon]);
      city.ground += groundAt(heights, [lat, lon]);
      mirror.all++;
      if (groundAt(heights, [lat, -lon]) === 'd') mirror.deep++;
    }
    const image = await paint(heights);
    bytes += image.length;
    await put(join(OUT, 'maps', `${String(age).padStart(3, '0')}.webp`), image);
    process.stdout.write(`\r${age} Ma  ${(bytes / 1e6).toFixed(1)} Mo   `);
  }
  console.log('');
  if (index !== AGES.length) fail(`${index} cartes lues sur ${AGES.length}`);

  const now = cities.filter(({ ground }) => 'lm'.includes(ground[0])).length;
  const letters = cities
    .map((c) => c.ground)
    .join('')
    .replaceAll('-', '');
  const deep = letters.replace(/[^d]/g, '').length / letters.length;
  const mirrored = mirror.deep / mirror.all;
  console.log(
    `${cities.length} villes, ${now} sur la terre ferme aujourd'hui ; aux grands fonds : ${(100 * deep).toFixed(1)} %, en miroir ${(100 * mirrored).toFixed(1)} %`
  );
  if (now / cities.length < 0.9)
    fail("trop de villes dans l'eau sur la carte d'aujourd'hui");
  if (deep > 0.08 || mirrored < 4 * deep)
    fail('les villes ne suivent pas les continents des cartes');

  const readOn = (await stat(dem)).mtime.toISOString().slice(0, 10);
  const ancient = {
    readOn,
    step: STEP,
    periods,
    land,
    plates,
    lands,
    cities,
    witnesses,
  };
  await put(join(OUT, 'ancient.json'), JSON.stringify(ancient));
  const edges = readEdges(JSON.parse(await readFile(steps, 'utf8')));
  await put(
    join(OUT, 'plates.json'),
    JSON.stringify({
      readOn: (await stat(steps)).mtime.toISOString().slice(0, 10),
      edges,
    })
  );
  const seal = createHash('sha256')
    .update(JSON.stringify(ancient))
    .digest('hex');
  console.log(
    `${edges.length} bords de plaques ; ${seal.slice(0, 12)} ; ${same ? 'inchangé' : check ? 'DIFFÉRENT' : 'écrit'}`
  );
  if (check && !same) process.exitCode = 1;
}

await main();
