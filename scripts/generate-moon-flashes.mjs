#!/usr/bin/env node
/* global AbortSignal, Buffer, console, fetch, process */
/**
 * LES ÉCLAIRS D'IMPACT SUR LA LUNE (lot 62) : les cailloux vus frapper sa nuit, filmés depuis la Terre, et trois cratères nés sous nos yeux
 * → `public/assets/moon-flashes/flashes.json`.
 *
 * Trois sources :
 *   - la liste du bureau des météoroïdes de la NASA (MEO, 443 éclairs, 2005 à 2020, domaine public, tableau dans un PDF) ;
 *   - NELIOTA, l'observatoire d'Athènes (Liakos et al. 2024, A&A 687, A14, CC BY 4.0 : 113 éclairs CONFIRMÉS, avec la masse du caillou et la
 *     taille du trou, chacune entre deux bornes ; les suspects ne sont pas pris). Les tables se lisent dans la version d'arXiv ;
 *   - les cratères retrouvés par l'appareil photo de la sonde LRO : chaque nombre est cherché, avec sa phrase, dans la page lue.
 *
 * TÉMOINS, sans lesquels rien n'est écrit : les comptes des deux listes ; un éclair que la NASA place près d'un cratère nommé tombe à moins
 * de `FAR_DEG` de ce cratère à l'UAI (quatre se contredisent et sont laissés de côté). Que le lieu était dans la nuit à cet instant, et que
 * la pluie nommée était active, c'est `core/moonFlashes.test.ts` qui le vérifie, sur le fichier livré.
 *
 * `--refresh` relit les sources, `--check` compare le fichier livré. Cache : `.cache/moon-flashes/`. Demande `pdftotext`.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/moon-flashes');
const OUT = join(ROOT, 'public/assets/moon-flashes/flashes.json');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');

const PAGE =
  'https://www.nasa.gov/meteoroid-environment-office/lunar-impact-monitoring/lunar-impacts/';
const LIST =
  'https://www3.nasa.gov/sites/default/files/atoms/files/alamo_lunar_impact_observations443.pdf';
const NELIOTA = 'https://arxiv.org/html/2403.19613v1';
/** Les reliefs de LROC, un dossier par lieu (NASA PDS, domaine public). */
const DTM =
  'https://pds.mcp.nasa.gov/data/store/img/lunar_reconnaissance_orbiter/pds4/lroc/lro-l-lroc-5-rdr/LROLRC_2001/DATA/SDP/NAC_DTM/';
const MOON_KM = 1737.4;
const NASA_FLASHES = 443;
const ATHENS_FLASHES = 113;
/** Au-delà, la place imprimée et le cratère nommé à côté ne parlent pas du même endroit, degrés. */
const FAR_DEG = 12;

const SAID_RATE =
  'the total lunar surface is bombarded with 7.4 sporadic meteoroids per hour';

/** Les cratères neufs : ce que disent les pages, mot pour mot. `flash` : l'instant de l'éclair, s'il y en a eu un de vu. */
const CRATERS = [
  {
    id: 'march-2013',
    grid: 'MARCH17/NAC_DTM_MARCH17_E207N3357',
    lat: 20.7135,
    lon: -24.3302,
    metres: 18,
    kilograms: 16,
    flash: { at: '2013-03-17T03:50:54.3Z', nasa: 296 },
    page: 'https://lroc.im-ldi.com/posts/770',
    said: [
      'coordinates 20.7135°N, 335.6698°E',
      'The newly formed crater is 18 meters (59 feet) in diameter',
    ],
    paper: {
      arxiv: '1404.6458',
      title: 'Suggs et al., 2014',
      said: [
        'March 17, 2013 at 03:50:54.312 UTC',
        'the impactor kinetic energy was 5.4 109 J and the impactor mass was 16 kg',
      ],
    },
  },
  {
    id: 'september-2013',
    grid: 'SEPTIMPACT/NAC_DTM_SEPTIMPACT_E172S3396',
    // La page arrondit au millième (30 m, la largeur du trou) : la place exacte se lit sur l'image livrée, 25 m plus au nord.
    lat: -17.1662,
    lon: -20.4015,
    metres: 34,
    kilograms: 450,
    // L'éclair vient d'Espagne (MIDAS), il n'est dans aucune des deux listes.
    flash: { at: '2013-09-11T20:07:28.7Z', seconds: 8.3, by: 'spain' },
    page: 'https://lroc.im-ldi.com/posts/810',
    said: [
      'the new crater is ~34 meters (112 feet) in diameter and is located at 17.167°S, 339.599°E',
    ],
    paper: {
      arxiv: '1402.5490',
      title: 'Madiedo et al., 2014',
      said: [
        'On 2013 September 11 at 20h07m28.68',
        'which lasted about 8.3 seconds',
        'impactor mass would be of about 450 kg for the sporadic meteoroid',
      ],
    },
  },
  {
    id: 'mcgetchin',
    name: 'McGetchin',
    grid: 'MCGETCHIN03/NAC_DTM_MCGETCHIN03_E014N0671',
    lat: 1.3536,
    lon: 67.1765,
    metres: 222,
    depthMetres: 43,
    born: { from: '2024-04', to: '2024-05' },
    page: 'https://lroc.im-ldi.com/images/1501',
    said: [
      'sometime between April and May 2024: a new 222-m-diameter crater formed! The crater (1.3536°N, 67.1765°E)',
      'an average diameter of 222 meters, a depth of 43 meters',
    ],
  },
];

/** Comment la NASA écrit une pluie → le code de l'UAI. Absent : pluie non nommée. Les Bootides et les Aurigides, le code du jour. */
const SHOWERS = {
  Geminid: 'GEM',
  Taurid: 'TAU',
  Orionid: 'ORI',
  Lyrid: 'LYR',
  Leonid: 'LEO',
  'S. Delta Aquariid': 'SDA',
  Quadrantid: 'QUA',
  'Virginid Complex': 'VIR',
  'Eta Aquariid': 'ETA',
  'eta-Lyrid': 'ELY',
  Perseid: 'PER',
  Bootid: 'JBO',
  Aurigid: 'AUR',
};
/** `Unk` : inconnue. `Shower` : un jour de pluie, laquelle n'est pas dit. */
const UNNAMED = new Set(['Unk', 'Shower']);
const MONTHS = 'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ');

const fail = (message) => {
  console.error(`REFUSÉ : ${message}`);
  process.exit(1);
};
const stampFile = join(CACHE, 'retrieved.json');
const stamps = existsSync(stampFile)
  ? JSON.parse(readFileSync(stampFile, 'utf8'))
  : {};
const cached = async (name, url, range) => {
  const file = join(CACHE, name);
  if (refresh || !existsSync(file) || !stamps[name]) {
    const answer = await fetch(url, {
      headers: {
        'user-agent': 'small-body-catalogue/1.0',
        ...(range ? { range: `bytes=${range[0]}-${range[1]}` } : {}),
      },
      signal: AbortSignal.timeout(120_000),
    });
    if (!answer.ok || (range && answer.status !== 206))
      fail(`${url} : ${answer.status}`);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, Buffer.from(await answer.arrayBuffer()));
    stamps[name] = new Date().toISOString().slice(0, 10);
    writeFileSync(stampFile, JSON.stringify(stamps, null, 2));
  }
  return file;
};
const squeeze = (text) => text.replace(/\s+/g, ' ');
const plain = (html) =>
  squeeze(
    html
      .replace(/<(script|style|annotation)[\s\S]*?<\/\1>/g, '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&nbsp;/g, ' ')
      .replace(/&deg;|&#176;/g, '°')
      .replace(/&amp;/g, '&')
  ).trim();
const page = async (name, url) =>
  plain(readFileSync(await cached(name, url), 'utf8'));
const pdf = async (name, url) =>
  execFileSync(
    'pdftotext',
    ['-raw', '-enc', 'UTF-8', await cached(name, url), '-'],
    { encoding: 'utf8', maxBuffer: 64e6 }
  );

const RAD = Math.PI / 180;

/**
 * L'altitude du sol au bord d'un cratère neuf, mètres au-dessus de la sphère de 1 737,4 km : un seul nombre, lu par plage d'octets dans le
 * relief que LROC a tiré de deux photos (grille équirectangulaire, réels de 32 bits). À une largeur de cratère au nord, pas au fond.
 */
async function groundMetres({ id, lat, lon, metres }, grid) {
  const url = `${DTM}${grid}.IMG`;
  const label = readFileSync(
    await cached(`relief-${id}.lbl`, url, [0, 9999]),
    'latin1'
  );
  const value = (key) => {
    const found = new RegExp(`\\n\\s*${key}\\s*=\\s*(-?[\\d.]+)`).exec(label);
    return found ? Number(found[1]) : fail(`${url} : ${key} absent`);
  };
  if (
    !/MAP_PROJECTION_TYPE\s*=\s*EQUIRECTANGULAR/.test(label) ||
    !/SAMPLE_TYPE\s*=\s*PC_REAL/.test(label) ||
    value('A_AXIS_RADIUS') !== MOON_KM
  )
    fail(`${url} : étiquette inattendue`);
  const perDeg = value('MAP_RESOLUTION');
  const line = Math.floor(
    (value('MAXIMUM_LATITUDE') - lat) * perDeg - metres / value('MAP_SCALE')
  );
  const sample = Math.floor(
    (((lon + 360) % 360) - value('WESTERNMOST_LONGITUDE')) *
      perDeg *
      Math.cos(value('CENTER_LATITUDE') * RAD)
  );
  const wide = value('LINE_SAMPLES');
  if (line < 0 || line >= value('LINES') || sample < 0 || sample >= wide)
    fail(`${id} est hors de ${url}`);
  const at =
    (value('\\^IMAGE') - 1) * value('RECORD_BYTES') +
    (line * wide + sample) * 4;
  const height = readFileSync(
    await cached(`relief-${id}.bin`, url, [at, at + 3])
  ).readFloatLE(0);
  // La Lune va de -9 à +11 km ; une valeur absente vaut -3,4e38.
  if (!(Math.abs(height) < 11_000)) fail(`${id} : altitude ${height}`);
  return Math.round(height);
}
const apartDeg = (a, b) =>
  Math.acos(
    Math.min(
      1,
      Math.sin(a.lat * RAD) * Math.sin(b.lat * RAD) +
        Math.cos(a.lat * RAD) *
          Math.cos(b.lat * RAD) *
          Math.cos((a.lon - b.lon) * RAD)
    )
  ) / RAD;

const letters = (name) =>
  name
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z]/g, '');
const gazetteer = JSON.parse(
  readFileSync(join(ROOT, 'public/assets/gazetteer/moon.json'), 'utf8')
);
const official = new Map(
  gazetteer.map((place) => [letters(place.name), place])
);
/** Les repères qu'on peut citer : les cratères assez grands pour se trouver, pas leurs satellites à lettre. */
const landmarks = gazetteer.filter(
  ({ name, code, diameterKm }) =>
    code === 'AA' && diameterKm >= 20 && !/ [A-Z]{1,2}$/.test(name)
);
const nearest = (place) =>
  landmarks.reduce((best, candidate) =>
    apartDeg(place, candidate) < apartDeg(place, best) ? candidate : best
  ).name;

/** La liste de la NASA : une ligne par caméra, donc plusieurs par éclair. */
async function nasa() {
  const text = await pdf('meo-443.pdf', LIST);
  const rows = new Map();
  for (const line of text.split(/\r?\n/)) {
    const head =
      /^(\d+) (\d+)-([A-Z][a-z]{2})-(\d{4}) (\d\d:\d\d:\d\d(?:\.\d+)?) (.*)$/.exec(
        line
      );
    if (!head) {
      if (/^\d+ .*-20\d\d/.test(line)) fail(`ligne illisible : ${line}`);
      continue;
    }
    const [, id, day, month, year, clock, rest] = head;
    const place =
      /^(.*?) ([\d.]+) ?([EW]) ([\d.]+) ?([NS]) (.*?) ?([\d.]+) (?:0\.\d+|1) (?:wax|wan) /.exec(
        rest
      );
    const list = rows.get(Number(id)) ?? [];
    rows.set(Number(id), list);
    const at = `${year}-${String(MONTHS.indexOf(month) + 1).padStart(2, '0')}-${day.padStart(2, '0')}T${clock}Z`;
    list.push(
      place
        ? {
            at,
            type: place[1],
            lon: Number(place[2]) * (place[3] === 'E' ? 1 : -1),
            lat: Number(place[4]) * (place[5] === 'N' ? 1 : -1),
            region: place[6],
            seconds: Number(place[7]) / 30,
          }
        : { at }
    );
  }
  if (rows.size !== NASA_FLASHES) fail(`${rows.size} éclairs de la NASA lus`);
  let unplaced = 0;
  let contradictory = 0;
  const flashes = [];
  for (const [id, list] of rows) {
    const [first] = list.filter(({ type }) => type !== undefined);
    if (!first) {
      unplaced++;
      continue;
    }
    // Un point lumineux qui est peut-être un satellite n'est pas un impact.
    if (list.some(({ type }) => /satellite/i.test(type ?? ''))) {
      contradictory++;
      continue;
    }
    const known = official.get(letters(first.region));
    if (known && apartDeg(first, known) > FAR_DEG) {
      contradictory++;
      continue;
    }
    const doubtful = first.type.endsWith('?');
    const type = first.type.replace(/\?$/, '');
    const shower = SHOWERS[type];
    if (!shower && !UNNAMED.has(type)) fail(`pluie inconnue : ${first.type}`);
    flashes.push({
      id: `n${id}`,
      by: 'nasa',
      at: first.at.replace(/\.0Z$/, 'Z'),
      lat: first.lat,
      lon: first.lon,
      seconds:
        Math.round(Math.max(...list.map((row) => row.seconds ?? 0)) * 100) /
        100,
      near: known?.name ?? nearest(first),
      ...(shower ? { shower } : {}),
      ...(shower && doubtful ? { unsure: true } : {}),
    });
  }
  return { flashes, unplaced, contradictory };
}

/** Les tables d'Athènes : la place et la durée dans l'une, la masse et le trou dans l'autre. */
async function athens() {
  const html = readFileSync(
    await cached('neliota-2024.html', NELIOTA),
    'utf8'
  ).replace(/<annotation[\s\S]*?<\/annotation>/g, '');
  if (!plain(html).includes(SAID_RATE))
    fail("la phrase d'Athènes sur la Lune entière a changé");
  const tables = [...html.matchAll(/<table[\s\S]*?<\/table>/g)].map(([table]) =>
    [...table.matchAll(/<tr[\s\S]*?<\/tr>/g)].map(([row]) =>
      [...row.matchAll(/<t[dh][\s\S]*?<\/t[dh]>/g)].map(([cell]) => plain(cell))
    )
  );
  const body = tables
    .filter(([head]) => head?.[2] === 'Val.')
    .flatMap((table) => table.slice(2));
  const physical = new Map(
    tables
      .filter((table) => table[1]?.[1] === 'Stream' && table[1].length === 17)
      .flatMap((table) => table.slice(3))
      .map((row) => [row[0], row])
  );
  const value = (cell) => Number.parseFloat(cell.replace(/−\s*/, '-'));
  const flashes = body
    .flatMap((row) => [row.slice(0, 8), row.slice(8)])
    .filter(([id, , status]) => id && status?.startsWith('Val.'))
    .map(([id, when, , ms, , , lat, lon]) => {
      const row = physical.get(id);
      if (!row) fail(`éclair ${id} d'Athènes : pas de masse`);
      const [, year, month, day, clock] =
        /^(\d{4}) (\d\d) (\d\d) (\d\d:\d\d:\d\d\.\d)/.exec(when);
      const place = { lat: value(lat), lon: value(lon) };
      return {
        id: `a${id}`,
        by: 'athens',
        at: `${year}-${month}-${day}T${clock}Z`,
        ...place,
        seconds: Math.round(value(ms) / 10) / 100,
        near: nearest(place),
        ...(row[1] === 'spo' ? {} : { shower: row[1] }),
        // Selon la part de l'énergie qui part en lumière : de 5 pour mille à 0,5 pour mille.
        grams: [value(row[6]), value(row[14])],
        metres: [value(row[8]), value(row[16])],
      };
    });
  if (flashes.length !== ATHENS_FLASHES)
    fail(`${flashes.length} éclairs confirmés d'Athènes`);
  for (const { id, grams, metres } of flashes)
    if (!(grams[0] > 0 && grams[1] > grams[0] && metres[1] > metres[0]))
      fail(`éclair ${id} d'Athènes : bornes illisibles`);
  return flashes;
}

async function build() {
  const list = await nasa();
  const flashes = [...list.flashes, ...(await athens())];
  const craters = [];
  for (const { said, paper, page: url, flash, grid, ...crater } of CRATERS) {
    const text = await page(`crater-${crater.id}.html`, url);
    for (const sentence of said)
      if (!text.includes(sentence))
        fail(`${url} ne dit plus : « ${sentence} »`);
    if (paper) {
      const article = squeeze(
        await pdf(`${paper.arxiv}.pdf`, `https://arxiv.org/pdf/${paper.arxiv}`)
      ).replace(/[^ -~]+ ?/g, '');
      for (const sentence of paper.said)
        if (!article.includes(sentence))
          fail(`arXiv ${paper.arxiv} ne dit plus : « ${sentence} »`);
    }
    let seen;
    if (flash?.nasa) {
      seen = flashes.find(({ id }) => id === `n${flash.nasa}`);
      if (!seen) fail(`éclair ${flash.nasa} absent`);
    } else if (flash) {
      seen = {
        id: crater.id,
        by: flash.by,
        at: flash.at,
        lat: crater.lat,
        lon: crater.lon,
        seconds: flash.seconds,
        near: nearest(crater),
      };
      flashes.push(seen);
    }
    craters.push({
      ...crater,
      groundMetres: await groundMetres(crater, grid),
      near: nearest(crater),
      ...(seen ? { flash: seen.id } : {}),
      url,
      ...(paper
        ? {
            paper: {
              title: paper.title,
              url: `https://arxiv.org/abs/${paper.arxiv}`,
            },
          }
        : {}),
    });
  }
  flashes.sort((a, b) => a.at.localeCompare(b.at));
  flashes.forEach((flash, i) => {
    const before = flashes[i - 1];
    if (before && Date.parse(flash.at) - Date.parse(before.at) < 1000)
      fail(`deux fois le même éclair : ${before.id} et ${flash.id}`);
  });
  const meo = list.flashes;
  console.log(
    `NASA ${NASA_FLASHES} (${meo.length} placés, ${list.unplaced} sans place, ${list.contradictory} écartés), Athènes ${ATHENS_FLASHES}, ${craters.length} cratères`
  );
  return {
    retrieved: Object.values(stamps).sort().at(-1),
    sources: {
      nasa: {
        title: 'Lunar Impact Monitoring',
        publisher: 'NASA Meteoroid Environment Office',
        url: PAGE,
      },
      athens: {
        title: 'NELIOTA',
        publisher: 'Liakos et al., 2024',
        url: 'https://doi.org/10.1051/0004-6361/202449542',
        licence: 'CC BY 4.0',
        licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
      },
    },
    counts: {
      nasa: NASA_FLASHES,
      nasaPlaced: meo.length,
      unplaced: list.unplaced,
      setAside: list.contradictory,
      athens: ATHENS_FLASHES,
    },
    /** Hors des pluies, sur toute la Lune, par heure (Liakos et al. 2024). */
    perHour: 7.4,
    craters,
    flashes,
  };
}

const text = `${JSON.stringify(await build())}\n`;
if (check) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text)
    fail('public/assets/moon-flashes/flashes.json est périmé');
  console.log('public/assets/moon-flashes/flashes.json à jour');
} else {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, text);
  console.log(`écrit : ${text.length} o`);
}
