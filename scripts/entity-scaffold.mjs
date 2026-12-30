#!/usr/bin/env node
/* global URL, console, fetch, process */
/**
 * AMORCER DES LUNES : une liste de noms en entrée, des fiches complètes en sortie (`pnpm entity:scaffold`, 2026-12-29).
 *
 *   pnpm entity:scaffold Himalia Elara            par leur nom anglais, celui de l'UAI, ou leur code Horizons
 *   pnpm entity:scaffold --small-bodies r.json    des petits corps, par leur recette (`small-body-scaffold.mjs`)
 *   pnpm entity:scaffold --spacecraft r.json      des sondes, par leur recette (`spacecraft-scaffold.mjs`)
 *   pnpm entity:scaffold --dry Himalia            imprime la fiche, n'écrit rien (son fichier de positions doit déjà exister)
 *
 * Dans l'ordre : le code de la lune dans la liste d'Horizons (`COMMAND='MB'`), ses lignes dans les tables du JPL et du NSSDCA, son
 * pôle dans le noyau de l'UAI, ses noms par les liens interlangues de Wikipédia, ses positions par
 * `generate-horizons-ephemerides.mjs`, au pas que `measure-ephemeris-step.mjs` mesure. La fiche est construite par
 * `lib/moon-record.mjs`, qui écrit la raison de ce qu'aucune table ne publie. Puis les fichiers dérivés sont rejoués.
 *
 * Coupé en route (réseau, source muette), il se relance avec la même commande : une cible déjà écrite et un fichier de positions déjà
 * téléchargé ne sont pas refaits.
 *
 * Ce qu'il ne fait PAS : chercher une forme ou une carte publiées, ni juger une description. Une fiche amorcée se relit.
 * Le monde naît TARDIF (`"startup": false`) : il ne coûte rien au démarrage.
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CACHE_DIR, cacheKey, stampNow } from './fact-source-cache.mjs';
import {
  HORIZONS_LIST_URL,
  horizonsMoons,
  horizonsRows,
} from './lib/horizons-list.mjs';
import { insertMember, replaceList } from './lib/json-text.mjs';
import { moonRecord } from './lib/moon-record.mjs';
import {
  JPL_ELEMENTS_URL,
  JPL_PHYSICAL_URL,
  meanElements,
  NSSDCA_MOON_SHEETS,
  nssdcaMoonSheet,
  physicalParameters,
  tableRows,
} from './lib/moon-tables.mjs';
import { REGISTRY_CONFIG } from './lib/registry-config.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const HORIZONS = 'https://ssd.jpl.nasa.gov/api/horizons.api';
const DISCOVERY_URL = 'https://ssd.jpl.nasa.gov/sats/discovery.html';
/** Un client sans nom de projet : ces requêtes ne disent pas qui les fait. */
const HEADERS = { 'User-Agent': 'moon-catalogue-builder/1.0 (node)' };

/**
 * Les lunes dont les collections de formes du PDS lues le 2026-09-29 (`src/config/shapeModelGaps.ts`) portent un modèle : il reste à
 * l'importer, dès que l'archive laisse prendre le fichier. Celles que Cassini a vues sont dans un jeu à part. Aucune autre lune n'y est.
 */
const STOOKE = 'EAR_A_5_DDR_STOOKE_SHAPE_MODELS_V2_0';
const CASSINI =
  'saturn_satellite_shape_models_V1_0 (PDS SBN, doi:10.26033/ewy3-jy61)';
const SHAPE_PUBLISHED = {
  thebe: STOOKE,
  larissa: STOOKE,
  phoebe: 'multi_mission (PDS SBN)',
  ...Object.fromEntries(
    [
      'pan',
      'daphnis',
      'atlas',
      'prometheus',
      'pandora',
      'epimetheus',
      'janus',
      'telesto',
      'calypso',
      'helene',
    ].map((moon) => [moon, CASSINI])
  ),
};

const args = process.argv.slice(2);
if (args.includes('--spacecraft')) {
  await import('./spacecraft-scaffold.mjs');
  process.exit(0);
}
if (args.includes('--small-bodies')) {
  await import('./small-body-scaffold.mjs');
  process.exit(0);
}
const dry = args.includes('--dry');
const wanted = args.filter((arg) => !arg.startsWith('--'));
if (wanted.length === 0) {
  console.error('usage : pnpm entity:scaffold [--dry] <lune> [<lune> …]');
  process.exit(1);
}

const path = (file) => `${ROOT}${file}`;
const read = (file) => readFileSync(path(file), 'utf8');
const json = (file) => JSON.parse(read(file));
const node = (...argv) =>
  execFileSync(process.execPath, argv, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    maxBuffer: 64 * 1024 * 1024,
  });

/** Le cache du relevé des faits : la fiche et le relevé lisent donc la MÊME réponse, à la même date. */
async function cached(url, valid) {
  const file = `${CACHE_DIR}/${cacheKey(url)}.txt`;
  if (existsSync(file)) return readFileSync(file, 'utf8');
  const response = await fetch(url, { headers: HEADERS });
  const text = await response.text();
  if (!response.ok || !valid.test(text))
    throw new Error(`${url} : HTTP ${response.status}, réponse inattendue`);
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(file, text);
  stampNow(file);
  return text;
}

const horizonsUrl = (parameters) =>
  `${HORIZONS}?${Object.entries({ format: 'text', ...parameters })
    .map(([key, value]) => `${key}=${encodeURIComponent(value)}`)
    .join('&')}`;

const GRID_START = new Date('1900-01-01T00:00:00Z');
const GRID_DAYS = 4;

/** Les bornes que sert Horizons, ou rien quand il sert 1900-2101 : dates lues dans ses refus, resserrées au jour plein. */
async function coverage(naif, parent) {
  const ask = async (day) => {
    const next = new Date(day.getTime() + 86_400_000);
    const iso = (d) => d.toISOString().slice(0, 10);
    const response = await fetch(
      horizonsUrl({
        COMMAND: `'${naif}'`,
        OBJ_DATA: "'NO'",
        EPHEM_TYPE: "'VECTORS'",
        CENTER: `'500@${Math.floor(naif / 100)}99'`,
        START_TIME: `'${iso(day)}'`,
        STOP_TIME: `'${iso(next)}'`,
        STEP_SIZE: "'1 d'",
      }),
      { headers: HEADERS }
    );
    const text = await response.text();
    if (text.includes('$$SOE')) return null;
    const bound =
      /No ephemeris for target ".*" (prior to|after) A\.D\. (\d{4})-([A-Z]{3})-(\d{2})/.exec(
        text
      );
    if (!bound)
      throw new Error(`${naif} (${parent}) : réponse d'Horizons illisible`);
    const [, side, year, month, date] = bound;
    const at = new Date(`${date} ${month} ${year} 00:00:00 UTC`);
    at.setUTCDate(at.getUTCDate() + (side === 'after' ? -1 : 1));
    // Sur la grille de 4 jours des autres fichiers : tous les éléments de repli sont pris au même jour.
    const days = Math.round((at - GRID_START) / 86_400_000);
    if (side !== 'after')
      at.setUTCDate(
        at.getUTCDate() + ((GRID_DAYS - (days % GRID_DAYS)) % GRID_DAYS)
      );
    return iso(at);
  };
  const [startTime, stopTime] = await Promise.all([
    ask(GRID_START),
    ask(new Date('2100-12-30T00:00:00Z')),
  ]);
  return {
    ...(startTime ? { startTime } : {}),
    ...(stopTime ? { stopTime } : {}),
  };
}

/**
 * Les articles de TOUTES les lunes, une requête par langue : l'API prend 50 titres à la fois, et refuse qui l'interroge lune par lune
 * (mesuré le 2026-12-29 à la trente-cinquième).
 */
async function wikipediaPages(names) {
  const pages = new Map(names.map((name) => [name, { titles: {} }]));
  for (const lang of ['fr', 'es', 'pt'])
    for (let from = 0; from < names.length; from += 50) {
      const asked = names.slice(from, from + 50);
      const url = new URL('https://en.wikipedia.org/w/api.php');
      for (const [key, value] of Object.entries({
        action: 'query',
        format: 'json',
        formatversion: '2',
        prop: 'langlinks|description',
        lllang: lang,
        lllimit: '500',
        redirects: '1',
        titles: asked.map((name) => `${name} (moon)`).join('|'),
      }))
        url.searchParams.set(key, value);
      const response = await fetch(url, { headers: HEADERS });
      const text = await response.text();
      if (!response.ok || !text.startsWith('{'))
        throw new Error(`Wikipédia : HTTP ${response.status}, ${text}`);
      const { query } = JSON.parse(text);
      const moved = new Map(query.redirects?.map(({ from, to }) => [from, to]));
      for (const name of asked) {
        const title = moved.get(`${name} (moon)`) ?? `${name} (moon)`;
        const page = query.pages.find((candidate) => candidate.title === title);
        const entry = pages.get(name);
        entry.page = page;
        entry.titles[lang] = page?.langlinks?.[0]?.title;
      }
    }
  return pages;
}

/** Les articles d'une lune dans les quatre langues, et ses noms : le titre de chacun, sans son homonymie. */
function wikipedia(name, parent, firstSeen, { page, titles }) {
  const planet = parent[0].toUpperCase() + parent.slice(1);
  if (
    !page ||
    page.missing ||
    !new RegExp(`(moon|satellite) of ${planet}|${planet}'s moons`, 'i').test(
      page.description
    )
  )
    throw new Error(
      `${name} : « ${page?.title} » n'est pas l'article d'une lune de ${planet} (${page?.description ?? 'absent'})`
    );
  const link = (host, title) =>
    `https://${host}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_')).replace(/%2C/g, ',')}`;
  const bare = (text) => text?.replace(/ \([^)]*\)$/, '');
  // La règle de `scripts/display-names.mjs` : vue depuis 1990, une lune garde son nom de l'UAI partout.
  const localized = (lang) =>
    (firstSeen < 1990 ? bare(titles[lang]) : undefined) ?? name;
  return {
    names: {
      en: name,
      fr: localized('fr'),
      es: localized('es'),
      'pt-BR': localized('pt'),
    },
    wiki: {
      en: link('en', page.title),
      fr: titles.fr ? link('fr', titles.fr) : link('en', page.title),
      ...(titles.es ? { es: link('es', titles.es) } : {}),
      ...(titles.pt ? { 'pt-BR': link('pt', titles.pt) } : {}),
    },
  };
}

// ── Les sources ───────────────────────────────────────────────────────────────────────────────

const [list, physicalPage, elementsPage, discoveryPage, kernelText] =
  await Promise.all([
    cached(HORIZONS_LIST_URL, /Multiple major-bodies/),
    cached(JPL_PHYSICAL_URL, /Mean Radius/),
    cached(JPL_ELEMENTS_URL, /Laplace/),
    cached(DISCOVERY_URL, /Perrine/),
    cached(
      json('scripts/fact-source-targets.json').naifRotation.url,
      /BODY599_POLE_RA/
    ),
  ]);
const known = horizonsMoons(horizonsRows(list)).filter(({ name }) => name);
const physical = physicalParameters(physicalPage).moons;
const elements = meanElements(elementsPage);
const discoveries = new Map(
  tableRows(discoveryPage).map((cells) => [
    cells[1],
    [...(cells[3] ?? '').matchAll(/\d{4}/g)].map(Number),
  ])
);

/** Le pôle et la vitesse du noyau générique de l'UAI, ou `null`. */
function kernelRotation(naif) {
  const value = (key) =>
    new RegExp(`BODY${naif}_${key}\\s*=\\s*\\(([^)]*)\\)`)
      .exec(kernelText)?.[1]
      .trim()
      .split(/[\s,]+/)
      .map((cell) => Number(cell.replace(/[dD]/, 'e')));
  const meridian = value('PM');
  if (!value('POLE_RA') || !meridian) return null;
  const { kernel } = json('scripts/fact-source-targets.json').naifRotation;
  return {
    meridianDegPerDay: meridian[1],
    citation: `${kernel}, BODY${naif}`,
  };
}

const asked = wanted.map((word) => {
  const found = known.find(
    ({ code, name }) =>
      String(code) === word || name.toLowerCase() === word.toLowerCase()
  );
  if (!found)
    throw new Error(`${word} : absente de la liste d'Horizons ou sans nom`);
  return found;
});
/** Les identifiants déjà pris, tous genres confondus : l'adresse et la recherche n'en ont qu'un jeu. */
const taken = new Set(
  ['entities', 'spacecraft', 'interstellar'].flatMap((dir) =>
    readdirSync(path(`src/registry/${dir}`)).map((file) =>
      file.replace(/\.json$/, '')
    )
  )
);
/** Le nom de la lune, ou ce nom suivi de `-moon` quand un autre objet le porte déjà (Atlas et l'objet interstellaire 3I/ATLAS). */
function idOf(name) {
  const id = name.toLowerCase();
  if (dry || !taken.has(id)) return id;
  const record = path(`src/registry/entities/${id}.json`);
  if (
    existsSync(record) &&
    json(record.slice(ROOT.length)).config?.kind === 'moon'
  )
    throw new Error(`${id} : sa fiche existe déjà`);
  if (taken.has(`${id}-moon`))
    throw new Error(`${id}-moon : sa fiche existe déjà`);
  return `${id}-moon`;
}
const articles = await wikipediaPages(asked.map(({ name }) => name));
const moons = await Promise.all(
  asked.map(async ({ code: naif, name, planet: parent }) => {
    const id = idOf(name);
    const years = discoveries.get(name);
    if (!years?.length) throw new Error(`${name} : date de découverte absente`);
    const sheetUrl = NSSDCA_MOON_SHEETS[parent];
    const row = elements.get(name);
    if (!row) throw new Error(`${name} : absente des éléments moyens du JPL`);
    return {
      id,
      naif,
      parent,
      years,
      ...wikipedia(name, parent, years[0], articles.get(name)),
      shapeGap: SHAPE_PUBLISHED[name.toLowerCase()]
        ? {
            reason: 'archive-refuses-access',
            source: SHAPE_PUBLISHED[name.toLowerCase()],
          }
        : { reason: 'no-published-mesh' },
      kernel: kernelRotation(naif),
      tables: {
        physical: physical.get(name),
        elements: row,
        sheet: sheetUrl
          ? nssdcaMoonSheet(await cached(sheetUrl, /Orbital parameters/)).get(
              name
            )
          : undefined,
      },
    };
  })
);
const names = moons.map(({ id }) => id).join(',');

// ── Les cibles, puis les positions ───────────────────────────────────────────────────────────

const edit = (file, change) => writeFileSync(path(file), change(read(file)));
/** Ajoute cette entrée, sauf si un passage interrompu l'a déjà écrite. */
const add = (file, keys, id, value) => {
  const table = keys.reduce((node, key) => node[key], json(file));
  if (!(id in table))
    edit(file, (text) => insertMember(text, keys, id, inline(value)));
};
const inline = (value) =>
  JSON.stringify(value, null, 1).replace(/\s*\n\s*/g, ' ');

/** Les éléments osculateurs et la période moyenne, lus dans les fichiers que l'on vient d'écrire. */
function orbits() {
  const ids = moons.map(({ id }) => id);
  const deriver = 'scripts/derive-relative-elements.mjs';
  const osculating = JSON.parse(node(deriver, '--json', ...ids));
  const mean = JSON.parse(node(deriver, '--mean-motion', ...ids));
  return Object.fromEntries(
    ids.map((id) => {
      if (!osculating[id]) throw new Error(`${id} : pas d'état à l'époque`);
      const { center: _center, ...orbit } = osculating[id];
      return [
        id,
        {
          ...orbit,
          ...(typeof mean[id] === 'number' ? { meanPeriodDays: mean[id] } : {}),
        },
      ];
    })
  );
}
const recordOf = (moon, orbit) =>
  moonRecord(moon, moon.tables, orbit, moon.kernel);

if (dry) {
  const orbit = orbits();
  for (const moon of moons)
    console.log(JSON.stringify(recordOf(moon, orbit[moon.id]), null, 2));
  process.exit(0);
}

for (const { id, naif, parent, names: display } of moons) {
  if (!(id in json('scripts/horizons-moons.json').moons))
    add('scripts/horizons-moons.json', ['moons'], id, {
      target: String(naif),
      expectedName: display.en.toLowerCase(),
      center: parent,
      ...(await coverage(naif, parent)),
    });
  add('scripts/validation-targets.json', ['targets'], id, {
    command: String(naif),
    // Horizons répond par son nom : quand l'identifiant n'en est pas un fragment (`atlas-moon`), on le lui dit.
    ...(display.en.toLowerCase().includes(id)
      ? {}
      : { expect: display.en.toLowerCase() }),
  });
  add('scripts/display-names.json', [], id, display);
  add('scripts/fact-source-targets.json', ['naifRotation', 'bodies'], id, {
    id: naif,
    system: Math.floor(naif / 100),
    expect: display.en,
  });
}
const placed = json('public/assets/ephemerides/manifest.json').bodies;
const toFetch = moons.filter(({ id }) => !placed[id]).map(({ id }) => id);
if (toFetch.length > 0)
  console.log(
    node(
      'scripts/generate-horizons-ephemerides.mjs',
      '--only',
      toFetch.join(',')
    )
  );

// ── Les fiches ────────────────────────────────────────────────────────────────────────────────

const orbit = orbits();
for (const moon of moons)
  writeFileSync(
    path(`src/registry/entities/${moon.id}.json`),
    `${JSON.stringify(recordOf(moon, orbit[moon.id]), null, 2)}\n`
  );
for (const parent of new Set(moons.map((moon) => moon.parent))) {
  const file = `src/registry/entities/${parent}.json`;
  const nameOf = (id) => {
    const { displayName } = json(`src/registry/entities/${id}.json`).config;
    return displayName?.en ?? id[0].toUpperCase() + id.slice(1);
  };
  const distance = (id) => elements.get(nameOf(id)).semiMajorAxisKm;
  const present = json(file).config.satellites ?? [];
  // Les nouvelles se rangent par distance ; l'ordre des anciennes ne bouge pas.
  const next = [...present];
  for (const { id } of moons.filter((moon) => moon.parent === parent)) {
    const at = next.findIndex((other) => distance(other) > distance(id));
    next.splice(at < 0 ? next.length : at, 0, id);
  }
  edit(file, (text) => replaceList(text, ['config', 'satellites'], next));
}

// ── Ce qui en dérive ──────────────────────────────────────────────────────────────────────────

const SECTIONS = 'nssdcaSatellites,jplSatellites,naifRotation';
node('scripts/snapshot-fact-sources.mjs', '--offline', '--sections', SECTIONS);
node('scripts/publish-oblateness.mjs');

/** L'inclinaison de l'axe sur l'orbite, pour les lunes dont l'UAI publie le pôle : par les fonctions de la scène. */
if (moons.some(({ kernel }) => kernel)) {
  const { createServer } = await import('vite');
  const loader = await createServer({
    configFile: REGISTRY_CONFIG,
    logLevel: 'error',
    appType: 'custom',
    optimizeDeps: { noDiscovery: true, include: [] },
    server: { middlewareMode: true, hmr: false, ws: false, watch: null },
    resolve: { alias: { '@': path('src') } },
  });
  try {
    const iau = await loader.ssrLoadModule('/src/core/iauPole.ts');
    const { bodies, systems } = json(
      'src/config/factSources.snapshot.json'
    ).naifRotation;
    for (const moon of moons.filter(({ kernel }) => kernel)) {
      const { id, naif, kernel } = moon;
      const { rotation } = bodies[id];
      const { inclinationDeg, ascendingNodeDeg, epoch } = orbit[id];
      const spin = iau.equatorialToEcliptic(
        iau.spinAngularMomentum(
          {
            ...rotation,
            nutPrecRa: rotation.nutPrecRa ?? undefined,
            nutPrecDec: rotation.nutPrecDec ?? undefined,
          },
          systems[String(Math.floor(naif / 100))] ?? [],
          iau.centuriesFromJ2000(new Date(epoch))
        )
      );
      const D = Math.PI / 180;
      // Arrondis comme la fiche les porte.
      const normal = iau.orbitNormalFromElements(
        Number(inclinationDeg.toFixed(4)) * D,
        Number(ascendingNodeDeg.toFixed(4)) * D
      );
      const record = recordOf(moon, orbit[id]);
      record.facts.axialTilt = {
        value: {
          $deg: Number((iau.angleBetween(spin, normal) / D).toFixed(2)),
        },
        source: 'naif-pck',
        method: 'derived',
        detail: 'obliquityFromPole',
        citation: kernel.citation,
      };
      writeFileSync(
        path(`src/registry/entities/${id}.json`),
        `${JSON.stringify(record, null, 2)}\n`
      );
    }
  } finally {
    await loader.close();
  }
}

// Le pas : le plus grossier qui tienne, mesuré sur le fichier à 4 jours qu'on vient d'écrire.
const steps = JSON.parse(
  node('scripts/measure-ephemeris-step.mjs', names, '--json')
    .split('\n')
    .find((line) => line.startsWith('{'))
);
const coarser = Object.entries(steps).filter(([, step]) => step > 4);
for (const [id, stepDays] of coarser)
  edit('scripts/horizons-moons.json', (text) =>
    insertMember(text, ['moons', id], 'stepDays', String(stepDays))
  );
if (coarser.length > 0) {
  const ids = coarser.map(([id]) => id).join(',');
  try {
    node('scripts/generate-horizons-ephemerides.mjs', '--only', ids);
  } catch (error) {
    // Il sort en code 1 pour demander qu'on rejoue la gravité : c'est ce qu'on fait.
    if (!String(error.stdout).includes('ephemeris:oblateness')) throw error;
  }
  node('scripts/publish-oblateness.mjs');
}

for (const [script, ...rest] of [
  ['scripts/measure-display-albedo.mjs', '--write'],
  ['scripts/generate-discovery-index.mjs', '--offline'],
  ['scripts/generate-mission-index.mjs'],
  ['scripts/generate-search-index.mjs'],
]) {
  node(script, ...rest);
  console.log(`rejoué : ${script}`);
}

const manifest = json('public/assets/ephemerides/manifest.json');
for (const { id } of moons) {
  const { file, stepDays } = manifest.bodies[id];
  const { size } = statSync(path(`public/assets/ephemerides/${file}`));
  console.log(
    `${id} : fiche écrite, positions au pas de ${stepDays} j, ${size} o`
  );
}
console.log(
  'À faire : relire les fiches, `pnpm ephemeris:validate`, `pnpm build` puis `pnpm fingerprint:generated --write`.'
);
