/* global Buffer, AbortSignal, console, fetch, process, setTimeout */
/**
 * LA GRANDE TACHE ROUGE DE JUPITER RÉTRÉCIT (`pnpm redspot:generate`, lot 83).
 *
 * Quatre largeurs publiées par la NASA (fin du XIXe siècle, 1979, 1995, 2009), chacune cherchée dans sa page, puis trois largeurs MESURÉES ici
 * sur les cartes de Hubble que Galaxy montre (2015, 2020, 2025, programme OPAL). Mesure : la rougeur (rouge moins bleu, rapporté à leur somme) le
 * long de la latitude du centre, coupée à mi-hauteur entre l'intérieur et l'anneau clair qui l'entoure.
 * Témoin : la carte de janvier 2015 doit retrouver, à 6 % près, la largeur que la NASA publie pour avril 2014. La hauteur mesurée de la même façon
 * s'écarte de 16 % de la sienne, qui compte sans doute l'anneau : elle n'est pas publiée.
 *
 * Écrit `src/config/redSpot.json`. `--refresh` relit la page, `--check` compare sans écrire. Cache : `.cache/red-spot/`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/red-spot');
const OUT = join(ROOT, 'src/config/redSpot.json');
const TEXTURES = join(ROOT, 'public/assets/textures/jupiter');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');
const MILE_KM = 1.609344;
/** Rayons de Jupiter au niveau d'un bar (UAI), km. */
const EQUATOR_KM = 71492;
const POLE_KM = 66854;
const EARTH_KM = 12742;

const PAGES = {
  sizes: {
    url: 'https://www.nasa.gov/news-release/nasas-hubble-shows-jupiters-great-red-spot-is-smaller-than-ever-measured/',
    says: [
      'historic observations as far back as the late 1800s gauged the storm to be as large as 25,500 miles',
      'in 1979 measured it to be 14,500 miles across',
      'in 1995, a hubble photo showed the long axis of the spot at an estimated 13,020 miles across',
      'in a 2009 photo, it was measured at 11,130 miles across',
      'approximately 10,250 miles across',
    ],
  },
  story: {
    url: 'https://science.nasa.gov/missions/juno/jupiters-great-red-spot-getting-taller-as-it-shrinks/',
    says: [
      'the first confirmed sighting of the great red spot was in 1831',
      'growing taller as it gets smaller',
      'shrink a bit more and then stabilize, or break apart completely',
    ],
  },
  maps: {
    url: 'https://archive.stsci.edu/hlsp/opal',
    says: ['opal'],
  },
};
const PUBLISHED = [
  { id: 'late1800s', year: null, miles: 25_500 },
  { id: '1979', year: 1979, miles: 14_500 },
  { id: '1995', year: 1995, miles: 13_020 },
  { id: '2009', year: 2009, miles: 11_130 },
];
const WITNESS = { edition: 'opal_2015a_natural', across: 10_250 };

const plain = (html) =>
  html
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;/g, ' ')
    .replace(/&#8217;|&rsquo;|’/g, "'")
    .replace(/\s+/g, ' ')
    .toLowerCase();

async function read(key) {
  const { url, says } = PAGES[key];
  const file = join(CACHE, `${key}.json`);
  let page =
    !refresh && existsSync(file)
      ? JSON.parse(readFileSync(file, 'utf8'))
      : null;
  for (let attempt = 0; !page && attempt < 4; attempt++) {
    const got = await fetch(url, {
      headers: { 'user-agent': 'small-body-catalogue/1.0' },
      signal: AbortSignal.timeout(60_000),
    }).catch(() => null);
    if (got?.ok) {
      page = {
        url,
        retrieved: new Date().toISOString().slice(0, 10),
        text: plain(Buffer.from(await got.arrayBuffer()).toString('utf8')),
      };
      mkdirSync(CACHE, { recursive: true });
      writeFileSync(file, JSON.stringify(page));
    } else await new Promise((done) => setTimeout(done, 3000 * (attempt + 1)));
  }
  if (!page) throw new Error(`${url} : pas de réponse`);
  for (const phrase of says)
    if (!page.text.includes(phrase))
      throw new Error(`« ${phrase} » absent de ${url}`);
  return page;
}

const radians = (deg) => (deg * Math.PI) / 180;
/** Kilomètres par degré de longitude, à une latitude planétographique (celle des cartes OPAL). */
function kmPerDegree(lat) {
  const e2 = 1 - (POLE_KM / EQUATOR_KM) ** 2;
  const under = 1 - e2 * Math.sin(radians(lat)) ** 2;
  return radians(1) * (EQUATOR_KM / Math.sqrt(under)) * Math.cos(radians(lat));
}

async function measure(edition) {
  const { data, info } = await sharp(
    join(TEXTURES, `jupiter_surface__${edition}_2k.jpg`)
  )
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width, height } = info;
  const perDeg = width / 360;
  const red = (x, y) => {
    const k = (y * width + ((x + width) % width)) * 3;
    return (data[k] - data[k + 2]) / (data[k] + data[k + 2] + 1);
  };
  const mean = (x0, x1, y0, y1) => {
    let sum = 0;
    let n = 0;
    for (let y = Math.round(y0); y <= Math.round(y1); y++)
      for (let x = Math.round(x0); x <= Math.round(x1); x++, n++)
        sum += red(x, y);
    return sum / n;
  };
  const row = (lat) => ((90 - lat) / 180) * height;
  // Le plus rouge des carrés de 8 degrés, entre 15 et 30 degrés sud.
  let found = { value: 0, x: 0 };
  for (let x = 0; x < width; x++) {
    const value = mean(x - 4 * perDeg, x + 4 * perDeg, row(-19), row(-26));
    if (value > found.value) found = { value, x };
  }
  let [x, y] = [found.x, row(-22.5)];
  let across = 0;
  // Le centre et les bords se précisent l'un l'autre.
  for (let pass = 0; pass < 6; pass++) {
    const inside = mean(
      x - 2 * perDeg,
      x + 2 * perDeg,
      y - 1.5 * perDeg,
      y + 1.5 * perDeg
    );
    const edge = (dx, dy, thick) => {
      const at = (r) =>
        mean(
          x + dx * r - (dy ? thick : 0),
          x + dx * r + (dy ? thick : 0),
          y + dy * r - (dx ? thick : 0),
          y + dy * r + (dx ? thick : 0)
        );
      const profile = Array.from({ length: Math.round(11 * perDeg) }, (_, r) =>
        at(r)
      );
      const half = (inside + Math.min(...profile)) / 2;
      const out = profile.findIndex((value, r) => r > perDeg && value < half);
      const [a, b] = [profile[out - 1], profile[out]];
      return out - 1 + (a - half) / (a - b);
    };
    const thick = Math.round(0.7 * perDeg);
    const [west, east] = [edge(-1, 0, thick), edge(1, 0, thick)];
    const [north, south] = [edge(0, -1, thick), edge(0, 1, thick)];
    x += (east - west) / 2;
    y += (south - north) / 2;
    across = (east + west) / perDeg;
  }
  const lat = 90 - (y / height) * 180;
  return {
    lat: Number(lat.toFixed(1)),
    lon: Number((((x + 0.5) / width) * 360 - 180).toFixed(1)),
    across: across * kmPerDegree(lat),
  };
}

const pages = {};
for (const key of Object.keys(PAGES)) pages[key] = await read(key);

const { editions } = JSON.parse(
  readFileSync(
    join(ROOT, 'src/registry/products/textures/jupiter-surface.json'),
    'utf8'
  )
);
const sizes = PUBLISHED.map(({ miles, ...rest }) => ({
  ...rest,
  km: Math.round((miles * MILE_KM) / 10) * 10,
  miles,
}));
for (const { edition, observed } of editions) {
  const { across, lat, lon } = await measure(edition);
  if (edition === WITNESS.edition) {
    const theirs = WITNESS.across * MILE_KM;
    const gap = across / theirs - 1;
    console.log(
      `témoin : ${Math.round(across)} km ici en janvier 2015, ${Math.round(theirs)} publiés en avril 2014 (${(gap * 100).toFixed(1)} %)`
    );
    if (Math.abs(gap) > 0.06) throw new Error('témoin perdu');
  }
  // Un pixel vaut 205 km, et il y a deux bords : 500 km est ce que la carte permet de dire.
  const round = (km) => Math.round(km / 500) * 500;
  sizes.push({
    id: observed.from.slice(0, 4),
    year: Number(observed.from.slice(0, 4)),
    km: round(across),
    miles: Math.round(round(across) / MILE_KM / 100) * 100,
    edition,
    observed: observed.from.slice(0, 10),
    lat,
    lon,
  });
}
const out = `${JSON.stringify(
  {
    earthKm: EARTH_KM,
    retrieved: pages.sizes.retrieved,
    pages: Object.fromEntries(
      Object.entries(PAGES).map(([key, { url }]) => [key, url])
    ),
    sizes,
  },
  null,
  2
)}\n`;
for (const { id, km, lat, lon } of sizes)
  console.log(id, km, 'km', lat ?? '', lon ?? '');
if (check) {
  if (readFileSync(OUT, 'utf8') !== out) {
    console.error('redSpot.json ne correspond plus à ses sources');
    process.exit(1);
  }
} else writeFileSync(OUT, out);
