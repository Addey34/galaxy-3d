#!/usr/bin/env node
/* global AbortSignal, console, fetch, process */
/**
 * CE QUE TROIS ROVERS ONT MESURÉ EN REGARDANT LE SOLEIL (lot 55) : l'épaisseur optique de l'air de Mars au-dessus d'eux, jour martien par
 * jour martien → `public/assets/mars-sky/rovers.json`. Un filtre à 880 nm, le disque du Soleil photographié : plus il pâlit, plus l'air est chargé.
 *
 * Sources :
 *   - Opportunity et Spirit, caméra Pancam : archive PDS du nœud de géosciences (Lemmon), domaine public ;
 *   - Curiosity, caméra Mastcam : Lemmon 2024, Mendeley Data, CC BY 4.0 (licence relue à chaque téléchargement) ;
 *   - l'énergie d'Opportunity en juin 2018 : quatre couples épaisseur-énergie donnés par son équipe à la Planetary Society. Chaque phrase est
 *     cherchée dans la page lue. L'épaisseur de 10,8 n'est PAS dans l'archive, qui s'arrête au 5 juin : elle reste à part.
 *
 * Un jour garde la MÉDIANE de ses mesures. Sa date vient de l'horloge de l'engin (nom de l'image) pour Pancam, du midi moyen de Mars pour
 * Mastcam, et la longitude solaire écrite par la source est confrontée à celle de la date : 0,6 degré au pire, environ un jour.
 *
 * Le fichier de Curiosity se prend à la main (Mendeley refuse les scripts) ; son empreinte est confrontée à celle que le dépôt publie.
 *
 * `--refresh` relit les sources, `--check` compare le fichier livré. Cache : `.cache/mars-sky/`.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/mars-sky');
const OUT = join(ROOT, 'public/assets/mars-sky/rovers.json');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');

const PDS =
  'https://pds-geosciences.wustl.edu/mer/mer1_mer2-m-pancam-5-atmos-opacity-v1/merao_1xxx/data/';
const MENDELEY =
  'https://data.mendeley.com/public-api/datasets/tbh3pg39xc/files?folder_id=root&version=3';
const MENDELEY_DOI = '10.17632/tbh3pg39xc.3';
const STORY =
  'https://www.planetary.org/articles/06-mer-update-planet-encircling-dust-cloud';

const SOL_MS = 88_775_244.09;
/** Origine de l'horloge des engins de la NASA, en temps universel. */
const J2000_MS = Date.UTC(2000, 0, 1, 11, 58, 55, 816);
const TT_MINUS_UTC_S = 67.184;

const ROVERS = [
  {
    id: 'Opportunity',
    file: '1tau880_5106_20181207a.tab',
    url: `${PDS}1tau880_5106_20181207a.tab`,
    clock: true,
    /** L'étiquette de l'archive dit la dernière image : le témoin de l'horloge, qui a dérivé de 4 minutes en quatorze ans. */
    last: '2018-06-05T13:03:59Z',
    atLeast: 8000,
  },
  {
    id: 'Spirit',
    file: '2tau880_2209_20110214a.tab',
    url: `${PDS}2tau880_2209_20110214a.tab`,
    clock: true,
    last: null,
    atLeast: 4000,
  },
  {
    id: 'Curiosity',
    file: 'msl880.txt',
    /** Mendeley refuse le téléchargement à un script (403) : à prendre dans un navigateur, l'empreinte publiée le vérifie. */
    byHand: 'msl-tau-880-arch-3953.txt',
    clock: false,
    /** Atterrissage, et longitude est : son jour martien 0. */
    landed: '2012-08-06T05:17:57Z',
    lon: 137.44163,
    last: null,
    atLeast: 1900,
  },
];

/** Les jours où l'équipe a donné l'épaisseur ET l'énergie, avec la phrase qui le dit. */
const ENERGY = [
  {
    date: '2018-06-02',
    tau: 0.6,
    wattHours: 645,
    said: 'On June 2 nd , Opportunity sent home a report that showed the atmospheric opacity or Tau to be 0.6, “about normal for this time of year,” said Callas. The rover was generating 645 watt-hours',
  },
  {
    date: '2018-06-03',
    tau: 1.5,
    wattHours: 468,
    said: 'sol, 5105 (June 3, 2018), Opportunity carried out the last sol of the pre-storm planned weekend plan, but reported that she only produced 468 watt-hours of power, about 100 watt-hours less of energy than the previous Martian day. The Tau jumped to 1.5',
  },
  {
    date: '2018-06-04',
    tau: 2.1,
    wattHours: 345,
    said: 'The Tau rose to a little over 2.1 on Sol 5106 (June 4, 2018), reported Lemmon, while the rover’s energy production dropped to 345 watt-hours',
  },
  {
    date: '2018-06-10',
    tau: 10.8,
    wattHours: 22,
    said: 'the Tau she recorded was over the top at 10.8, a record high for atmospheric opacity measurements on Mars, and her power levels dropped to a stunning low of ~22 watt hours',
  },
];

const fail = (message) => {
  console.error(`REFUSÉ : ${message}`);
  process.exit(1);
};
const ask = async (url) => {
  const answer = await fetch(url, {
    headers: { 'user-agent': 'small-body-catalogue/1.0' },
    signal: AbortSignal.timeout(120_000),
  });
  if (!answer.ok) fail(`${url} : ${answer.status}`);
  return answer.text();
};
const stampFile = join(CACHE, 'retrieved.json');
const stamps = existsSync(stampFile)
  ? JSON.parse(readFileSync(stampFile, 'utf8'))
  : {};
const cached = async (name, url) => {
  const file = join(CACHE, name);
  if (refresh || !existsSync(file) || !stamps[name]) {
    const text = await ask(url);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, text);
    stamps[name] = new Date().toISOString().slice(0, 10);
    writeFileSync(stampFile, JSON.stringify(stamps, null, 2));
  }
  return readFileSync(file, 'utf8');
};

/** Un fichier pris à la main, comparé à l'empreinte que son dépôt publie. */
const taken = async ({ file, byHand }) => {
  const path = join(CACHE, file);
  if (!existsSync(path))
    fail(
      `${byHand} : à télécharger sur https://doi.org/${MENDELEY_DOI}, puis à poser en ${path}`
    );
  const listed = JSON.parse(await cached('mendeley-files.json', MENDELEY)).find(
    (f) => f.filename === byHand
  );
  const text = readFileSync(path);
  const hash = createHash('sha256').update(text).digest('hex');
  if (listed?.content_details.sha256_hash !== hash)
    fail(`${byHand} : ce n'est pas le fichier publié`);
  return text.toString('utf8');
};

const median = (values) => {
  const v = [...values].sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};

/** Longitude solaire de Mars, en degrés (Allison et McEwen 2000, termes principaux). */
function solarLongitude(ms) {
  const days = (ms / 1000 + TT_MINUS_UTC_S) / 86_400 + 2_440_587.5 - 2_451_545;
  const rad = Math.PI / 180;
  const M = (19.3871 + 0.52402073 * days) * rad;
  const fiction = 270.3871 + 0.524038496 * days;
  return (
    fiction +
    (10.691 + 3e-7 * days) * Math.sin(M) +
    0.623 * Math.sin(2 * M) +
    0.05 * Math.sin(3 * M) +
    0.005 * Math.sin(4 * M)
  );
}
const wrapped = (deg) => ((((deg + 180) % 360) + 360) % 360) - 180;

/** Le milieu de la nuit qui ouvre le jour martien 0 de cet engin, d'après l'heure moyenne de Mars. */
function midnightOfSolZero({ landed, lon }) {
  const ms = Date.parse(landed);
  const marsDate =
    ((ms / 1000 + TT_MINUS_UTC_S) / 86_400 + 2_440_587.5 - 2_405_522.0028779) /
      1.0274912517 +
    lon / 360;
  return ms - (marsDate - Math.floor(marsDate)) * SOL_MS;
}

function readRover(rover, text) {
  const rows = [];
  for (const line of text.split(/\r?\n/)) {
    const cells = line.split(',').map((c) => c.trim().replaceAll('"', ''));
    if (
      rover.clock ? !/^[12]P\d{9}/.test(line.slice(1)) : !/^\d{4}M/.test(line)
    )
      continue;
    const [id] = cells;
    const at = Number(cells[rover.clock ? 3 : 1]);
    const ls = Number(cells[rover.clock ? 1 : 2]);
    const tau = Number(cells[rover.clock ? 6 : 3]);
    if (![at, ls, tau].every(Number.isFinite))
      fail(`ligne illisible : ${line}`);
    rows.push({
      at,
      ls,
      tau,
      ms: rover.clock ? J2000_MS + Number(id.slice(2, 11)) * 1000 : null,
    });
  }
  if (rows.length < rover.atLeast)
    fail(`${rover.id} : ${rows.length} lignes, ${rover.atLeast} attendues`);
  if (
    rover.last &&
    Math.abs(Math.max(...rows.map((r) => r.ms)) - Date.parse(rover.last)) >
      300_000
  )
    fail(`${rover.id} : l'horloge ne retombe pas sur la dernière image`);

  const startMs = rover.clock
    ? median(rows.map((r) => r.ms - r.at * SOL_MS))
    : midnightOfSolZero(rover);
  let worstLs = 0;
  let worstClock = 0;
  for (const row of rows) {
    const ms = startMs + row.at * SOL_MS;
    // L'heure vraie du Soleil va de 51 minutes de retard à 40 d'avance sur l'heure moyenne au cours de l'année de Mars.
    if (row.ms !== null)
      worstClock = Math.max(worstClock, Math.abs(row.ms - ms) / 60_000);
    worstLs = Math.max(
      worstLs,
      Math.abs(wrapped(solarLongitude(row.ms ?? ms) - row.ls))
    );
  }
  if (worstLs > 0.6 || worstClock > 91)
    fail(`${rover.id} : ${worstLs} degrés, ${worstClock} minutes d'écart`);

  const bySol = new Map();
  for (const { at, tau } of rows) {
    if (tau <= 0) continue;
    const sol = Math.floor(at);
    bySol.set(sol, [...(bySol.get(sol) ?? []), tau]);
  }
  const days = [...bySol].sort(([a], [b]) => a - b);
  console.log(
    `${rover.id} : ${rows.length} images, ${days.length} jours, pire jour ${Math.max(...days.map(([, v]) => median(v)))}, ` +
      `${worstLs.toFixed(2)} degré et ${worstClock.toFixed(0)} min d'écart au pire`
  );
  return {
    id: rover.id,
    /** Minuit du jour compté 0 dans ce fichier. */
    startMs: Math.round(startMs),
    /** Le nom du premier jour selon l'équipe : 1 pour les deux jumeaux, 0 pour Curiosity. */
    firstSolName: rover.clock ? 1 : 0,
    images: rows.filter((r) => r.tau > 0).length,
    // Écart au jour précédent, puis épaisseur en millièmes.
    days: days.map(([sol, taus], i) => [
      sol - (i ? days[i - 1][0] : 0),
      Math.round(median(taus) * 1000),
    ]),
  };
}

const licence = JSON.parse(
  await cached('cite.json', `https://api.datacite.org/dois/${MENDELEY_DOI}`)
).data.attributes.rightsList.some((r) => r.rightsIdentifier === 'cc-by-4.0');
if (!licence) fail('le jeu de Curiosity ne dit plus CC BY 4.0');

const rovers = [];
for (const rover of ROVERS)
  rovers.push(
    readRover(
      rover,
      await (rover.byHand ? taken(rover) : cached(rover.file, rover.url))
    )
  );

const story = (await cached('pl2.html', STORY))
  .replace(/<[^>]*>/g, ' ')
  .replace(/&nbsp;|&#160;/g, ' ')
  .replace(/&#8220;|&ldquo;/g, '“')
  .replace(/&#8221;|&rdquo;/g, '”')
  .replace(/&#8217;|&#x27;|&rsquo;/g, '’')
  .replace(/\s+/g, ' ');
for (const { said, tau, wattHours } of ENERGY) {
  if (!story.includes(said)) fail(`phrase absente : ${said}`);
  if (!said.includes(String(tau)) || !said.includes(String(wattHours)))
    fail(`nombre absent de sa phrase : ${said}`);
}

const text = `${JSON.stringify(
  {
    asOf: Object.values(stamps).sort().at(-1),
    sources: {
      mer: PDS.replace('data/', ''),
      msl: `https://doi.org/${MENDELEY_DOI}`,
      energy: STORY,
    },
    wavelengthNm: 880,
    solMs: SOL_MS,
    rovers,
    energy: ENERGY.map(({ date, tau, wattHours }) => ({
      date,
      tau,
      wattHours,
    })),
  },
  null,
  1
)
  .replace(/\[\s+(\d+),\s+(\d+)\s+\]/g, '[$1,$2]')
  .replace(/\],\s+\[/g, '],[')}\n`;
if (check) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text)
    fail('public/assets/mars-sky/rovers.json a dérivé');
  console.log('public/assets/mars-sky/rovers.json à jour');
} else {
  mkdirSync(join(OUT, '..'), { recursive: true });
  writeFileSync(OUT, text);
  console.log(`écrit : ${text.length} octets`);
}
