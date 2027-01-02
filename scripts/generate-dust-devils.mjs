/**
 * LES TOURBILLONS DE POUSSIÈRE DE MARS (lot 72) : `pnpm dustdevils:generate` → `public/assets/dust-devils/index.json`.
 *
 * Deux lectures de l'article de Bickel et al. 2025 (Science Advances, CC BY) :
 *  - la carte de sa figure 1C, où chaque tourbillon vu d'orbite de 2004 à 2024 est un rond à la couleur de sa saison : les ronds sont retrouvés
 *    un à un sur l'image, du dessus vers le dessous. Là où des centaines se recouvrent (Amazonis), seuls ceux du dessus se lisent ; la part
 *    de cette plaine vient de l'histogramme imprimé au-dessus de la carte ;
 *  - neuf tourbillons rapides de ses figures S10 à S12, avec leur date, leur heure, leur lieu, leur vitesse, et leur direction lue sur la flèche.
 * La table de l'article est derrière une page qui refuse les robots : elle n'est pas lue.
 * Cinq autres, vus de près, viennent de pages de la NASA et de Murdoch et al. 2022, dont les phrases sont cherchées.
 *
 * Témoins : la saison calculée à la date imprimée doit être celle qui est imprimée ; les étoiles de la carte doivent tomber sur les engins posés ;
 * l'heure et la saison de deux images HiRISE doivent être celles du PDS.
 *
 * Cache : `.cache/dust-devils/`. `--refresh` relit tout, `--check` compare au fichier livré sans l'écrire.
 */
/* global process, console, fetch, AbortSignal, Buffer */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/dust-devils');
const OUT = join(ROOT, 'public/assets/dust-devils/index.json');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');
const AGENT = 'small-body-catalogue/1.0';

const SOURCES = {
  paper: {
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12506970/',
    from: 'https://www.ncbi.nlm.nih.gov/research/bionlp/RESTful/pmcoa.cgi/BioC_json/PMC12506970/unicode',
    words: [
      '384 (expert-verified) dust devils in CaSSIS images',
      '655 in HRSC images',
      '67% of all detections are located in the north',
      'as fast as ~44 m/s',
      'in the morning at ~8 a.m. and the last in the late afternoon at ~5 p.m.',
      'between ~11 a.m. and ~2 p.m.',
      'between ~50° and ~60°S (southern summer)',
      'with a mean diameter of 82 m',
      'a factor of ~2.5',
      '15 m/s, which is the peak velocity recorded for dust devils on Earth',
      'N-Sp, northern spring; N-Su, northern summer; S-Sp, southern spring; S-Su, southern summer',
    ],
  },
  sound: {
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9747922/',
    from: 'https://www.ncbi.nlm.nih.gov/research/bionlp/RESTful/pmcoa.cgi/BioC_json/PMC9747922/unicode',
    words: [
      'around 25 m large, at least 118 m tall, and passed directly over the rover',
      '11:02 local true solar time (LTST) on September 27, 2021',
      'From 164.3 +/−1.4°',
      '5.3 +/− 0.3 m s−1',
      '0.0149 kg/m3',
    ],
  },
  first: {
    url: 'https://science.nasa.gov/photojournal/nasas-perseverance-records-a-martian-dust-devil/',
    words: ['the first time any such recording has been made'],
  },
  birth: {
    url: 'https://svs.gsfc.nasa.gov/11265',
    words: [
      'Like dust devils on Earth, Martian dust devils spontaneously form when heated air rises from the surface',
    ],
  },
  giant: {
    url: 'https://science.nasa.gov/photojournal/mars-whirling-dust-devil/',
    words: ['roughly 12 miles (20 kilometers) high', 'March 14, 2012'],
  },
  serpent: {
    url: 'https://science.nasa.gov/photojournal/the-serpent-dust-devil-of-mars/',
    words: [
      'more than half a mile (800 meters) in height',
      'about 30 yards or meters in diameter',
      'Feb. 16, 2012, at 35.8 degrees north latitude, 207 degrees east longitude',
    ],
  },
  ridge: {
    url: 'https://science.nasa.gov/photojournal/martian-whirlwind-takes-the-thorofare/',
    words: [
      'about 2.5 miles (4 kilometers) away',
      'moving east to west at a clip of about 12 mph (19 kph)',
      'about 200 feet (60 meters)',
      'full height at about 1.2 miles (2 kilometers)',
      'Aug. 30, 2023, the 899th Martian day',
    ],
  },
  pair: {
    url: 'https://science.nasa.gov/photojournal/perserverance-captures-crater-rim-dust-devil-eating-its-own/',
    words: [
      'from about 0.6 miles (1 kilometer) away',
      '210 feet (65 meters) wide, at least 1,300 feet (400 meters) tall',
      '1 meter per second) to the west-northwest',
      'roughly 16 feet (5 meters) wide',
      'Jan. 25, 2025, the 1,398th day',
    ],
  },
};
const PDF =
  'https://pmc-oa-opendata.s3.amazonaws.com/PMC12506970.1/PMC12506970.1.pdf';
const MOLA =
  'https://pds-geosciences.wustl.edu/mgs/urn-nasa-pds-mgs_mola_topography_derived/meg128/';
const PDS = (id) =>
  `https://oderest.rsl.wustl.edu/live2/?query=product&results=m&output=JSON&target=mars&ihid=MRO&iid=HIRISE&pt=RDRV11&productid=${id}_RED`;

/** Les figures S10 à S12 : la date et les nombres imprimés, l'azimut lu sur la flèche (0 au nord, 90 à l'est, à 5° près). */
const WINDS = [
  ['2007-05-25', -32, 93, 13.9, 245, 25, 47],
  ['2010-08-14', -27, -82, 15.6, 133, 23, 56],
  ['2010-09-14', -39, -21, 14.5, 148, 22, 75],
  ['2010-10-12', -33, 33, 13.4, 163, 22, 114],
  ['2019-02-28', 37, -129, 9.2, 349, 39, 327],
  ['2019-11-11', 12, -45, 14.6, 105, 26, 240],
  ['2020-08-15', -44, 21, 14.6, 259, 44, 269],
  ['2020-09-29', -44, 105, 13.5, 287, 21, 107],
  ['2021-11-13', 34, -117, 12.1, 127, 25, 130],
];

const RAD = Math.PI / 180;
const turn = (deg) => ((deg % 360) + 360) % 360;
/** Plus court écart entre deux angles, en degrés. */
const apart = (a, b) => Math.abs(turn(a - b + 180) - 180);

/** La saison de Mars (longitude solaire) et l'heure solaire vraie à une longitude est : Allison et McEwen 2000, l'horloge de la NASA. */
function marsClock(ms, lonEast) {
  const jd = ms / 86_400_000 + 2_440_587.5 + 69.184 / 86_400;
  const dt = jd - 2_451_545;
  const m = (19.3871 + 0.52402073 * dt) * RAD;
  const mean = 270.3871 + 0.524038496 * dt;
  const pulls = [
    [0.0071, 2.2353, 49.409],
    [0.0057, 2.7543, 168.173],
    [0.0039, 1.1177, 191.837],
    [0.0037, 15.7866, 21.736],
    [0.0021, 2.1354, 15.704],
    [0.002, 2.4694, 95.528],
    [0.0018, 32.8493, 49.095],
  ].reduce(
    (sum, [a, t, p]) => sum + a * Math.cos(((0.985626 * dt) / t + p) * RAD),
    0
  );
  const centre =
    (10.691 + 3e-7 * dt) * Math.sin(m) +
    0.623 * Math.sin(2 * m) +
    0.05 * Math.sin(3 * m) +
    0.005 * Math.sin(4 * m) +
    0.0005 * Math.sin(5 * m) +
    pulls;
  const ls = turn(mean + centre);
  const equation =
    2.861 * Math.sin(2 * ls * RAD) -
    0.071 * Math.sin(4 * ls * RAD) +
    0.002 * Math.sin(6 * ls * RAD) -
    centre;
  const prime =
    24 * ((jd - 2_451_549.5) / 1.0274912517 + 44_796 - 0.0009626) +
    lonEast / 15 +
    equation / 15;
  return { ls, hour: ((prime % 24) + 24) % 24 };
}
/** L'instant où il est cette heure-là à cette longitude, au plus près de midi UTC du jour imprimé. */
function instantOf(day, lonEast, hour) {
  let ms = Date.parse(`${day}T12:00:00Z`);
  for (let i = 0; i < 4; i++) {
    const late = ((((hour - marsClock(ms, lonEast).hour) % 24) + 36) % 24) - 12;
    ms += late * 3_600_000 * 1.0274912517;
  }
  return ms;
}

mkdirSync(CACHE, { recursive: true });
async function cached(name, url, range = null, tries = 3) {
  const file = join(CACHE, name);
  if (!refresh && existsSync(file)) return readFileSync(file);
  for (let i = 1; ; i++) {
    try {
      const answer = await fetch(url, {
        headers: {
          'user-agent': AGENT,
          ...(range ? { range: `bytes=${range.join('-')}` } : {}),
        },
        signal: AbortSignal.timeout(120_000),
      });
      if (answer.status !== (range ? 206 : 200))
        throw new Error(`HTTP ${answer.status}`);
      const body = Buffer.from(await answer.arrayBuffer());
      writeFileSync(file, body);
      return body;
    } catch (error) {
      if (i === tries)
        throw new Error(`${url} : ${error.message}`, { cause: error });
    }
  }
}
const stampFile = join(CACHE, 'retrieved.txt');
if (refresh || !existsSync(stampFile))
  writeFileSync(stampFile, new Date().toISOString().slice(0, 10));
const retrieved = readFileSync(stampFile, 'utf8').trim();

for (const [name, { url, from, words }] of Object.entries(SOURCES)) {
  const raw = (await cached(`${name}.txt`, from ?? url)).toString('utf8');
  const text = (
    from
      ? JSON.parse(raw)[0]
          .documents[0].passages.map((p) => p.text)
          .join(' ')
      : raw.replace(/<[^>]*>/g, ' ').replace(/&nbsp;/g, ' ')
  ).replace(/\s+/g, ' ');
  for (const phrase of words)
    if (!text.includes(phrase))
      throw new Error(`${name} : « ${phrase} » n'est plus dans la page.`);
}

// --- deux images HiRISE : leur heure au PDS, et l'horloge mise à l'épreuve.
const exact = {};
for (const [name, id] of [
  ['giant', 'ESP_026394_2160'],
  ['serpent', 'ESP_026051_2160'],
]) {
  const { Products } = JSON.parse(
    (await cached(`${id}.json`, PDS(id))).toString('utf8')
  ).ODEResults;
  const seen = [Products.Product].flat()[0];
  const ms = Date.parse(`${seen.UTC_start_time}Z`);
  const lat = Number(seen.Center_latitude);
  const lon = Number(seen.Center_longitude);
  const { ls, hour } = marsClock(ms, lon);
  const tilt = Math.asin(Math.sin(25.19 * RAD) * Math.sin(ls * RAD));
  const sun =
    Math.acos(
      Math.sin(lat * RAD) * Math.sin(tilt) +
        Math.cos(lat * RAD) * Math.cos(tilt) * Math.cos((hour - 12) * 15 * RAD)
    ) / RAD;
  const drift = apart(ls, Number(seen.Solar_longitude));
  const slant = Math.abs(sun - Number(seen.Incidence_angle));
  console.log(
    `${id} : ${hour.toFixed(2)} h ; saison à ${drift.toFixed(2)}°, Soleil à ${slant.toFixed(2)}° de ce que dit le PDS`
  );
  if (drift > 0.1 || slant > 1) throw new Error(`${id} : horloge fausse.`);
  exact[name] = { lat, lon, ms, hour };
}

// --- la carte : l'image de la figure 1, sortie du PDF.
const pdf = await cached('article.pdf', PDF);
const image = (() => {
  const text = pdf.toString('latin1');
  const head =
    /\/Width 3900\b[^>]*?>>\s*stream\r?\n|\/Height 4298\b[^>]*?>>\s*stream\r?\n/.exec(
      text
    );
  if (!head) throw new Error('La figure 1 n’est plus dans le PDF.');
  const from = head.index + head[0].length;
  return pdf.subarray(from, text.indexOf('endstream', from));
})();
const { data, info } = await sharp(image)
  .raw()
  .toBuffer({ resolveWithObject: true });
const W = info.width;
const C = info.channels;
if (W !== 3900 || info.height !== 4298)
  throw new Error(`Figure 1 : ${W} × ${info.height} au lieu de 3900 × 4298.`);
/** Le milieu des traits du cadre : 180° O, 180° E, 90° N, 90° S. */
const [LEFT, RIGHT, TOP, BOTTOM] = [231.5, 3890.5, 2282, 4111];
const lonOf = (x) => ((x - LEFT) / (RIGHT - LEFT)) * 360 - 180;
const latOf = (y) => 90 - ((y - TOP) / (BOTTOM - TOP)) * 180;
const xOf = (lon) => ((turn(lon + 180) % 360) / 360) * (RIGHT - LEFT) + LEFT;
const yOf = (lat) => ((90 - lat) / 180) * (BOTTOM - TOP) + TOP;
const at = (x, y) => (y * W + x) * C;
const lightOf = (i) => data[i] + data[i + 1] + data[i + 2];

// Les étoiles blanches des engins posés : leur milieu doit tomber sur leur lieu.
const landers = JSON.parse(
  readFileSync(join(ROOT, 'src/config/landingSites.json'), 'utf8')
).bodies.mars;
let worst = 0;
for (const name of [
  'Phoenix',
  'Viking 2',
  'Zhurong',
  'Curiosity',
  'Perseverance',
]) {
  const { lat, lon } = landers.find((site) => site.name.startsWith(name));
  let [n, sx, sy] = [0, 0, 0];
  for (let y = Math.round(yOf(lat)) - 45; y <= yOf(lat) + 45; y++)
    for (let x = Math.round(xOf(lon)) - 45; x <= xOf(lon) + 45; x++)
      if (lightOf(at(x, y)) > 755) [n, sx, sy] = [n + 1, sx + x, sy + y];
  const off = Math.hypot(apart(lonOf(sx / n), lon), latOf(sy / n) - lat);
  worst = Math.max(worst, off);
  if (n < 800 || off > 1)
    throw new Error(`${name} : étoile à ${off.toFixed(2)}° (${n} points).`);
}
console.log(`Engins posés sur la carte : à ${worst.toFixed(2)}° près au pire`);

/** Les couleurs de la légende : printemps du nord, été du nord, printemps du sud, été du sud. */
const INKS = [
  [50, 24, 63],
  [147, 165, 205],
  [235, 238, 243],
  [235, 100, 132],
];
const kind = new Uint8Array(W * info.height).fill(255);
for (let i = TOP * W; i < BOTTOM * W; i++) {
  const o = i * C;
  INKS.forEach(([r, g, b], n) => {
    const far = Math.hypot(data[o] - r, data[o + 1] - g, data[o + 2] - b);
    if (far < (n === 0 ? 24 : 36)) kind[i] = n;
  });
}
const covered = new Uint8Array(kind.length);
const inside = [];
const ring = [];
const SECTORS = 24;
for (let y = -18; y <= 18; y++)
  for (let x = -18; x <= 18; x++) {
    const r = Math.hypot(x, y);
    if (r <= 11.5) inside.push(y * W + x);
    else if (r >= 14 && r <= 16.5)
      ring.push([
        y * W + x,
        Math.floor(((Math.atan2(y, x) / Math.PI + 1) / 2) * SECTORS) % SECTORS,
      ]);
  }
/** Un rond centré là : son dedans d'une seule couleur, son contour noir, sur ce que les ronds déjà lus laissent voir. */
function discAt(x, y, share) {
  const o = y * W + x;
  const votes = [0, 0, 0, 0];
  let open = 0;
  for (const d of inside) {
    if (covered[o + d]) continue;
    open++;
    if (kind[o + d] < 4) votes[kind[o + d]]++;
  }
  if (open < inside.length * share || open < 8) return null;
  const season = votes.indexOf(Math.max(...votes));
  const fill = votes[season] / open;
  if (fill < 0.84) return null;
  const black = new Uint8Array(SECTORS);
  const all = new Uint8Array(SECTORS);
  for (const [d, sector] of ring) {
    if (covered[o + d]) continue;
    all[sector]++;
    if (lightOf((o + d) * C) < (season === 0 ? 90 : 170)) black[sector]++;
  }
  let seen = 0;
  let drawn = 0;
  for (let s = 0; s < SECTORS; s++)
    if (all[s] >= 3) {
      seen++;
      if (black[s] / all[s] > 0.33) drawn++;
    }
  if (drawn < (share > 0.95 ? 21 : 6) || drawn / seen < 0.87) return null;
  const score =
    fill + drawn / seen + (2 * open) / inside.length + drawn / SECTORS;
  return { x, y, season, score };
}
const marks = [];
function keep(found, gap) {
  found.sort((a, b) => b.score - a.score);
  const fresh = [];
  const near = (list, { x, y }, d) =>
    list.some((m) => Math.hypot(m.x - x, m.y - y) < d);
  for (const best of found) {
    if (near(fresh, best, gap) || near(marks, best, 3.5)) continue;
    const same = found.filter(
      (f) =>
        Math.hypot(f.x - best.x, f.y - best.y) < 3.5 &&
        f.season === best.season &&
        f.score > best.score - 0.08
    );
    const mean = (key) => same.reduce((s, f) => s + f[key], 0) / same.length;
    fresh.push({ x: mean('x'), y: mean('y'), season: best.season });
  }
  for (const mark of fresh) {
    marks.push(mark);
    for (let b = -17; b <= 17; b++)
      for (let a = -17; a <= 17; a++)
        if (Math.hypot(a, b) <= 17.5)
          covered[(Math.round(mark.y) + b) * W + Math.round(mark.x) + a] = 1;
  }
  return fresh.length;
}
const bounds = (x, y) => x >= 233 && x < 3888 && y >= TOP + 4 && y < BOTTOM - 4;
const first = [];
for (let y = TOP + 4; y < BOTTOM - 4; y++)
  for (let x = 233; x < 3888; x++) {
    const disc = discAt(x, y, 1);
    if (disc) first.push(disc);
  }
const whole = keep(first, 9);
// Puis ceux que d'autres cachent en partie, couche après couche.
for (const share of [0.6, 0.35, 0.1])
  for (let found = 1; found > 0;) {
    const tried = new Set();
    const more = [];
    for (const { x: cx, y: cy } of marks)
      for (let b = -34; b <= 34; b++)
        for (let a = -34; a <= 34; a++) {
          const x = Math.round(cx) + a;
          const y = Math.round(cy) + b;
          if (!bounds(x, y) || tried.has(y * W + x)) continue;
          tried.add(y * W + x);
          const disc = discAt(x, y, share);
          if (disc) more.push(disc);
        }
    found = keep(more, 20);
  }
console.log(`${marks.length} ronds lus, dont ${whole} entiers`);
if (marks.length < 340 || marks.length > 420)
  throw new Error(`${marks.length} ronds : la lecture a changé.`);

// La part d'Amazonis, dans l'histogramme imprimé au-dessus de la carte (les étiquettes des longitudes le traversent : on cherche sous elles d'abord).
const heights = [];
for (let x = 236; x < 3886; x++) {
  const dark = (y) => lightOf(at(x, y)) < 200;
  let y = 2236;
  while (y < 2276 && !dark(y)) y++;
  if (y >= 2276) {
    y = 1940;
    while (y < 2170 && !dark(y)) y++;
    if (y >= 2170) y = 2279;
  }
  heights.push([lonOf(x), 2279 - y]);
}
const sum = (list) => list.reduce((total, [, h]) => total + h, 0);
const amazonis =
  sum(heights.filter(([lon]) => lon > -168 && lon < -144)) / sum(heights);
console.log(`Amazonis : ${(amazonis * 100).toFixed(0)} % de l'histogramme`);
if (amazonis < 0.28 || amazonis > 0.4)
  throw new Error('Histogramme illisible.');

// --- les tourbillons racontés.
const round = (n, digits) => Number(n.toFixed(digits));
const stamp = (ms) => `${new Date(ms).toISOString().slice(0, 16)}Z`;
const { routes } = JSON.parse(
  readFileSync(join(ROOT, 'public/assets/routes/mars.json'), 'utf8')
);
const perseverance = routes.find(({ name }) => name === 'Perseverance');
/** Où était le rover ce jour martien-là. */
const roverAt = (sol) => {
  let [lon, lat] = [perseverance.lon, perseverance.lat].map((v) =>
    Math.round(v * 1e6)
  );
  for (const [day, , ...steps] of perseverance.days) {
    if (day > sol) break;
    for (let i = 0; i < steps.length; i += 2) {
      lon += steps[i];
      lat += steps[i + 1];
    }
  }
  return { lat: lat / 1e6, lon: lon / 1e6 };
};
/** L'altitude du sol, mètres au-dessus de l'ellipsoïde que dessine Galaxy : un nombre de la grille de rayons de MOLA (128 par degré). */
async function groundM(id, { lat, lon }) {
  const east = turn(lon);
  const west = Math.floor(east / 90) * 90;
  const name = `megr44n${String(west).padStart(3, '0')}hb`;
  const label = (await cached(`${name}.lbl`, `${MOLA}${name}.lbl`)).toString(
    'latin1'
  );
  const value = (key) =>
    Number(new RegExp(`\\n\\s*${key}\\s*=\\s*(-?[\\d.]+)`).exec(label)?.[1]);
  if (
    !/SAMPLE_TYPE\s*=\s*MSB_INTEGER/.test(label) ||
    value('OFFSET') !== 3_396_000 ||
    value('MAXIMUM_LATITUDE') !== 44 ||
    value('WESTERNMOST_LONGITUDE') !== west
  )
    throw new Error(`${name} : étiquette inattendue`);
  const perDeg = value('MAP_RESOLUTION');
  const at =
    (Math.floor((44 - lat) * perDeg) * value('LINE_SAMPLES') +
      Math.floor((east - west) * perDeg)) *
    2;
  const raw = await cached(`relief-${id}.bin`, `${MOLA}${name}.img`, [
    at,
    at + 1,
  ]);
  const [a, , c] = JSON.parse(
    readFileSync(
      join(ROOT, 'public/assets/height-tiles/mars/manifest.json'),
      'utf8'
    )
  ).figure.radiiKm;
  const ellipsoid =
    1 / Math.hypot(Math.cos(lat * RAD) / a, Math.sin(lat * RAD) / c);
  return Math.round(3_396_000 + raw.readInt16BE(0) - ellipsoid * 1000);
}
const close = async (id, place, day, hour, facts) => ({
  id,
  lat: round(place.lat, 4),
  lon: round(turn(place.lon + 180) - 180, 4),
  at: stamp(place.ms ?? instantOf(day, place.lon, hour ?? 13)),
  hour: hour === null ? null : round(hour, 2),
  groundM: await groundM(id, place),
  ...facts,
  page: SOURCES[id].url,
});
const told = [
  await close('giant', exact.giant, '2012-03-14', exact.giant.hour, {
    tallM: 20_000,
    sense: 'about',
  }),
  await close('serpent', exact.serpent, '2012-02-16', exact.serpent.hour, {
    // La mosaïque Viking (232 m) y arrête la descente vers 30 km : 800 m n'y font pas dix pixels.
    enlarged: true,
    tallM: 800,
    sense: 'over',
    wideM: 30,
  }),
  await close('ridge', roverAt(899), '2023-08-30', null, {
    tallM: 2000,
    sense: 'about',
    wideM: 60,
    ms: round(19 / 3.6, 1),
    toward: 270,
    awayKm: 4,
  }),
  await close('pair', roverAt(1398), '2025-01-25', null, {
    tallM: 400,
    sense: 'over',
    wideM: 65,
    ms: 1,
    toward: 292.5,
    awayKm: 1,
  }),
  await close('sound', roverAt(215), '2021-09-27', 11 + 2 / 60, {
    tallM: 118,
    sense: 'over',
    wideM: 25,
    ms: 5.3,
    // Il VENAIT de 164,3°.
    toward: round(164.3 + 180, 1),
  }),
  ...WINDS.map(([day, lat, lon, hour, season, ms, toward]) => {
    const when = instantOf(day, lon, hour);
    const { ls } = marsClock(when, lon);
    if (stamp(when).slice(0, 10) !== day)
      console.log(`${day} : cette heure-là tombe le ${stamp(when)}`);
    if (apart(ls, season) > 1)
      throw new Error(
        `${day} : saison ${ls.toFixed(1)}° au lieu de ${season}°.`
      );
    return {
      id: `wind-${day}`,
      lat,
      lon,
      at: stamp(when),
      hour,
      ms,
      toward,
      page: SOURCES.paper.url,
    };
  }),
];

/** D'où montrer la carte : le milieu de chaque saison du nord la plus récente, à midi là où l'on regarde. */
const seasonView = (middle, lat, lon) => {
  let ms = Date.parse(`${retrieved}T12:00:00Z`);
  while (apart(marsClock(ms, lon).ls, middle) > 0.4) ms -= 86_400_000 / 2;
  const day = new Date(ms).toISOString().slice(0, 10);
  return { lat, lon, at: stamp(instantOf(day, lon, 12.5)) };
};
const views = {
  all: seasonView(45, 10, -130),
  spring: seasonView(45, 30, -150),
  summer: seasonView(135, 30, -40),
  autumn: seasonView(225, -30, 110),
  winter: seasonView(315, -35, 110),
};

const text = `${JSON.stringify(
  {
    retrieved,
    source: 'https://doi.org/10.1126/sciadv.adw5170',
    birth: SOURCES.birth.url,
    seen: 384 + 655,
    from: 2004,
    to: 2024,
    amazonisShare: round(amazonis, 2),
    fastestMs: 44,
    meanWideM: 82,
    /** Masse d'un mètre cube d'air : sur Mars, mesurée par Perseverance ; sur Terre, atmosphère standard au niveau de la mer. */
    airMars: 0.0149,
    airEarth: 1.225,
    told,
    views,
    // Latitude, longitude est, saison (0 printemps du nord, 1 été du nord, 2 automne du nord, 3 hiver du nord).
    devils: marks
      .map(({ x, y, season }) => [
        round(latOf(y), 1),
        round(lonOf(x), 1),
        season,
      ])
      .sort((a, b) => a[2] - b[2] || b[0] - a[0] || a[1] - b[1]),
  },
  null,
  1
).replace(/\[\s+(-?[\d.]+),\s+(-?[\d.]+),\s+(\d)\s+\]/g, '[$1,$2,$3]')}\n`;
if (check) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text)
    throw new Error('Le fichier livré ne dit plus la même chose.');
  console.log('Fichier à jour.');
} else {
  mkdirSync(join(OUT, '..'), { recursive: true });
  writeFileSync(OUT, text);
  console.log(`${told.length} tourbillons racontés ; ${text.length} octets`);
}
