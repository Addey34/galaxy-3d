/* global AbortSignal, Buffer, console, fetch, process, setTimeout */
/**
 * LES GRANDS VOYAGEURS (lot 79) : `pnpm travellers:generate` → `public/assets/travellers/tracks.json`.
 *
 * Dix animaux suivis par une balise, un par histoire : la base de Movebank (Max-Planck), jeux de données en CC0, ou CC BY 4.0 pour la barge et
 * le manchot. De chaque fichier on ne garde que l'animal choisi, une place par jour (celle du milieu de la journée).
 *
 * Une balise Argos se trompe parfois de mille kilomètres : une place qui demanderait d'aller plus vite que l'animal ne le peut est écartée.
 * Les deux mouettes et la barge portaient un capteur de lumière : la place est lue sur l'heure du lever et du coucher, à 200 km près.
 *
 * Témoins : chaque voyage finit là où la fiche de l'animal le dit, les animaux marins restent en mer et la zèbre sur la terre (carte des terres
 * de `drift:generate`), et les phrases racontées sont cherchées dans leur page.
 *
 * Cache : `.cache/animal-tracks/`. `--refresh` relit tout, `--check` compare sans écrire.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { inflateRawSync } from 'node:zlib';
import sharp from 'sharp';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/animal-tracks');
const OUT = join(ROOT, 'public/assets/travellers');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');
const headers = { 'User-Agent': 'small-body-catalogue/1.0' };
const API = 'https://datarepository.movebank.org/server/api/';

/**
 * `sorted` : ses places ont déjà été triées par ceux qui l'ont suivi ; `move` : la référence Movebank ; `file` : le fichier des places ; `animal` : son nom dans le fichier ; `fastest` : le plus de km qu'il fait en
 * un jour ; `from`, `to` : la part du voyage racontée ; `medium` : où il doit rester.
 */
const TRAVELLERS = [
  {
    id: 'gull-atlantic',
    move: '599',
    doi: '10.5441/001/1.c745vb70',
    file: /Arctic\.csv$/,
    animal: 'BD',
    from: '2010-08-01',
    to: '2011-06-15',
    fastest: 1500,
    ends: [-36, 18, 300],
    page: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5156335/',
    words: [
      'disperse to both the Atlantic and the Pacific oceans',
      'confirmed mates for six seasons 2009–2014) migrated to different oceans',
    ],
  },
  {
    id: 'gull-pacific',
    move: '599',
    doi: '10.5441/001/1.c745vb70',
    file: /Arctic\.csv$/,
    animal: 'AQ',
    from: '2010-08-01',
    to: '2011-06-21',
    fastest: 1500,
    ends: [75.8, -96.3, 10],
    page: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC5156335/',
    words: ['the Humboldt Current off the coast of Peru in the Pacific'],
  },
  {
    id: 'godwit',
    move: '3100',
    doi: '10.5441/001/1.327',
    file: /tracks\.csv$/,
    animal: '6YBWW',
    from: '2013-03-02',
    to: '2013-10-26',
    fastest: Infinity,
    ends: [-40.78, 175.36, 10],
    page: 'https://www.usgs.gov/centers/alaska-science-center/news/juvenile-bar-tailed-godwit-b6-sets-world-record',
    words: [
      'annually conduct non-stop migrations between Alaska and wintering sites in New Zealand',
    ],
    also: {
      page: 'https://www.gi.alaska.edu/alaska-science-forum/bar-tailed-godwits-nonstop-new-zealand',
      words: [
        'relying on fat reserves that sometimes double their weight',
        'rest on the ocean',
      ],
    },
  },
  {
    id: 'whale',
    move: '1660',
    doi: '10.5441/001/1.294',
    file: /whales\.csv$/,
    animal: '98129',
    from: '2010-10-16',
    to: '2011-01-29',
    fastest: 260,
    ends: [-65.6, 164.5, 100],
    medium: 'sea',
    page: 'https://www.antarctica.gov.au/magazine/issue-35-december-2018/science/hungry-humpbacks-take-migratory-snack-breaks/',
    words: [
      'stopping for up to 35 days to forage for krill',
      'hunted to near extinction',
    ],
  },
  {
    id: 'turtle',
    move: '1688',
    doi: '10.5441/001/1.313',
    file: /(argos|gps)\.csv$/,
    animal: '52189',
    from: '2018-07-08',
    to: '2019-02-14',
    fastest: 130,
    ends: [-21.6, 35.3, 60],
    medium: 'sea',
    page: 'https://doi.org/10.1016/j.cub.2020.05.086',
    // La page de la revue refuse les scripts : le résumé se lit à Europe PMC.
    read: 'https://www.ebi.ac.uk/europepmc/webservices/rest/article/MED/32679095?resultType=core&format=json',
    words: [
      'their map sense is coarse scale',
      'turtles use a true navigation system in the open ocean',
    ],
  },
  {
    id: 'penguin',
    move: '1515_2',
    doi: '10.5441/001/1.sg2s0f7q_2',
    file: /Ocean\.csv$/,
    animal: '238118',
    from: '2023-01-02',
    to: '2024-02-25',
    fastest: 170,
    ends: [-71.6, -28.8, 100],
    medium: 'sea',
    page: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9428539/',
    words: ['We recorded their journey during their first year at sea'],
  },
  {
    id: 'stork',
    move: '530',
    doi: '10.5441/001/1.hn1bd23k',
    file: /gps\.csv\.zip$/,
    animal: '30280437',
    from: '2013-07-14',
    to: '2013-10-31',
    fastest: 700,
    ends: [9.7, 40.6, 60],
    page: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7708975/',
    words: [
      'large water bodies lack thermal updrafts',
      'largely constrained by the Mediterranean sea',
    ],
  },
  {
    id: 'osprey',
    move: '736',
    doi: '10.5441/001/1.sv6335t3',
    file: /Martell\)\.csv$/,
    animal: 'EY',
    sorted: true,
    from: '1999-06-24',
    to: '2000-05-19',
    fastest: 700,
    ends: [40.9, -72.5, 10],
    page: 'https://www.umt.edu/osprey/timeline/',
    words: ['return to the same nest year after year'],
  },
  {
    id: 'cuckoo',
    move: '1073',
    doi: '10.5441/001/1.vk36vq82',
    file: /(argos|gps)\.csv$/,
    animal: 'PB143125',
    from: '2015-08-11',
    to: '2016-03-31',
    fastest: 1200,
    ends: [-8, 24, 400],
    page: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7205979/',
    words: [
      'they never meet their parents',
      'displaced 1,800 km eastward from Rybachy to Kazan',
      'an inherited map allows first-time migrating cuckoos to locate suitable wintering grounds',
    ],
  },
  {
    id: 'zebra',
    move: '342',
    doi: '10.5441/001/1.f3550b4f',
    file: /Botswana\.csv$/,
    animal: 'Z3866',
    from: '2007-10-25',
    to: '2008-10-22',
    fastest: 80,
    ends: [-19.4, 23.6, 20],
    medium: 'land',
    page: 'https://svs.gsfc.nasa.gov/11333/',
    words: ['Fences blocked this zebra migration from 1968 to 2004'],
  },
];

mkdirSync(CACHE, { recursive: true });
mkdirSync(OUT, { recursive: true });
const stampFile = join(CACHE, 'retrieved.txt');
if (refresh || !existsSync(stampFile))
  writeFileSync(stampFile, new Date().toISOString().slice(0, 10));
const retrieved = readFileSync(stampFile, 'utf8').trim();

async function get(url) {
  for (let attempt = 1; ; attempt++) {
    try {
      const answer = await fetch(url, {
        headers,
        signal: AbortSignal.timeout(300_000),
      });
      if (!answer.ok) throw new Error(`${answer.status}`);
      return Buffer.from(await answer.arrayBuffer());
    } catch (error) {
      if (attempt === 4)
        throw new Error(`${url} : ${error.message}`, { cause: error });
      await new Promise((wait) => setTimeout(wait, attempt * 3000));
    }
  }
}
const json = async (url) => JSON.parse((await get(url)).toString('utf8'));

/** Le seul fichier d'une archive ZIP dont le nom finit ainsi. */
function unzip(zip, suffix) {
  let end = zip.length - 22;
  while (zip.readUInt32LE(end) !== 0x06054b50) end--;
  let at = zip.readUInt32LE(end + 16);
  for (let left = zip.readUInt16LE(end + 10); left > 0; left--) {
    const name = zip.toString(
      'utf8',
      at + 46,
      at + 46 + zip.readUInt16LE(at + 28)
    );
    if (name.endsWith(suffix) && !name.startsWith('__MACOSX')) {
      const local = zip.readUInt32LE(at + 42);
      const from =
        local +
        30 +
        zip.readUInt16LE(local + 26) +
        zip.readUInt16LE(local + 28);
      return inflateRawSync(
        zip.subarray(from, from + zip.readUInt32LE(at + 20))
      );
    }
    at +=
      46 +
      zip.readUInt16LE(at + 28) +
      zip.readUInt16LE(at + 30) +
      zip.readUInt16LE(at + 32);
  }
  throw new Error(`archive sans ${suffix}`);
}

/** Une ligne d'un CSV publié, guillemets compris. */
function cells(line) {
  const out = [];
  let cell = '';
  let quoted = false;
  for (const letter of line) {
    if (letter === '"') quoted = !quoted;
    else if (letter === ',' && !quoted) {
      out.push(cell);
      cell = '';
    } else cell += letter;
  }
  out.push(cell);
  return out;
}

/** Les places de l'animal, réduites à ce qui sert, et gardées dans le cache. */
async function fixes({ id, move, file, animal, sorted }) {
  const cached = join(CACHE, `${id}.json`);
  if (!refresh && existsSync(cached))
    return JSON.parse(readFileSync(cached, 'utf8'));
  const found = await json(
    `${API}discover/search/objects?size=6&dsoType=item&query=${encodeURIComponent(`handle:"10255/move.${move}"`)}`
  );
  const item = found._embedded.searchResult._embedded.objects
    .map((one) => one._embedded.indexableObject)
    .find(({ handle }) => handle.endsWith(`/move.${move}`));
  if (!item) throw new Error(`${id} : jeu ${move} absent de Movebank`);
  const rights = item.metadata['dc.rights']?.[0]?.value ?? '';
  if (!/^(CC0 1\.0 Universal|Attribution 4\.0 International)$/.test(rights))
    throw new Error(`${id} : licence « ${rights} »`);
  const places = [];
  for (const bundle of (await json(item._links.bundles.href))._embedded
    .bundles) {
    if (bundle.name !== 'ORIGINAL') continue;
    const { bitstreams } = (
      await json(`${bundle._links.bitstreams.href}?size=50`)
    )._embedded;
    for (const one of bitstreams) {
      if (!file.test(one.name)) continue;
      let body = await get(one._links.content.href);
      if (one.name.endsWith('.zip')) body = unzip(body, '-gps.csv');
      let head = null;
      let from = 0;
      while (from < body.length) {
        let to = body.indexOf(10, from);
        if (to < 0) to = body.length;
        const line = body.toString('utf8', from, to).replace(/\r$/, '');
        from = to + 1;
        if (!head) {
          head = cells(line);
          continue;
        }
        if (!line.includes(animal)) continue;
        const row = cells(line);
        const read = (name) => row[head.indexOf(name)] ?? '';
        if (read('individual-local-identifier') !== animal) continue;
        if (read('visible') === 'false' || read('location-lat') === '')
          continue;
        // Les classes A, B et Z d'Argos n'ont pas d'erreur connue ; gardées si les auteurs ont déjà trié leurs places.
        if (!sorted && /^[ABZ]$/.test(read('argos:lc'))) continue;
        const lat = Number(read('location-lat'));
        const lon = Number(read('location-long'));
        places.push([read('timestamp').slice(0, 19), lat, lon]);
        // Une halte de la barge : son arrivée et son départ.
        if (read('end-timestamp'))
          places.push([read('end-timestamp').slice(0, 19), lat, lon]);
      }
    }
  }
  places.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const kept = { rights, places };
  writeFileSync(cached, JSON.stringify(kept));
  return kept;
}

const RAD = Math.PI / 180;
function km([, lat1, lon1], [, lat2, lon2]) {
  const half =
    Math.sin(((lat2 - lat1) * RAD) / 2) ** 2 +
    Math.cos(lat1 * RAD) *
      Math.cos(lat2 * RAD) *
      Math.sin(((lon2 - lon1) * RAD) / 2) ** 2;
  return 12742 * Math.asin(Math.min(1, Math.sqrt(half)));
}
const day = (text, origin) =>
  (Date.parse(`${text.replace(' ', 'T')}Z`) - origin) / 86_400_000;

/** Une place par jour, celle du milieu de ses relevés ; puis les sauts impossibles s'en vont. */
function daily(places, { id, from, to, fastest }) {
  const origin = Date.parse(`${from}T00:00:00Z`);
  const inside = places.filter(
    ([at]) => at.slice(0, 10) >= from && at.slice(0, 10) <= to
  );
  if (fastest === Infinity)
    return inside.map(([at, lat, lon]) => [
      Math.round(day(at, origin) * 10) / 10,
      lat,
      lon,
    ]);
  const days = new Map();
  for (const place of inside) {
    const key = place[0].slice(0, 10);
    days.set(key, [...(days.get(key) ?? []), place]);
  }
  const track = [...days].map(([key, list]) => {
    const middle = (column) =>
      list.map((one) => one[column]).sort((a, b) => a - b)[
        Math.floor(list.length / 2)
      ];
    return [Math.round(day(`${key} 00:00:00`, origin)), middle(1), middle(2)];
  });
  // Le saut le plus fort part le premier : celui de ses deux bouts dont le départ raccourcit le plus le chemin.
  const speed = (i) =>
    km(track[i - 1], track[i]) / (track[i][0] - track[i - 1][0]);
  const detour = (i) =>
    i === 0
      ? 0
      : i === track.length - 1
        ? km(track[i - 1], track[i])
        : km(track[i - 1], track[i]) +
          km(track[i], track[i + 1]) -
          km(track[i - 1], track[i + 1]);
  let dropped = 0;
  for (;;) {
    let worst = 0;
    for (let i = 1; i < track.length; i++)
      if (speed(i) > fastest && (!worst || speed(i) > speed(worst))) worst = i;
    if (!worst) break;
    track.splice(detour(worst) >= detour(worst - 1) ? worst : worst - 1, 1);
    dropped++;
  }
  if (dropped > track.length / 8)
    throw new Error(`${id} : ${dropped} places écartées, c'est trop`);
  console.log(`${id} : ${track.length} jours, ${dropped} places écartées`);
  return track;
}

/** Où lire le texte d'une page : celles de PMC refusent parfois un script, Europe PMC sert le même article pour cela. */
const readable = ({ read, page: url }) =>
  read ??
  url.replace(
    /^https:\/\/pmc\.ncbi\.nlm\.nih\.gov\/articles\/(PMC\d+)\/$/,
    'https://www.ebi.ac.uk/europepmc/webservices/rest/$1/fullTextXML'
  );

const pages = new Map();
async function page(url) {
  if (!pages.has(url)) {
    const file = join(
      CACHE,
      `page-${url.replace(/\W+/g, '-').slice(8, 90)}.html`
    );
    if (refresh || !existsSync(file)) writeFileSync(file, await get(url));
    pages.set(
      url,
      readFileSync(file, 'utf8')
        .replace(/<(script|style)[\s\S]*?<\/\1>/g, ' ')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;|&#160;/g, ' ')
        .replace(/&#39;|&rsquo;/g, '’')
        .replace(/\s+/g, ' ')
    );
  }
  return pages.get(url);
}

/** Les terres de `drift:generate`, d'un quart de degré, du sud au nord : assez pour dire qu'un animal marin n'a pas traversé un pays. */
const drift = JSON.parse(
  readFileSync(join(ROOT, 'public/assets/drift/index.json'), 'utf8')
);
const lands = await sharp(join(ROOT, 'public/assets/drift/lands.webp'))
  .extractChannel(0)
  .raw()
  .toBuffer({ resolveWithObject: true });
/** Loin dans les terres, ou loin en mer : la case et ses huit voisines ; une côte n'est ni l'une ni l'autre. */
const around = ([, lat, lon]) => {
  const { width, height } = lands.info;
  const column = Math.floor(((lon + 180) / 360) * width);
  const row = Math.floor(((lat + 90) / 180) * height);
  let count = 0;
  for (let r = row - 1; r <= row + 1; r++)
    for (let c = column - 1; c <= column + 1; c++)
      if (
        lands.data[
          Math.max(0, Math.min(height - 1, r)) * width + ((c + width) % width)
        ] > 0
      )
        count++;
  return count;
};
if (!drift.lands) throw new Error('carte des terres sans dimensions');

const travellers = [];
for (const traveller of TRAVELLERS) {
  const { id, doi, from, ends, medium, page: url, words, also } = traveller;
  const { rights, places } = await fixes(traveller);
  const track = daily(places, traveller);
  const last = track.at(-1);
  const miss = km(last, [0, ends[0], ends[1]]);
  if (miss > ends[2])
    throw new Error(`${id} : finit à ${Math.round(miss)} km de sa place`);
  if (medium) {
    const wrong = track.filter(
      (one) => around(one) === (medium === 'land' ? 0 : 9)
    ).length;
    if (wrong) throw new Error(`${id} : ${wrong} jours loin de son milieu`);
  }
  for (const source of [
    { page: readable(traveller), words },
    ...(also ? [also] : []),
  ]) {
    const text = await page(source.page);
    for (const word of source.words)
      if (!text.includes(word))
        throw new Error(`${id} : « ${word} » absent de ${source.page}`);
  }
  const far = Math.max(...track.map((one) => km(track[0], one)));
  // Le chemin d'une place tous les cinq jours au moins : les erreurs de la balise ne l'allongent pas, il reste un minimum.
  const spaced = track.filter(
    ((kept) => (one, i) =>
      i === 0 || i === track.length - 1 || one[0] - kept >= 5
        ? ((kept = one[0]), true)
        : false)(0)
  );
  let path = 0;
  for (let i = 1; i < spaced.length; i++) path += km(spaced[i - 1], spaced[i]);
  travellers.push({
    id,
    doi,
    credit: rights.startsWith('CC0') ? 'CC0' : 'CC BY 4.0',
    page: url,
    ...(also ? { also: also.page } : {}),
    start: from,
    farKm: Math.round(far),
    pathKm: Math.round(path),
    days: track.map(([at]) => at),
    lats: track.map(([, lat]) => Math.round(lat * 100) / 100),
    lons: track.map(([, , lon]) => Math.round(lon * 100) / 100),
  });
  console.log(
    `${id} : ${Math.round(last[0])} jours, le plus loin ${Math.round(far)} km, chemin ${Math.round(path)} km`
  );
}

const text = `${JSON.stringify({
  source: 'https://datarepository.movebank.org/',
  retrieved,
  travellers,
})}\n`;
const target = join(OUT, 'tracks.json');
if (check) {
  if (!existsSync(target) || readFileSync(target, 'utf8') !== text) {
    console.error('tracks.json diffère de ce que donnent les sources');
    process.exit(1);
  }
  console.log('tracks.json : à jour');
} else writeFileSync(target, text);
console.log(`tracks.json : ${Buffer.byteLength(text)} o`);
