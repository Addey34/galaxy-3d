#!/usr/bin/env node
/* global console, fetch, process */
/**
 * LES SITES D'ATTERRISSAGE DE LA LUNE ET DE MARS (lot 6, 2026-12-30) : où chaque engin s'est posé, le jour, et la finesse de l'image que
 * Galaxy sert à cet endroit. L'UAI ne nomme presque aucun de ces sites : sans ce fichier, Viking 1 ou Surveyor 1 ne se trouvaient ni dans
 * la recherche ni dans `?place=`, et leurs images fines restaient introuvables.
 *
 *   node scripts/generate-landing-sites.mjs [--check] [--refresh]
 *
 * AUCUNE POSITION N'EST ÉCRITE ICI : chacune est RELUE dans la page qui la publie (cache `.cache/landing-sites/`, `--refresh` la redemande),
 * par un motif qui capture les deux nombres ; un motif qui ne trouve rien est un échec. Lune : la table du NSSDCA, et seulement les engins
 * POSÉS que la sonde LRO a photographiés (note « d ») : Luna 9 et Luna 13 n'ont qu'une position approchée, à 10 km près ou plus, donc aucun
 * point. Mars : la table de l'ODE, les fichiers de parcours de la NASA pour Curiosity et Perseverance, un article pour
 * InSight et Zhurong, dont le RÉSUMÉ est lu dans Europe PMC (une base ouverte faite pour les programmes ; la page de l'éditeur oppose
 * un contrôle anti-robot, qu'on ne contourne pas).
 *
 * LES POINTS D'IMPACT DE LA LUNE (lot 16) viennent de la même table, même règle : la photo de LRO (note « d »). Une exception, LCROSS (note
 * « y ») : son cratère est dans une ombre perpétuelle qu'aucun appareil ne voit, sa position est mesurée par Marshall et al. 2012. Les
 * autres impacts n'ont qu'une position calculée, parfois à des dizaines de km près : aucun point.
 *
 * `imageM` est DÉRIVÉ des jeux de tuiles régionaux livrés : la finesse (m par pixel) de celui dont l'inventaire porte la tuile du site au
 * niveau le plus fin, `null` quand seule la base de la planète le montre.
 *
 * Écrit src/config/landingSites.json ; `--check` n'écrit rien et sort en code 1 si le fichier livré a dérivé.
 */
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'src/config/landingSites.json');
const CACHE = join(ROOT, '.cache/landing-sites');
const KM_PER_DEGREE = {
  moon: (1737.4 * Math.PI) / 180,
  mars: (3396.19 * Math.PI) / 180,
};

const NSSDCA = {
  label: 'NASA NSSDCA',
  url: 'https://nssdc.gsfc.nasa.gov/planetary/lunar/lunar_artifact_impacts.html',
};
const ODE = {
  label: 'NASA PDS, Orbital Data Explorer',
  url: 'https://ode.rsl.wustl.edu/mars/pagehelp/Content/Missions_Instruments/Landing_Sites.htm',
};

/** Le nom de la table du NSSDCA → le nom affiché. Une ligne absente de cette liste est un engin écarté, dit par le journal. */
const MOON_NAMES = {
  'Surveyor 1': 'Surveyor 1',
  'Surveyor 3': 'Surveyor 3',
  'Surveyor 5': 'Surveyor 5',
  'Surveyor 6': 'Surveyor 6',
  'Surveyor 7': 'Surveyor 7',
  'Apollo 11 LM descent stage': 'Apollo 11',
  'Apollo 12 LM descent stage': 'Apollo 12',
  'Apollo 14 LM descent stage': 'Apollo 14',
  'Apollo 15 LM descent stage': 'Apollo 15',
  'Apollo 16 LM descent stage': 'Apollo 16',
  'Apollo 17 LM descent stage': 'Apollo 17',
  'Luna 16': 'Luna 16',
  'Luna 17': 'Luna 17',
  'Luna 20': 'Luna 20',
  'Luna 21': 'Luna 21',
  'Luna 23': 'Luna 23',
  'Luna 24': 'Luna 24',
  "Chang'e 3": "Chang'e 3",
  "Chang'e 4": "Chang'e 4",
  "Chang'e 5": "Chang'e 5",
  "Chang'e 6": "Chang'e 6",
  'Chandrayaan 3': 'Chandrayaan-3',
  SLIM: 'SLIM',
  'Odysseus (IM-1)': 'Odysseus',
  'Blue Ghost 1': 'Blue Ghost 1',
  'Intuitive Machines 2': 'Athena (IM-2)',
};

/** Les engins qui se sont écrasés sur la Lune : même table, même usage. */
const MOON_IMPACTS = {
  'Ranger 6': 'Ranger 6',
  'Ranger 7': 'Ranger 7',
  'Ranger 8': 'Ranger 8',
  'Ranger 9': 'Ranger 9',
  'Apollo 13 S-IVB': 'Apollo 13 S-IVB',
  'Apollo 14 S-IVB': 'Apollo 14 S-IVB',
  'Apollo 15 S-IVB': 'Apollo 15 S-IVB',
  'Apollo 16 S-IVB': 'Apollo 16 S-IVB',
  'Apollo 17 S-IVB': 'Apollo 17 S-IVB',
  'LCROSS Centaur': 'LCROSS Centaur',
  'LCROSS spacecraft': 'LCROSS',
  'GRAIL A': 'GRAIL A',
  'GRAIL B': 'GRAIL B',
  LADEE: 'LADEE',
  Beresheet: 'Beresheet',
  'Longjiang 2': 'Longjiang-2',
  Vikram: 'Vikram',
  'Hakuto-R Mission 1': 'Hakuto-R 1',
  'Luna 25': 'Luna 25',
  'Hakuto-R Mission 2': 'Hakuto-R 2',
};

const epmc = (doi) =>
  `https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=DOI:%22${doi}%22&resultType=core&format=json`;

const NUMBER = '(-?\\d+(?:\\.\\d+)?)';
const ode = (heading, extra = '') =>
  new RegExp(`${heading}${extra}\\s*${NUMBER}° ([NS])\\s*${NUMBER}° E`);
/** Mars : nom, jour de l'atterrissage (UTC ; Zhurong : le jour PUBLIÉ, heure de Pékin, 14 mai en UTC), page et motif de la position. */
const MARS = [
  ['Viking 1', '1976-07-20', ODE, ode('Viking Lander 1 Landing Site')],
  ['Viking 2', '1976-09-03', ODE, ode('Viking Lander 2 Landing Site')],
  ['Mars Pathfinder', '1997-07-04', ODE, ode('Pathfinder Landing Site')],
  [
    'Spirit',
    '2004-01-04',
    ODE,
    ode('Spirit Landing Site', '.*?Cartographic Triangulation'),
  ],
  [
    'Opportunity',
    '2004-01-25',
    ODE,
    ode('Opportunity Landing Site', '.*?Cartographic Triangulation'),
  ],
  ['Phoenix', '2008-05-25', ODE, ode('Phoenix Landing Site')],
  [
    'Curiosity',
    '2012-08-06',
    {
      label: 'NASA/JPL-Caltech, Curiosity',
      url: 'https://mars.nasa.gov/mmgis-maps/MSL/Layers/json/MSL_waypoints.json',
    },
    'first-waypoint',
  ],
  [
    'InSight',
    '2018-11-26',
    {
      label: 'Golombek et al. 2020',
      url: 'https://doi.org/10.1029/2020EA001248',
      read: epmc('10.1029/2020EA001248'),
    },
    new RegExp(`lander is located at ${NUMBER}°([NS]), ${NUMBER}°E`),
  ],
  [
    'Perseverance',
    '2021-02-18',
    {
      label: 'NASA/JPL-Caltech, Perseverance',
      url: 'https://mars.nasa.gov/mmgis-maps/M20/Layers/json/M20_waypoints.json',
    },
    'first-waypoint',
  ],
  [
    'Zhurong',
    '2021-05-15',
    {
      label: 'Localization and Surface Characterization by Zhurong (2021)',
      url: 'https://doi.org/10.21203/rs.3.rs-836162/v1',
      read: epmc('10.21203/rs.3.rs-836162/v1'),
    },
    new RegExp(`${NUMBER}° ?E, ${NUMBER}° ?N`),
  ],
];

const nmc = (id) =>
  `https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=${id}`;
/** Où chaque jour est PUBLIÉ : le texte cité doit s'y trouver, sinon le script échoue. */
const MARS_DAY = {
  'Viking 1': [nmc('1975-075C'), 'separated from the orbiter on 20 July'],
  'Viking 2': [nmc('1975-083C'), 'separated from the orbiter on 3 September'],
  'Mars Pathfinder': [
    nmc('1996-068A'),
    'impacted at 16:56:55 UT (12:56:55 p.m. EDT) on 4 July 1997',
  ],
  Spirit: [
    nmc('2003-027A'),
    'landing took place at 04:35 UT on 4 January 2004',
  ],
  Opportunity: [nmc('2003-032A'), 'atmospheric entry on 25 January 2004'],
  Phoenix: [nmc('2007-034A'), 'landing on Mars on 25 May 2008'],
  Curiosity: [nmc('2011-070A'), '05:32 UTC (1:32 EDT) on 6 August'],
  InSight: [nmc('2018-042A'), 'region on 26 November 2018'],
  Perseverance: [nmc('2020-052A'), 'landing took place on 18 February 2021'],
  Zhurong: [
    epmc('10.1038/s41598-021-00647-2'),
    'landed on Mars on February 18 and May 15, 2021',
  ],
};

const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');

/** Une page, en cache par l'empreinte de son adresse, réduite à son texte. */
async function page(url) {
  mkdirSync(CACHE, { recursive: true });
  const file = join(
    CACHE,
    `${createHash('sha1').update(url).digest('hex').slice(0, 16)}.txt`
  );
  if (!existsSync(file) || refresh) {
    const response = await fetch(url, {
      headers: { 'User-Agent': 'spacecraft-catalogue/1.0 (node)' },
    });
    if (!response.ok) throw new Error(`${url} : HTTP ${response.status}`);
    writeFileSync(file, await response.text());
  }
  return readFileSync(file, 'utf8');
}

export const pageText = (html) =>
  html
    .replace(/[\r\n]+/g, ' ')
    .replace(/<\/t[rd]>/gi, ' | ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&(nbsp|#160|thinsp);/g, ' ')
    .replace(/&deg;/g, '°')
    .replace(/ +/g, ' ');

const MONTHS =
  'January February March April May June July August September October November December'.split(
    ' '
  );
export function isoDay(text) {
  const match = /^(\d{1,2}) (\w+) (\d{4})$/.exec(text.trim());
  const month = MONTHS.indexOf(match?.[2]);
  if (month < 0) throw new Error(`date illisible : ${text}`);
  return `${match[3]}-${String(month + 1).padStart(2, '0')}-${match[1].padStart(2, '0')}`;
}

const LANDED = {
  kind: /^(Crewed Landing|Soft Landing|Lander)$/,
  names: MOON_NAMES,
  notes: ['d'],
};
const CRASHED = { kind: /^Impact$/, names: MOON_IMPACTS, notes: ['d', 'y'] };

/** Les engins posés, ou écrasés, de la table du NSSDCA dont la position est mesurée (photo de LRO : note « d »). */
export function moonSites(html, { kind, names, notes } = LANDED) {
  const sites = [];
  for (const row of html.split(/<tr[^>]*>/i)) {
    const cells = row
      .split(/<td[^>]*>/i)
      .map((c) => pageText(c).replaceAll('|', '').trim());
    const at = cells.findIndex((c) => kind.test(c));
    if (at < 1) continue;
    const source = cells[at - 1];
    const name = names[source];
    const position = /^(-?[\d.]+), (-?[\d.]+)$/.exec(cells[at + 3] ?? '');
    if (!name || !position || !notes.includes(cells[at + 4])) {
      console.log(`Lune : ${source} écarté (note « ${cells[at + 4]} »)`);
      continue;
    }
    sites.push({
      name,
      lat: Number(position[1]),
      lon: Number(position[2]),
      date: isoDay(cells[at + 1]),
      source: NSSDCA,
    });
  }
  const missing = Object.values(names).filter(
    (n) => !sites.some((s) => s.name === n)
  );
  if (missing.length) throw new Error(`NSSDCA : ${missing.join(', ')} absents`);
  return sites;
}

async function marsSites() {
  const sites = [];
  for (const [name, date, source, pattern] of MARS) {
    const [dayUrl, dayText] = MARS_DAY[name];
    if (!pageText(await page(dayUrl)).includes(dayText))
      throw new Error(`${name} : le jour n'est plus publié à ${dayUrl}`);
    const raw = await page(source.read ?? source.url);
    let lat;
    let lon;
    if (pattern === 'first-waypoint') {
      const [first] = JSON.parse(raw).features;
      ({ lat, lon } = first.properties);
      if (first.properties.dist_total_m !== 0)
        throw new Error(`${name} : le premier point n'est pas le départ`);
    } else {
      const m = pattern.exec(pageText(raw));
      if (!m) throw new Error(`${name} : position introuvable à ${source.url}`);
      if (m.length === 3) [lon, lat] = [Number(m[1]), Number(m[2])];
      else {
        lat = Number(m[1]) * (m[2] === 'S' ? -1 : 1);
        lon = Number(m[3]);
      }
    }
    sites.push({
      name,
      lat: Number(lat.toFixed(5)),
      lon: Number(lon.toFixed(5)),
      date,
      source: { label: source.label, url: source.url },
    });
  }
  return sites;
}

/** La finesse, en mètres par pixel, de l'image régionale qui montre ce point, ou `null`. */
export function imageMetres(body, lat, lon) {
  const signed = lon > 180 ? lon - 360 : lon;
  const dir = join(ROOT, 'src/registry/products/tilesets');
  let best = null;
  for (const file of readdirSync(dir)) {
    const fiche = JSON.parse(readFileSync(join(dir, file), 'utf8'));
    if (!fiche.regional || fiche.body !== body) continue;
    const inventory = join(
      ROOT,
      'scripts/pending-publication',
      fiche.id,
      'objects.json'
    );
    const level = fiche.service.maxLevel;
    const deg = 180 / 2 ** level;
    const tile = `${level}/${Math.floor((90 - lat) / deg)}/${Math.floor((signed + 180) / deg)}.jpg`;
    const [w, s, e, n] = fiche.coverage.bbox;
    const covered = existsSync(inventory)
      ? // Une tuile complétée par la carte générale (`share`) ne prouve pas que l'image montre CE point.
        JSON.parse(readFileSync(inventory, 'utf8')).objects.some(
          (o) => o.share === undefined && o.path.endsWith(`/${tile}`)
        )
      : signed > w && signed < e && lat > s && lat < n;
    if (!covered) continue;
    const metres = Math.round(
      (KM_PER_DEGREE[body] * 1000) / fiche.publishedPixelsPerDegree
    );
    best = best === null ? metres : Math.min(best, metres);
  }
  return best;
}

const table = await page(NSSDCA.url);
const bodies = { moon: moonSites(table), mars: await marsSites() };
const impacts = { moon: moonSites(table, CRASHED) };
for (const [body, sites] of [
  ...Object.entries(bodies),
  ...Object.entries(impacts),
]) {
  sites.sort(
    (a, b) => a.date.localeCompare(b.date) || a.name.localeCompare(b.name)
  );
  for (const site of sites) site.imageM = imageMetres(body, site.lat, site.lon);
  console.log(
    `${body} : ${sites.length} sites, ${sites.filter((s) => s.imageM).length} sous une image fine ; sans : ${sites
      .filter((s) => !s.imageM)
      .map((s) => s.name)
      .join(', ')}`
  );
}
const text = `${JSON.stringify({ generatedBy: 'pnpm landings:generate', bodies, impacts }, null, 2)}\n`;
if (check) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text) {
    console.error(
      'src/config/landingSites.json a dérivé : pnpm landings:generate'
    );
    process.exit(1);
  }
} else writeFileSync(OUT, text);
