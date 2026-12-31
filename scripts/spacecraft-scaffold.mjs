#!/usr/bin/env node
/* global URL, console, fetch, process, setTimeout */
/**
 * AMORCER DES SONDES : une recette en entrée, des fiches complètes en sortie (`pnpm entity:scaffold --spacecraft <recette.json>`,
 * 2026-12-29). Le pendant de `entity-scaffold.mjs` (lunes) et de `small-body-scaffold.mjs` (petits corps).
 *
 * La recette est une liste ; pour chaque sonde :
 *   { "id": "pioneer-10", "naif": -23, "target": "pioneer 10", "header": "Pioneer 10", "color": "0x…", "launched": "1972-03-03",
 *     "nssdca": ["1972-012A", "Pioneer 10"], "from": "1972-03-04", "to": "2050-01-01", "stepDays": 4,
 *     "facts": { "launchDate": "nssdca", "launchVehicle": ["Delta II 7925", "phrase de l'en-tête d'Horizons"], "massKg": { "reason": { … } } },
 *     "pds": ["urn:…"] ou { "absent": "…" }, "names": { … } ou "nom", "description": { en, fr, es, pt-BR } }
 * `target` : ce que « Target body name » doit contenir ; `header` : ce que la première ligne de l'en-tête doit contenir. Un fait est lu au
 * NSSDCA (`"nssdca"`), cité de l'en-tête d'Horizons (valeur et phrase, qui doit s'y trouver mot pour mot), cité d'une page d'agence
 * (`{ value, article, quote }`, page déclarée dans `ARTICLES` du relevé), ou non publié (sa raison).
 *
 * Dans l'ordre : les cibles des relevés, le relevé des faits, les positions, les fiches (TARDIVES), puis le plan des rencontres
 * (`measure-flybys.mjs`), leurs segments, les phases de satellite et les fichiers dérivés. Relancé, il reprend où il s'est arrêté :
 * une fiche écrite n'est jamais réécrite. `--no-plan` s'arrête avant le plan des rencontres.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { CACHE_DIR, cacheKey, stampNow } from './fact-source-cache.mjs';
import { insertMember, replaceList } from './lib/json-text.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const at = process.argv.indexOf('--spacecraft');
const recipe = JSON.parse(readFileSync(process.argv[at + 1], 'utf8'));

const path = (file) => `${ROOT}${file}`;
const read = (file) => readFileSync(path(file), 'utf8');
const json = (file) => JSON.parse(read(file));
const edit = (file, change) => writeFileSync(path(file), change(read(file)));
const inline = (value) =>
  JSON.stringify(value, null, 1).replace(/\s*\n\s*/g, ' ');
const add = (file, keys, id, value) => {
  const table = keys.reduce((node, key) => node[key], json(file));
  if (!(id in table))
    edit(file, (text) => insertMember(text, keys, id, inline(value)));
};
const node = (...argv) =>
  execFileSync(process.execPath, argv, { cwd: ROOT, stdio: 'inherit' });
const recordFile = (id) => `src/registry/spacecraft/${id}.json`;

const craft = recipe.filter(({ id }) => {
  if (existsSync(path(`src/registry/entities/${id}.json`)))
    throw new Error(`${id} : identifiant déjà pris par un corps`);
  return !existsSync(path(recordFile(id)));
});

// ── Les cibles, puis les faits ────────────────────────────────────────────────────────────────

const localized = (names) =>
  typeof names === 'string'
    ? { en: names, fr: names, es: names, 'pt-BR': names }
    : names;
for (const c of craft) {
  const command = String(c.naif);
  add('scripts/display-names.json', [], c.id, localized(c.names));
  add('scripts/fact-source-targets.json', ['horizonsObjectData'], c.id, {
    command,
    expect: c.header,
  });
  if (c.nssdca) {
    const [id, expect, mass] = c.nssdca;
    add('scripts/fact-source-targets.json', ['nssdcaMasterCatalog'], c.id, {
      id,
      expect,
      ...(mass ?? {}),
    });
  }
  add('scripts/validation-targets.json', ['targets'], c.id, {
    command,
    expect: c.target,
  });
  add(
    'scripts/pds-archive-targets.json',
    ['spacecraft'],
    c.id,
    Array.isArray(c.pds) ? { instrumentHosts: c.pds } : c.pds
  );
  add('scripts/horizons-spacecraft.json', ['spacecraft'], c.id, {
    target: command,
    expectedName: c.target,
    center: 'sun',
    startTime: c.from,
    stopTime: c.to,
    stepDays: c.stepDays ?? 1,
  });
}
/**
 * La page, mise dans le cache du relevé des faits, qui se rejoue ensuite SANS réseau : il ne réessaie plus les pages d'autres sondes
 * que le NSSDCA refuse (quatre minutes à chaque passage le 2026-12-29). Refusée ici aussi, elle est reprise du relevé précédent.
 */
async function cached(url, valid) {
  const file = `${CACHE_DIR}/${cacheKey(url)}.txt`;
  for (let attempt = 0; !existsSync(file) && attempt < 5; attempt++) {
    if (attempt > 0) await new Promise((r) => setTimeout(r, 2000 * attempt));
    const response = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (galaxy fact-source snapshot)' },
    }).catch(() => null);
    const text = (await response?.text()) ?? '';
    if (!response?.ok || !valid.test(text)) continue;
    writeFileSync(file, text);
    stampNow(file);
  }
}
for (const c of craft) {
  await cached(
    `https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND='${c.naif}'&OBJ_DATA=YES&MAKE_EPHEM=NO`,
    /\*{20}/
  );
  if (c.nssdca)
    await cached(
      `https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=${c.nssdca[0]}`,
      /Facts in Brief/
    );
}
if (craft.length > 0)
  node(
    'scripts/snapshot-fact-sources.mjs',
    '--offline',
    '--carry-over-unavailable',
    '--sections',
    'nssdcaMasterCatalog,horizonsObjectData'
  );
const { nssdcaMasterCatalog, horizonsObjectData } = json(
  'src/config/factSources.snapshot.json'
);

function fact(c, field, said) {
  if (said.reason) return { published: false, reason: said.reason };
  if (said.article)
    return {
      ...(said.value === undefined ? {} : { value: said.value }),
      source: said.article,
      method: 'measured',
      citation: said.quote,
    };
  if (said === 'nssdca') {
    const row = nssdcaMasterCatalog[c.id];
    const value = row[field];
    if (!value) throw new Error(`${c.id}.${field} : absent du NSSDCA`);
    if (field === 'launchDate' && value !== c.launched)
      throw new Error(`${c.id} : lancée le ${c.launched}, NSSDCA ${value}`);
    return {
      ...(field === 'launchDate' ? {} : { value }),
      source: 'nssdca-master-catalog',
      method: 'measured',
      ...(field === 'massKg' ? { detail: 'nssdcaFactsInBrief' } : {}),
      citation: `NSSDCA/COSPAR ${row.cosparId}`,
    };
  }
  const [value, quote] = field === 'launchDate' ? [null, said] : said;
  const { text, command } = horizonsObjectData[c.id];
  if (!text.includes(quote))
    throw new Error(`${c.id}.${field} : « ${quote} » absent de l'en-tête`);
  return {
    ...(value === null ? {} : { value }),
    source: 'jpl-horizons-object-data',
    method: 'measured',
    citation: `Horizons ${command}: "${quote}"`,
  };
}

// ── Les positions, et les fiches ──────────────────────────────────────────────────────────────

const manifest = () => json('public/assets/ephemerides/manifest.json').bodies;
const unplaced = craft.filter(({ id }) => !manifest()[id]).map(({ id }) => id);
if (unplaced.length > 0)
  node(
    'scripts/generate-horizons-ephemerides.mjs',
    '--only',
    unplaced.join(',')
  );
const instant = (text) =>
  new Date(
    `${text.replace(' ', 'T')}${text.includes(' ') ? ':00' : 'T00:00:00'}Z`
  )
    .toISOString()
    .replace('.000Z', 'Z');
for (const c of craft) {
  const record = {
    $schema: '../schema/spacecraft.schema.json',
    id: c.id,
    targetClass: 'spacecraft',
    startup: false,
    displayName: localized(c.names),
    description: c.description,
    launchDate: c.launched,
    color: c.color,
    identifiers: { naif: c.naif },
    facts: Object.fromEntries(
      Object.entries(c.facts).map(([field, said]) => [
        field,
        fact(c, field, said),
      ])
    ),
    coverage: { temporal: { interval: [[instant(c.from), instant(c.to)]] } },
  };
  writeFileSync(path(recordFile(c.id)), `${JSON.stringify(record, null, 2)}\n`);
  console.log(`${c.id} : fiche écrite`);
}
{
  const { order } = json('src/registry/spacecraft/order.json');
  const next = [...new Set([...order, ...recipe.map(({ id }) => id)])];
  edit('src/registry/spacecraft/order.json', (text) =>
    replaceList(text, ['order'], next)
  );
}
if (process.argv.includes('--no-plan')) process.exit(0);

// ── Les rencontres, leurs segments et ce qui en dérive ────────────────────────────────────────

const ids = recipe.map(({ id }) => id).join(',');
let firstPlan = true;
for (const argv of [
  ['scripts/measure-flybys.mjs', '--write', '--only', ids],
  [
    'scripts/generate-horizons-ephemerides.mjs',
    '--only',
    ids,
    '--with-segments',
  ],
  ['scripts/measure-flybys.mjs', '--write', '--only', ids],
  ['scripts/derive-spacecraft-phases.mjs'],
  ['scripts/generate-search-index.mjs'],
]) {
  console.log(`── ${argv.slice(0, 2).join(' ')}`);
  // Le premier relevé sort en code 1 quand des rencontres n'ont pas encore leur segment : c'est son plan que l'étape suivante lit.
  if (firstPlan) {
    firstPlan = false;
    try {
      node(...argv);
    } catch {
      console.log('   (rencontres hors borne : leurs segments suivent)');
    }
  } else node(...argv);
}
console.log(
  'À faire : relire les fiches, `ENDED` de check-trajectory-coverage.mjs, les événements (`flybys:generate`, `orbits:generate`, `contacts:generate`), missions et instruments, `ephemeris:validate`, puis `pnpm build` et `pnpm fingerprint:generated --write`.'
);
