/* global AbortSignal, Buffer, console, fetch, process, setTimeout */
/**
 * UNE BOUTEILLE À LA MER (lot 77) : `pnpm drift:generate` → `public/assets/drift/`.
 *
 * Les bouées dérivantes de la NOAA (Global Drifter Program, CC BY 4.0), une position tous les cinq jours depuis 1979. Livré : dans chaque case d'un
 * degré, douze BONDS de dix jours réellement faits par des bouées passées là (`hops.webp` : douze cartes vers l'est, douze vers le nord, puis la
 * part des bouées échouées dans les dix jours), et les terres avec leur pays par quart de degré (`lands.webp`, Natural Earth, domaine public).
 * L'application enchaîne ces bonds (`core/drift`).
 *
 * Une bouée traîne d'abord une ancre flottante à 15 m de fond ; quand elle l'a perdue, elle dérive en surface, comme une bouteille : ces bonds-là
 * passent d'abord.
 *
 * Témoins : Gibraltar ouvert et Panama fermé, le Gulf Stream vers le nord-est, les phrases racontées cherchées dans leur page ; les voyages
 * connus sont refaits par `core/drift.test.ts`.
 *
 * Cache : `.cache/drifters/` (une année par fichier, 90 Mo). `--refresh` relit tout (un quart d'heure), `--check` compare sans écrire.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/drifters');
const OUT = join(ROOT, 'public/assets/drift');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');
const headers = { 'User-Agent': 'small-body-catalogue/1.0' };

const SERVER =
  'https://erddap.aoml.noaa.gov/gdp/erddap/tabledap/drifter_6hour_qc';
const COASTS =
  'https://raw.githubusercontent.com/nvkelso/natural-earth-vector/v5.1.2/geojson/ne_50m_admin_0_countries.geojson';
const PAGES = {
  florida: {
    url: 'https://wsvn.com/news/local/2015-message-in-a-bottle-written-by-palmetto-bay-girl-reaches-france/',
    words: [
      'crossing the pond via the Gulf Stream before washing up on a beach in Normandy, France',
      'two years later',
    ],
  },
  ducks: {
    url: 'https://en.wikipedia.org/wiki/Friendly_Floatees_spill',
    words: ['28,800', 'near Sitka, Alaska on 16 November 1992'],
  },
  paula: {
    url: 'https://visit.museum.wa.gov.au/learn/news-stories/132-year-old-message-bottle-found-on-wa-beach',
    words: [
      'dated 12 June 1886',
      'nearly 132 years after it was tossed overboard in the Indian Ocean, 950km from the coast',
    ],
  },
  patch: {
    url: 'https://marinedebris.noaa.gov/discover-marine-debris/garbage-patches',
    words: ['big whirlpools that pull objects in', 'five gyres in the ocean'],
  },
};
const PLACES = [
  { id: 'florida', lat: 25.7, lon: -79.6 },
  { id: 'ducks', lat: 44.7, lon: 178.1 },
  { id: 'paula', lat: -32.817, lon: 105.417 },
  { id: 'patch', lat: 33, lon: -142 },
];
const FIRST = 1979;
const COLUMNS = 360;
const ROWS = 180;
/** Les bonds gardés par case. */
const KEPT = 12;
/** Un octet par bond : une racine, pour tenir de 1 à 1 500 km. */
const REACH_KM = 1500;
const KM_PER_DEGREE = 111.195;
const STEP_MS = 5 * 86_400_000;
/** Des côtes lointaines que Natural Earth range sous leur pays : leur code à elles, et leur cadre (sud, nord, ouest, est). */
const OVERSEAS = [
  ['GF', 2, 6, -55, -51],
  ['MQ', 14.2, 15, -61.4, -60.6],
  ['GP', 15.7, 16.7, -62, -60.9],
  ['RE', -21.6, -20.7, 55, 56],
  ['YT', -13.2, -12.5, 44.9, 45.4],
  ['IC', 27, 30, -19, -13],
  ['SJ', 70, 82, -10, 35],
];
const OWNERS = { IC: 'ES', SJ: 'NO' };
/** Les terres : des mailles d'un quart de degré, terre dès que la moitié l'est. */
const LAND_PER_DEGREE = 4;
const FINE = 4;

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
  return readFileSync(file, 'utf8');
}
const query = (text) =>
  `${SERVER}.csvp?${encodeURIComponent(text).replace(/%(3D|26|2C)/g, (_, code) => String.fromCharCode(parseInt(code, 16)))}`;

for (const [name, { url, words }] of Object.entries(PAGES)) {
  const text = (await cached(`${name}.html`, url))
    .replace(/<[^>]*>/g, '')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/\s+/g, ' ');
  for (const word of words)
    if (!text.includes(word)) throw new Error(`${name} : « ${word} » absent`);
}

// --- Les bouées : la fin de chacune, puis ses positions.
const ends = new Map();
for (const line of (
  await cached(
    'ends.csv',
    query('ID,typedeath,end_date,end_lat,end_lon,drogue_lost_date&distinct()')
  )
)
  .split('\n')
  .slice(1)) {
  const [id, death, date, lat, lon, lost] = line.split(',');
  if (!id) continue;
  const free = lost && lost !== 'NaN' ? Date.parse(lost) : NaN;
  ends.set(id, {
    aground: death === '1',
    at: Date.parse(date),
    lat: Number(lat),
    lon: Number(lon),
    // Vide : jamais perdue. 1970 : on ne sait pas.
    free: free > 0 ? free : Infinity,
  });
}
const tracks = new Map();
let last = '';
for (let year = FIRST; ; year++) {
  if (year > new Date().getUTCFullYear()) break;
  const text = await cached(
    `${year}.csv`,
    query(
      `ID,time,latitude,longitude&time>=${year}-01-01T00:00:00Z&time<${year + 1}-01-01T00:00:00Z&orderByClosest("ID,time/5days")`
    )
  ).catch((error) => {
    // L'année en cours n'est pas encore publiée.
    if (year >= new Date().getUTCFullYear() - 1) return null;
    throw error;
  });
  if (text === null) break;
  for (const line of text.split('\n').slice(1)) {
    const [id, time, lat, lon] = line.split(',');
    if (!lon) continue;
    const ms = Date.parse(time);
    const step = Math.round(ms / STEP_MS);
    // « Au plus près » : une position trop loin de son tour de cinq jours ne compte pas.
    if (Math.abs(ms - step * STEP_MS) > 21_600_000) continue;
    if (!tracks.has(id)) tracks.set(id, new Map());
    tracks.get(id).set(step, [Number(lat), Number(lon)]);
    if (time > last) last = time;
  }
}

const cells = COLUMNS * ROWS;
const cellOf = (lat, lon) =>
  Math.min(ROWS - 1, Math.floor(lat + 90)) * COLUMNS +
  ((Math.floor(lon + 180) + COLUMNS) % COLUMNS);
const turn = (degrees) => ((((degrees + 180) % 360) + 360) % 360) - 180;
/** Par case, les bonds [km vers l'est, km vers le nord] : en surface, puis avec l'ancre. */
const loose = Array.from({ length: cells }, () => []);
const held = Array.from({ length: cells }, () => []);
const started = new Uint32Array(cells);
const stranded = new Uint32Array(cells);
let hops = 0;
for (const [id, track] of tracks) {
  const end = ends.get(id);
  for (const [step, [lat, lon]] of track) {
    const cell = cellOf(lat, lon);
    const next = track.get(step + 2);
    if (!next) {
      const left = end ? end.at - step * STEP_MS : NaN;
      if (!(left >= 0 && left <= 2 * STEP_MS)) continue;
      if (end.aground) stranded[cell]++;
      if (end.aground) started[cell]++;
      continue;
    }
    started[cell]++;
    const east =
      turn(next[1] - lon) *
      KM_PER_DEGREE *
      Math.cos((((lat + next[0]) / 2) * Math.PI) / 180);
    const north = (next[0] - lat) * KM_PER_DEGREE;
    if (Math.hypot(east, north) > REACH_KM * 1.3) continue;
    hops++;
    (end && step * STEP_MS >= end.free ? loose : held)[cell].push([
      east,
      north,
    ]);
  }
}

/** Un tirage qui rend toujours la même chose. */
function seeded(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Les cases à moins de `reach` cases de celle-ci. */
function around(cell, reach) {
  const row = Math.floor(cell / COLUMNS);
  const column = cell % COLUMNS;
  const list = [];
  for (let r = row - reach; r <= row + reach; r++)
    for (let c = column - reach; c <= column + reach; c++)
      if (r >= 0 && r < ROWS)
        list.push(r * COLUMNS + ((c + COLUMNS) % COLUMNS));
  return list;
}
const gather = (lists, cell, reach) =>
  around(cell, reach).flatMap((i) => lists.flatMap((list) => list[i]));
const byte = (km) =>
  128 +
  Math.round(
    Math.sign(km) * Math.sqrt(Math.min(1, Math.abs(km) / REACH_KM)) * 127
  );
const frames = 2 * KEPT + 1;
const image = new Uint8Array(cells * frames);
let filled = 0;
let onlyHeld = 0;
for (let cell = 0; cell < cells; cell++) {
  let samples = loose[cell];
  if (samples.length < KEPT) samples = gather([loose], cell, 1);
  if (samples.length < KEPT) {
    samples = gather([loose, held], cell, 1);
    onlyHeld++;
  }
  if (samples.length < KEPT / 2) samples = gather([loose, held], cell, 2);
  if (samples.length < KEPT / 2) continue;
  filled++;
  // Douze tranches de même taille, un bond tiré dans chacune : la dispersion de toutes les bouées reste dans ces douze-là.
  const random = seeded(cell);
  const sorted = [...samples].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  for (let k = 0; k < KEPT; k++) {
    const at = Math.floor(((k + random()) / KEPT) * sorted.length);
    image[k * cells + cell] = byte(sorted[at][0]);
    image[(KEPT + k) * cells + cell] = byte(sorted[at][1]);
  }
  // La part échouée, lue autour de la case jusqu'à trente passages : une plage ne voit que quelques bouées. En millièmes, 255 au plus.
  let [all, lost] = [0, 0];
  for (let reach = 1; reach <= 3 && all < 30; reach++) {
    [all, lost] = [0, 0];
    for (const i of around(cell, reach)) {
      all += started[i];
      lost += stranded[i];
    }
  }
  image[2 * KEPT * cells + cell] = all
    ? Math.min(255, Math.round((1000 * lost) / all))
    : 0;
}

// --- Les terres et leur pays : le trait des côtes coupé par des lignes fines, puis ramené au quart de degré.
const world = JSON.parse(await cached('countries.geojson', COASTS));
const countries = [];
const landColumns = COLUMNS * LAND_PER_DEGREE;
const landRows = ROWS * LAND_PER_DEGREE;
const fineColumns = landColumns * FINE;
const fineRows = landRows * FINE;
const fine = new Uint8Array(fineColumns * fineRows);
for (const { properties, geometry } of world.features) {
  const code = [properties.ISO_A2_EH, properties.ISO_A2].find((value) =>
    /^[A-Z]{2}$/.test(value)
  );
  let index = 255;
  if (code) {
    if (!countries.includes(code)) countries.push(code);
    index = countries.indexOf(code) + 1;
  }
  const polygons =
    geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates;
  for (const rings of polygons) {
    const lats = rings[0].map(([, lat]) => lat);
    const lons = rings[0].map(([lon]) => lon);
    const far = OVERSEAS.find(
      ([own, south, north, west, east]) =>
        code === (OWNERS[own] ?? 'FR') &&
        Math.min(...lats) > south &&
        Math.max(...lats) < north &&
        Math.min(...lons) > west &&
        Math.max(...lons) < east &&
        (own !== 'SJ' || Math.min(...lats) > 72 || Math.max(...lons) < 0)
    )?.[0];
    if (far && !countries.includes(far)) countries.push(far);
    const ink = far ? countries.indexOf(far) + 1 : index;
    const from = Math.max(
      0,
      Math.floor(((Math.min(...lats) + 90) * fineRows) / 180)
    );
    const to = Math.min(
      fineRows - 1,
      Math.ceil(((Math.max(...lats) + 90) * fineRows) / 180)
    );
    for (let r = from; r <= to; r++) {
      const lat = ((r + 0.5) * 180) / fineRows - 90;
      const cuts = [];
      for (const ring of rings)
        for (let i = 1; i < ring.length; i++) {
          const [x0, y0] = ring[i - 1];
          const [x1, y1] = ring[i];
          if (y0 > lat !== y1 > lat)
            cuts.push(x0 + ((lat - y0) / (y1 - y0)) * (x1 - x0));
        }
      cuts.sort((a, b) => a - b);
      for (let i = 0; i + 1 < cuts.length; i += 2)
        for (
          let c = Math.ceil(((cuts[i] + 180) * fineColumns) / 360 - 0.5);
          c < ((cuts[i + 1] + 180) * fineColumns) / 360 - 0.5;
          c++
        )
          fine[r * fineColumns + ((c + fineColumns) % fineColumns)] = ink;
    }
  }
}
if (countries.length > 250) throw new Error('trop de pays pour un octet');
const lands = new Uint8Array(landColumns * landRows);
for (let r = 0; r < landRows; r++)
  for (let c = 0; c < landColumns; c++) {
    const counts = new Map();
    for (let y = 0; y < FINE; y++)
      for (let x = 0; x < FINE; x++) {
        const value = fine[(r * FINE + y) * fineColumns + c * FINE + x];
        if (value) counts.set(value, (counts.get(value) ?? 0) + 1);
      }
    const all = [...counts.values()].reduce((sum, n) => sum + n, 0);
    if (all * 2 >= FINE * FINE)
      lands[r * landColumns + c] = [...counts].sort(
        (a, b) => b[1] - a[1]
      )[0][0];
  }

const landAt = (lat, lon) =>
  lands[
    Math.floor((lat + 90) * LAND_PER_DEGREE) * landColumns +
      Math.floor((lon + 180) * LAND_PER_DEGREE)
  ];
// Témoins : deux portes et une ville.
if (landAt(35.95, -5.6)) throw new Error('Gibraltar est fermé');
for (const [lat, lon] of [
  [9.1, -79.6],
  [48.8, 2.3],
  [-25, 135],
])
  if (!landAt(lat, lon)) throw new Error(`de l'eau en ${lat}, ${lon}`);
if (landAt(28.3, -16.6) !== countries.indexOf('IC') + 1)
  throw new Error('les Canaries ne sont pas à leur nom');
if (landAt(0, -30) || landAt(48.8, 2.3) !== countries.indexOf('FR') + 1)
  throw new Error('terres mal rangées');
const mean = (lat, lon, axis) => {
  const cell = cellOf(lat, lon);
  let sum = 0;
  for (let k = 0; k < KEPT; k++)
    sum += image[(axis * KEPT + k) * cells + cell] - 128;
  return sum / KEPT;
};
// Le Gulf Stream file vers le nord devant la Floride, vers l'est au large de la Nouvelle-Angleterre ; le courant des Aiguilles, vers le sud-ouest.
if (!(mean(28.5, -79.5, 1) > 50)) throw new Error('Floride : pas vers le nord');
if (!(mean(38.5, -68.5, 0) > 20))
  throw new Error('Gulf Stream : pas vers l’est');
if (!(mean(-32.5, 29.5, 0) < 0 && mean(-32.5, 29.5, 1) < 0))
  throw new Error('Aiguilles : pas vers le sud-ouest');

const grey = (bytes, width, height) =>
  sharp(Buffer.from(bytes), { raw: { width, height, channels: 1 } })
    .webp({ lossless: true, effort: 6 })
    .toBuffer();
const meanOf = (bytes) =>
  Number(
    (bytes.reduce((sum, value) => sum + value, 0) / bytes.length).toFixed(3)
  );
const files = {
  'hops.webp': await grey(image, COLUMNS, ROWS * frames),
  'lands.webp': await grey(lands, landColumns, landRows),
};
files['index.json'] = Buffer.from(
  `${JSON.stringify({
    retrieved: readFileSync(stamp, 'utf8'),
    source: 'https://doi.org/10.25921/7ntx-z961',
    first: FIRST,
    last: last.slice(0, 10),
    buoys: tracks.size,
    hops: {
      columns: COLUMNS,
      rows: ROWS,
      count: frames,
      mean: meanOf(image),
      kept: KEPT,
      reachKm: REACH_KM,
      days: (2 * STEP_MS) / 86_400_000,
      measured: hops,
    },
    lands: {
      columns: landColumns,
      rows: landRows,
      count: 1,
      mean: meanOf(lands),
    },
    countries,
    places: PLACES.map((place) => ({ ...place, page: PAGES[place.id].url })),
  })}\n`
);
mkdirSync(OUT, { recursive: true });
for (const [name, content] of Object.entries(files)) {
  const file = join(OUT, name);
  if (check) {
    if (!existsSync(file) || !readFileSync(file).equals(content))
      throw new Error(`${name} a changé : relancer drift:generate`);
  } else writeFileSync(file, content);
  console.log(`${name} : ${content.length} o`);
}
console.log(
  `${tracks.size} bouées jusqu'au ${last.slice(0, 10)}, ${hops} bonds ; ${filled} cases, ${onlyHeld} cases sans assez de bonds en surface ; ${stranded.reduce((a, b) => a + b, 0)} échouages ; ${countries.length} pays`
);
