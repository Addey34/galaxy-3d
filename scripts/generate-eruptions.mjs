/**
 * LES GRANDES ÉRUPTIONS DE LA TERRE (lot 69) : `pnpm eruptions:generate` → `public/assets/eruptions/index.json`.
 *
 * La base des éruptions marquantes de la NOAA (HazEL, domaine public) donne le lieu, la date, la force et les morts ; la hauteur du panache
 * et les bilans revus viennent d'une page citée, dont la phrase est cherchée. Une phrase absente arrête tout. Les volcans sont confrontés aux
 * bords de plaques de `ancientearth:generate` (à lancer avant).
 *
 * Cache : `.cache/eruptions/`. `--refresh` relit tout, `--check` compare au fichier livré sans l'écrire.
 */
/* global process, console, fetch, AbortSignal */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/eruptions');
const OUT = join(ROOT, 'public/assets/eruptions/index.json');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');

const API =
  'https://www.ngdc.noaa.gov/hazel/hazard-service/api/v1/volcanoes?itemsPerPage=200&page=';
/** Les pages lues, et ce qu'on leur demande de dire encore. */
const PAGES = {
  deadliest: {
    url: 'https://www.usgs.gov/faqs/which-volcanic-eruptions-were-deadliest',
    words: [
      'Nevado del Ruiz, Colombia 1985 25,000',
      'Martinique 1902 30,000',
      'Krakatau, Indonesia 1883 36,000',
      'Tambora, Indonesia 1815 92,000',
      'Mount Pinatubo, Philippines 1991 350',
      'Mount St. Helens, Washington 1980 57',
      '79 A.D. 3,360',
    ],
  },
  scale: {
    url: 'https://www.usgs.gov/observatories/yvo/news/volcanic-explosivity-index-a-tool-comparing-sizes-explosive-volcanic',
    words: ['tenfold increase'],
  },
  santorini: {
    url: 'https://volcano.oregonstate.edu/santorini',
    words: [
      '23 miles (36 km) high',
      'VEI=6',
      '30 cubic km',
      'the volcano to collapse',
    ],
  },
  vesuvius: {
    url: 'https://volcano.oregonstate.edu/vesuvius',
    words: [
      '20 miles (32 km) tall',
      'about 19 hours',
      '10 feet (3 m) of tephra',
    ],
  },
  tambora: {
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9900588/',
    from: 'https://www.ebi.ac.uk/europepmc/webservices/rest/PMC9900588/fullTextXML',
    words: ['to an altitude of at least 43 km'],
  },
  caldera: {
    url: 'https://science.nasa.gov/earth/earth-observatory/mount-tambora-volcano-sumbawa-island-indonesia-39412/',
    words: ['6 kilometers (3.7 miles) in diameter'],
  },
  summer: {
    url: 'https://scied.ucar.edu/learning-zone/how-climate-works/mount-tambora-and-year-without-summer',
    words: [
      'Snow fell in New England',
      'Gloomy, cold rains fell throughout Europe',
    ],
  },
  katmai: {
    url: 'https://www.nps.gov/articles/000/plinian-eruptions.htm',
    words: [
      'more than 100,000 feet (30 km)',
      'The eruption lasted nearly three days',
    ],
  },
  century: {
    url: 'https://pubs.usgs.gov/fs/fs075-98/',
    words: ['The largest eruption on Earth this century occurred at Novarupta'],
  },
  pelee: {
    url: 'https://volcano.oregonstate.edu/pelee',
    words: ['destroyed the city of St. Pierre', 'pyroclastic flow'],
  },
  helens: {
    url: 'https://pubs.usgs.gov/fs/2000/fs036-00/',
    words: ['Reached about 80,000 feet in less than 15 minutes'],
  },
  ruiz: {
    url: 'https://volcano.oregonstate.edu/nevado-del-ruiz',
    words: ['reached the town of Armero', 'only moderately explosive'],
  },
  pinatubo: {
    url: 'https://pubs.usgs.gov/fs/1997/fs113-97/',
    words: ['22 miles (35 kilometers) into the air', 'at least 5,000 lives'],
  },
  eyjafjallajokull: {
    url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC10499761/',
    from: 'https://www.ebi.ac.uk/europepmc/webservices/rest/PMC10499761/fullTextXML',
    words: [
      'reaching 8–10 km',
      'closing airspace over much of northern Europe',
    ],
  },
  tonga: {
    url: 'https://science.nasa.gov/earth/earth-observatory/tonga-volcano-plume-reached-the-mesosphere-149474/',
    words: ['rose to 58 kilometers', 'the third layer of the atmosphere'],
  },
  everest: {
    url: 'https://oceanservice.noaa.gov/facts/highestpoint.html',
    words: ['8,848 meters'],
  },
};
/**
 * Les éruptions racontées, de la plus ancienne à la plus récente. `event` : son numéro dans la base. `plume` : hauteur du panache, km au-dessus
 * de la mer, et ce qu'elle vaut (`about`, `over` : au moins). `deaths` : le bilan de l'USGS quand il diffère. `day` : le jour que la base donne
 * faux (Novarupta y est au 6 septembre ; c'était le 6 juin, observatoire des volcans d'Alaska). `vei` : la base donne 7 à Santorin, la page
 * citée 6 ; pour l'Islande elle note la petite éruption de mars, pas celle d'avril.
 */
const TOLD = [
  {
    id: 'santorini',
    event: 1351,
    plume: 36,
    sense: 'about',
    page: 'santorini',
    vei: 6,
    day: null,
  },
  {
    id: 'vesuvius-79',
    event: 1348,
    plume: 32,
    sense: 'about',
    page: 'vesuvius',
    deaths: 3360,
    day: null,
  },
  {
    id: 'tambora-1815',
    event: 367,
    plume: 43,
    sense: 'over',
    page: 'tambora',
    deaths: 92000,
  },
  { id: 'krakatoa-1883', event: 2429, page: 'deadliest', deaths: 36000 },
  { id: 'pelee-1902', event: 4193, page: 'pelee', deaths: 30000 },
  {
    id: 'katmai-1912',
    event: 3248,
    plume: 30,
    sense: 'over',
    page: 'katmai',
    deaths: null,
    day: '1912-06-06',
  },
  {
    id: 'st-helens-1980',
    event: 3314,
    plume: 24,
    sense: 'about',
    page: 'helens',
    deaths: 57,
  },
  { id: 'ruiz-1985', event: 3835, page: 'ruiz', deaths: 25000 },
  {
    id: 'pinatubo-1991',
    event: 4428,
    plume: 35,
    sense: 'about',
    page: 'pinatubo',
    deaths: 350,
  },
  {
    id: 'eyjafjallajokull-2010',
    event: 5124,
    plume: 10,
    sense: 'about',
    page: 'eyjafjallajokull',
    vei: null,
    deaths: null,
    day: '2010-04-14',
  },
  { id: 'tonga-2022', event: 7551, plume: 58, sense: 'about', page: 'tonga' },
];
const EVEREST_KM = 8.848;
/** À moins de cela d'un bord, le volcan est « au bord d'une plaque », km. */
const EDGE_KM = 500;
const RADIUS_KM = 6371;

const fail = (message) => {
  console.error(`REFUSÉ : ${message}`);
  process.exit(1);
};
async function get(url) {
  const answer = await fetch(url, {
    headers: { 'user-agent': 'small-body-catalogue/1.0' },
    signal: AbortSignal.timeout(120_000),
  });
  if (!answer.ok) fail(`${url} : ${answer.status}`);
  return answer.text();
}
async function cached(name, read) {
  const file = join(CACHE, name);
  if (refresh || !existsSync(file)) {
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, await read());
  }
  return readFileSync(file, 'utf8');
}
const plain = (html) =>
  html
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<sup>[\s\S]*?<\/sup>/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|&#160;|\u00a0/g, ' ')
    .replace(/\s+/g, ' ');

await Promise.all(
  Object.entries(PAGES).map(async ([name, { url, from, words }]) => {
    const text = plain(await cached(`${name}.html`, () => get(from ?? url)));
    for (const word of words)
      if (!text.includes(word)) fail(`${url} ne dit plus « ${word} »`);
  })
);

const { retrieved, items } = JSON.parse(
  await cached('events.json', async () => {
    const all = [];
    let total = 1;
    for (let page = 1; page <= total; page++) {
      const answer = JSON.parse(await get(`${API}${page}`));
      total = answer.totalPages;
      all.push(...answer.items);
      if (page === total && all.length !== answer.totalItems)
        fail(`${all.length} éruptions sur ${answer.totalItems}`);
    }
    return JSON.stringify({
      retrieved: new Date().toISOString().slice(0, 10),
      items: all,
    });
  })
);

const two = (n) => String(n).padStart(2, '0');
const placed = items.filter(
  (row) => Number.isFinite(row.latitude) && Number.isFinite(row.longitude)
);
const lost = items.length - placed.length;
if (lost > items.length * 0.02) fail(`${lost} éruptions sans lieu`);

// Un point par volcan : sa plus forte éruption, la plus meurtrière, et combien la base en compte.
const volcanoes = new Map();
for (const row of placed) {
  const key = row.volcanoLocationId ?? `${row.latitude},${row.longitude}`;
  const mark = volcanoes.get(key) ?? {
    lat: row.latitude,
    lon: row.longitude,
    vei: null,
    deaths: 0,
    count: 0,
  };
  if (row.vei !== undefined && row.vei !== null)
    mark.vei = Math.max(mark.vei ?? 0, row.vei);
  mark.deaths = Math.max(mark.deaths, row.deathsTotal ?? row.deaths ?? 0);
  mark.count++;
  volcanoes.set(key, mark);
}
const marks = [...volcanoes.values()].sort(
  (a, b) => (a.vei ?? 0) - (b.vei ?? 0) || a.lat - b.lat || a.lon - b.lon
);

// Combien sont près d'un bord où deux plaques se rapprochent ?
const RAD = Math.PI / 180;
const vector = (lat, lon) => [
  Math.cos(lat * RAD) * Math.cos(lon * RAD),
  Math.cos(lat * RAD) * Math.sin(lon * RAD),
  Math.sin(lat * RAD),
];
const { edges } = JSON.parse(
  readFileSync(join(ROOT, 'public/assets/ancient-earth/plates.json'), 'utf8')
);
const closing = [];
for (const { kind, at } of edges) {
  if (kind !== 'close') continue;
  for (let i = 0; i + 3 < at.length; i += 2) {
    const [a, b] = [vector(at[i], at[i + 1]), vector(at[i + 2], at[i + 3])];
    // Un point tous les dixièmes du segment : la distance à la ligne, pas à ses bouts.
    for (let k = 0; k <= 10; k++)
      closing.push(a.map((v, j) => v + ((b[j] - v) * k) / 10));
  }
}
const nearEdge = (lat, lon) => {
  const here = vector(lat, lon);
  const limit = Math.cos(EDGE_KM / RADIUS_KM);
  return closing.some((p) => {
    const size = Math.hypot(...p);
    return p.reduce((sum, v, i) => sum + v * here[i], 0) / size > limit;
  });
};
const near = marks.filter(({ lat, lon }) => nearEdge(lat, lon)).length;
// Témoins : le Japon est au bord d'une plaque qui plonge, Hawaï non.
if (!nearEdge(35.36, 138.73) || nearEdge(19.42, -155.29))
  fail('les bords de plaques ne répondent pas comme attendu');

const told = TOLD.map(
  ({ id, event, plume = null, sense, page, vei, ...rest }) => {
    const row = items.find((item) => item.id === event);
    if (!row) fail(`éruption ${event} absente de la base (${id})`);
    const day =
      rest.day !== undefined
        ? rest.day
        : `${row.year}-${two(row.month)}-${two(row.day)}`;
    return {
      id,
      year: row.year,
      day,
      lat: row.latitude,
      lon: row.longitude,
      elevationM: row.elevation,
      vei: vei === undefined ? row.vei : vei,
      deaths:
        rest.deaths !== undefined ? rest.deaths : (row.deathsTotal ?? null),
      plumeKm: plume,
      ...(plume === null ? {} : { sense }),
      page: PAGES[page].url,
    };
  }
);
// Témoins : chaque volcan raconté est bien celui qu'on croit.
for (const [id, lat, lon] of [
  ['vesuvius-79', 40.8, 14.4],
  ['tambora-1815', -8.2, 118],
  ['krakatoa-1883', -6.1, 105.4],
  ['tonga-2022', -20.5, -175.4],
]) {
  const row = told.find((one) => one.id === id);
  if (Math.hypot(row.lat - lat, row.lon - lon) > 0.3) fail(`${id} est déplacé`);
}

const years = items.map(({ year }) => year);
const result = {
  retrieved,
  source: 'https://doi.org/10.7289/V5JW8BSH',
  pages: Object.fromEntries(
    Object.entries(PAGES).map(([name, { url }]) => [name, url])
  ),
  eruptions: items.length,
  first: Math.min(...years),
  last: Math.max(...years),
  edgeKm: EDGE_KM,
  nearEdge: near,
  everestKm: EVEREST_KM,
  told,
  volcanoes: marks.map(({ lat, lon, vei, deaths, count }) => [
    Number(lat.toFixed(2)),
    Number(lon.toFixed(2)),
    vei,
    deaths,
    count,
  ]),
};
const text = `${JSON.stringify(result)}\n`;
if (check) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text)
    fail('le fichier livré ne correspond plus à ses sources');
} else {
  mkdirSync(join(OUT, '..'), { recursive: true });
  writeFileSync(OUT, text);
}
console.log(
  `${items.length} éruptions de ${result.first} à ${result.last}, ${marks.length} volcans (${lost} éruptions sans lieu), ${near} à moins de ${EDGE_KM} km d'un bord où deux plaques se rapprochent, ${marks.filter((m) => m.deaths >= 1000).length} ont tué mille personnes ou plus ; ${told.length} racontées, ${text.length} octets`
);
