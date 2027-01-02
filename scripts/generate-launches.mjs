/* global AbortSignal, console, fetch, process */
/**
 * D'OÙ PARTENT LES FUSÉES (lot 71) : `pnpm launches:generate` → `public/assets/launches/sites.json`.
 *
 * Le catalogue GCAT de Jonathan McDowell (planet4589.org, CC BY) : tous les départs vers l'espace lointain ou vers une orbite depuis 1957, réussis
 * ou non. Une explosion au sol (`E`) ou un arrêt avant le décollage (`A`) n'est pas un lancement. Une base réunit ici les identifiants successifs
 * d'un même endroit ; sa place est celle du pas de tir médian.
 *
 * Cache : `.cache/launches/`. `--refresh` relit tout, `--check` compare au fichier livré sans l'écrire.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/launches');
const OUT = join(ROOT, 'public/assets/launches');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');
const SOURCE = 'https://planet4589.org/space/gcat';
const FILES = {
  launch: 'tsv/launch/launch.tsv',
  sites: 'tsv/tables/sites.tsv',
  pads: 'tsv/tables/lp.tsv',
  licence: 'index.html',
};
/** Les pages qui disent ce que le catalogue ne dit pas. */
const PAGES = {
  south: {
    url: 'https://www.planetary.org/articles/3450',
    word: 'Typical Vandenberg launches head southward toward polar orbits',
  },
  platform: {
    url: 'https://www.asi.it/en/the-agency/the-space-centers/luigi-broglio-space-center/',
    word: 'A total of 9 satellites took off from the Center between 1967 and 1988',
  },
};
const FIRST_YEAR = 1957;

/** Chaque base : ses groupes ou ses sites dans le catalogue, le pays où elle se trouve (ISO 3166), son nom. */
const BASES = {
  plesetsk: ['RU', ['PL'], 'Plesetsk', { fr: 'Plessetsk' }],
  baikonur: ['KZ', ['KB'], 'Baikonur', { fr: 'Baïkonour', pt: 'Baikonur' }],
  canaveral: [
    'US',
    ['CC'],
    'Cape Canaveral',
    { fr: 'Cap Canaveral', es: 'Cabo Cañaveral', pt: 'Cabo Canaveral' },
  ],
  vandenberg: ['US', ['WTR'], 'Vandenberg'],
  kourou: ['GF', ['CSG'], 'Kourou', { es: 'Kurú' }],
  jiuquan: ['CN', ['JQ'], 'Jiuquan'],
  xichang: ['CN', ['XSC'], 'Xichang'],
  taiyuan: ['CN', ['TYSC', 'TYSC?'], 'Taiyuan'],
  sriharikota: ['IN', ['SHAR', 'SDSC'], 'Sriharikota'],
  'kapustin-yar': [
    'RU',
    ['KY'],
    'Kapustin Yar',
    { fr: 'Kapoustine Iar', es: 'Kapustin Yar' },
  ],
  tanegashima: ['JP', ['TNSC'], 'Tanegashima'],
  mahia: ['NZ', ['MAHIA'], 'Mahia'],
  wallops: ['US', ['WI'], 'Wallops'],
  wenchang: ['CN', ['WEN', 'HCSLS'], 'Wenchang'],
  'sea-launch': [null, ['KLA'], 'Sea Launch'],
  uchinoura: ['JP', ['KASC', 'USC'], 'Uchinoura'],
  vostochny: [
    'RU',
    ['VOST'],
    'Vostochny',
    { fr: 'Vostotchny', es: 'Vostochni' },
  ],
  'yellow-sea': [
    null,
    ['HHAI'],
    'Yellow Sea',
    { fr: 'Mer Jaune', es: 'Mar Amarillo', pt: 'Mar Amarelo' },
  ],
  semnan: ['IR', ['SEM'], 'Semnan'],
  palmachim: ['IL', ['PALB'], 'Palmachim'],
  starbase: ['US', ['STB'], 'Starbase'],
  yangjiang: [null, ['YJ'], 'Yangjiang'],
  'barents-sea': [
    null,
    ['BLA'],
    'Barents Sea',
    { fr: 'Mer de Barents', es: 'Mar de Barents', pt: 'Mar de Barents' },
  ],
  kwajalein: ['MH', ['KMR'], 'Kwajalein'],
  yasny: ['RU', ['YAS'], 'Yasny', { fr: 'Iasny', es: 'Yasni' }],
  'san-marco': ['KE', ['SMLC'], 'San Marco'],
  naro: ['KR', ['NARO'], 'Naro'],
  sohae: ['KP', ['SOHAE'], 'Sohae'],
  'china-lake': ['US', ['NOTS'], 'China Lake'],
  woomera: ['AU', ['WOO'], 'Woomera'],
  shahrud: ['IR', ['SHAHR'], 'Shahrud', { fr: 'Chahroud' }],
  kodiak: ['US', ['PSCA', 'KLC'], 'Kodiak'],
  edwards: ['US', ['EAFB'], 'Edwards'],
  mojave: ['US', ['MHV'], 'Mojave'],
  hammaguir: ['DZ', ['HMG'], 'Hammaguir'],
  alcantara: ['BR', ['ALCA'], 'Alcântara', { es: 'Alcántara' }],
  kii: ['JP', ['KII'], 'Kii'],
  tonghae: ['KP', ['TONGH'], 'Tonghae'],
  andoya: ['NO', ['AND'], 'Andøya'],
  'east-china-sea': [
    null,
    ['ECS'],
    'East China Sea',
    {
      fr: 'Mer de Chine orientale',
      es: 'Mar de la China Oriental',
      pt: 'Mar da China Oriental',
    },
  ],
  'gran-canaria': [
    'ES',
    ['GANC'],
    'Gran Canaria',
    { fr: 'Grande Canarie', pt: 'Grã-Canária' },
  ],
  kauai: ['US', ['KAU'], 'Kauai'],
  newquay: ['GB', ['NEWQ'], 'Newquay'],
  jeju: ['KR', ['JEJU'], 'Jeju'],
  bowen: ['AU', ['BOWEN'], 'Bowen'],
};

/** Les départs racontés : le catalogue doit les dater et les placer comme le dit le texte. */
const TOLD = [
  ['baikonur', '1957 Oct  4', 'PS-1', 'LC1'],
  ['baikonur', '1961 Apr 12', 'Vostok-3A No. 3', 'LC1'],
  ['canaveral', '1969 Jul 16', 'Apollo CM-107', 'LC39A'],
  ['kourou', '1979 Dec 24', 'CAT', 'ELA1'],
  ['kourou', '2021 Dec 25', 'JWST', 'ELA3'],
  ['jiuquan', '1970 Apr 24', 'Dong Fang Hong', 'LA2A'],
  ['jiuquan', '2003 Oct 15', 'Shenzhou 5 Fanhui Cang', 'LC921'],
  ['sriharikota', '2008 Oct 22', 'Chandrayaan-1', 'SLP'],
  ['hammaguir', '1965 Nov 26', 'A-1', 'Brigitte'],
  ['woomera', '1967 Nov 29', 'WRESAT', 'LA8'],
];

const fail = (message) => {
  console.error(`REFUSÉ : ${message}`);
  process.exit(1);
};
async function cached(name, url = `${SOURCE}/${FILES[name]}`) {
  const file = join(CACHE, `${name}.txt`);
  if (refresh || !existsSync(file)) {
    const answer = await fetch(url, {
      headers: { 'user-agent': 'small-body-catalogue/1.0' },
      signal: AbortSignal.timeout(120_000),
    });
    if (!answer.ok) fail(`${url} : ${answer.status}`);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, await answer.text());
  }
  return readFileSync(file, 'utf8');
}
/** Un tableau du catalogue : une ligne d'en-têtes qui commence par « # », une ligne de mise à jour, puis les données. */
async function table(name) {
  const lines = (await cached(name)).split(/\r?\n/).filter(Boolean);
  const heads = lines[0].slice(1).split('\t');
  const updated = lines[1].match(/Updated (\d{4}) (\w{3}) +(\d+)/);
  if (!updated) fail(`${name} n'a plus de date de mise à jour`);
  return {
    updated: isoDay(updated.slice(1).join(' ')),
    rows: lines
      .filter((line) => !line.startsWith('#'))
      .map((line) => {
        const cells = line.split('\t');
        return Object.fromEntries(
          heads.map((head, i) => [head, (cells[i] ?? '').trim()])
        );
      }),
  };
}
const MONTHS = 'JanFebMarAprMayJunJulAugSepOctNovDec';
function isoDay(date) {
  const [, year, month, day] = date.match(/^(\d{4}) (\w{3}) +(\d+)/) ?? [];
  if (!day) fail(`date illisible : ${date}`);
  return `${year}-${String(MONTHS.indexOf(month) / 3 + 1).padStart(2, '0')}-${day.padStart(2, '0')}`;
}

if (
  !(await cached('licence')).includes(
    'released under the Creative Commons CC-BY licence'
  )
)
  fail('la licence du catalogue a changé');

for (const [name, { url, word }] of Object.entries(PAGES))
  if (
    !(await cached(name, url))
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .includes(word)
  )
    fail(`${url} ne dit plus « ${word} »`);

const launches = await table('launch');
const siteRows = new Map((await table('sites')).rows.map((r) => [r.Site, r]));
const pads = new Map(
  (await table('pads')).rows.map((r) => [`${r.Site}/${r.Code}`, r])
);
const baseOf = new Map();
for (const [id, [, keys]] of Object.entries(BASES))
  for (const key of keys) baseOf.set(key, id);
const clean = (text) => text.replace(/\?$/, '');

const bases = new Map(Object.keys(BASES).map((id) => [id, []]));
for (const row of launches.rows) {
  if (!/^[OD][SFU]/.test(row.LaunchCode)) continue;
  const site = siteRows.get(clean(row.Launch_Site));
  const group = site?.Group && site.Group !== '-' ? site.Group : null;
  const id =
    baseOf.get(row.Launch_Site) ??
    baseOf.get(clean(row.Launch_Site)) ??
    baseOf.get(group);
  if (!id) fail(`base inconnue : ${row.Launch_Site} (${row.Launch_Date})`);
  bases.get(id).push({
    day: isoDay(row.Launch_Date),
    failed: row.LaunchCode[1] === 'F',
    rocket: row.LV_Type,
    row,
  });
}

const lastYear = Number(launches.updated.slice(0, 4)) - 1;
const coordinates = (row) =>
  row && /\d/.test(row.Latitude) && /\d/.test(row.Longitude)
    ? { lat: Number(row.Latitude), lon: Number(row.Longitude) }
    : null;
const middle = (values) =>
  values.toSorted((a, b) => a - b)[Math.floor(values.length / 2)];
const round = (value) => Number(value.toFixed(4));

const sites = [...bases].map(([id, list]) => {
  if (!list.length) fail(`aucun lancement de ${id}`);
  const [country, , name, names] = BASES[id];
  list.sort((a, b) => a.day.localeCompare(b.day));
  const places = list
    .map(({ row }) =>
      coordinates(
        pads.get(`${clean(row.Launch_Site)}/${clean(row.Launch_Pad)}`)
      )
    )
    .filter(Boolean);
  const own = coordinates(siteRows.get(clean(list.at(-1).row.Launch_Site)));
  const place = places.length
    ? {
        lat: middle(places.map(({ lat }) => lat)),
        lon: middle(places.map(({ lon }) => lon)),
      }
    : own;
  if (!place) fail(`${id} n'a pas de place`);
  const years = Array(lastYear - FIRST_YEAR + 1).fill(0);
  let failed = 0;
  let total = 0;
  for (const launch of list) {
    const year = Number(launch.day.slice(0, 4));
    if (year > lastYear) continue;
    years[year - FIRST_YEAR]++;
    total++;
    if (launch.failed) failed++;
  }
  const first = list.find((launch) => !launch.failed);
  return {
    id,
    country,
    name,
    ...(names ? { names } : {}),
    lat: round(place.lat),
    lon: round(place.lon),
    total,
    failed,
    ...(first ? { first: { day: first.day, rocket: first.rocket } } : {}),
    years,
  };
});
sites.sort((a, b) => b.total - a.total);

for (const [id, day, payload, pad] of TOLD) {
  const found = bases
    .get(id)
    .find(
      ({ row }) =>
        row.Launch_Date.startsWith(day) &&
        row.Mission === payload &&
        row.Launch_Pad === pad &&
        row.LaunchCode[1] === 'S'
    );
  if (!found) fail(`le catalogue ne raconte plus ${payload} à ${id}`);
}
const total = sites.reduce((sum, site) => sum + site.total, 0);
if (total < 7400 || sites[0].years[0] > 3) fail(`compte inattendu : ${total}`);

const last = [...bases.values()]
  .flat()
  .map(({ day }) => day)
  .filter((day) => day <= `${lastYear}-12-31`)
  .sort()
  .at(-1);
const index = {
  retrieved: launches.updated,
  last,
  firstYear: FIRST_YEAR,
  source: `${SOURCE}/`,
  pages: Object.fromEntries(
    Object.entries(PAGES).map(([name, { url }]) => [name, url])
  ),
  total,
  failed: sites.reduce((sum, site) => sum + site.failed, 0),
  sites,
};
const text = `${JSON.stringify(index)}\n`;
if (check) {
  if (readFileSync(join(OUT, 'sites.json'), 'utf8') !== text)
    fail('le fichier livré ne correspond plus à sa source');
} else {
  mkdirSync(OUT, { recursive: true });
  writeFileSync(join(OUT, 'sites.json'), text);
}
const perYear = sites[0].years.map((_, i) =>
  sites.reduce((sum, site) => sum + site.years[i], 0)
);
console.log(
  `${total} lancements, ${index.failed} ratés, ${sites.length} bases, du ${FIRST_YEAR} au ${last} ; par an : ${perYear.join(' ')} ; ${text.length} octets`
);
