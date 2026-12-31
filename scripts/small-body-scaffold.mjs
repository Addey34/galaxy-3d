#!/usr/bin/env node
/* global URL, console, fetch, process */
/**
 * AMORCER DES PETITS CORPS : une recette en entrée, des fiches complètes en sortie (`pnpm entity:scaffold --small-bodies <recette.json>`,
 * 2026-12-29). Le pendant de `entity-scaffold.mjs`, qui fait les lunes de planètes.
 *
 * La recette est une liste ; pour chaque corps, seul ce qu'aucune table ne donne :
 *   { "id": "juno", "sstr": "3", "kind": "asteroid", "article": "3 Juno", "color": "0xb8a27a",
 *     "damit": { "model": 786, "spin": "stored_files/open/23/IAUspin.txt", "article": "Viikinkoski et al. (2015)", "credit": { … } },
 *     "shapeGap": { "reason": …, "source": … }, "command": "3;", "barycentric": true, "names": { … }, "description": { en, fr, es, pt-BR } }
 * `facts`, `albedo`, `elements` : ce qu'un article publie et que la SBDB ignore (voir `lib/small-body-record.mjs`) ; `axis` : la source
 * d'une forme de `articles.*.shapeOf` (ou `articleSpins`), dont l'inclinaison de l'axe se calcule ; `mesh` : un maillage hors de DAMIT, sans rotation.
 * `lifespan` : `{ from?, to? }`, un corps détruit (ISON, 2008 TC3) ; alors `epochJd` (une époque de son vivant) et `startTime`, `stopTime` (les bornes de son fichier)
 * vont avec. `segments` : ses passages près d'une planète, `{ "duende-earth": { "center": "earth", "startTime": …, "stopTime": …, "stepDays": … } }`.
 * `damit.spin` absent : DAMIT ne joint pas de fichier de l'UAI, le relevé calcule la rotation.
 * `official` : le nom des tables, quand le nôtre s'en écarte (« Juno (asteroid) », parce que la sonde Juno a déjà pris le nom).
 * `article` : le titre anglais de Wikipédia, d'où viennent les liens et les noms des trois autres langues ; `names` les corrige.
 *
 * Dans l'ordre : la taille, l'albédo et la rotation à la SBDB ; les éléments et le vecteur d'état d'Horizons au 1er janvier 2026
 * (`derive-small-body-elements.mjs`) ; la forme et l'axe à DAMIT ; les positions au pas que `measure-ephemeris-step.mjs` mesure. Puis les
 * fichiers dérivés sont rejoués. Relancé, il ne refait pas ce qui est déjà écrit.
 *
 * Ce qu'il ne fait PAS : juger une description, ni chercher ailleurs une taille que la SBDB ne publie pas.
 */
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CACHE_DIR, cacheKey, stampNow } from './fact-source-cache.mjs';
import { insertMember, replaceList } from './lib/json-text.mjs';
import {
  extentRatio,
  parseObj,
  smallBodyRecord,
} from './lib/small-body-record.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DAMIT = 'https://damit.cuni.cz/projects/damit/';
const HEADERS = { 'User-Agent': 'small-body-catalogue/1.0 (node)' };
/** 2026-01-01T00:00Z, l'époque des fiches de petits corps écrites depuis 2026-09-18. */
const EPOCH_JD = 2461041.5;

const at = process.argv.indexOf('--small-bodies');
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
  execFileSync(process.execPath, argv, {
    cwd: ROOT,
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'inherit'],
    maxBuffer: 64 * 1024 * 1024,
  });

/** La réponse, mise dans le cache du relevé des faits, qui la relira à la même date. */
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

const taken = new Set(
  ['entities', 'spacecraft', 'interstellar'].flatMap((dir) =>
    readdirSync(path(`src/registry/${dir}`)).map((file) =>
      file.replace(/\.json$/, '')
    )
  )
);
const bodies = recipe.filter(({ id }) => {
  if (!existsSync(path(`src/registry/entities/${id}.json`))) {
    if (taken.has(id)) throw new Error(`${id} : identifiant déjà pris`);
    return true;
  }
  console.log(`${id} : sa fiche existe déjà, laissée telle quelle`);
  return false;
});
if (bodies.length === 0) process.exit(0);

// ── Les noms et les articles ──────────────────────────────────────────────────────────────────

const titles = {};
for (const lang of ['fr', 'es', 'pt']) {
  const url = new URL('https://en.wikipedia.org/w/api.php');
  for (const [key, value] of Object.entries({
    action: 'query',
    format: 'json',
    formatversion: '2',
    prop: 'langlinks',
    lllang: lang,
    lllimit: '500',
    redirects: '1',
    titles: bodies.map(({ article }) => article).join('|'),
  }))
    url.searchParams.set(key, value);
  const response = await fetch(url, { headers: HEADERS });
  const { query } = await response.json();
  const moved = new Map(query.redirects?.map(({ from, to }) => [from, to]));
  for (const { id, article } of bodies) {
    const title = moved.get(article) ?? article;
    const page = query.pages.find((candidate) => candidate.title === title);
    if (!page || page.missing)
      throw new Error(`${id} : pas d'article « ${article} » en anglais`);
    titles[id] = {
      ...titles[id],
      en: title,
      [lang]: page.langlinks?.[0]?.title,
    };
  }
}
/** « (3) Junon », « 3 Juno », « Ixion (planète naine) » : le nom seul. */
const bare = (title) =>
  title
    ?.replace(/^\(?\d+\)?\s+/, '')
    .replace(/^(Comète|Cometa)\s+/i, '')
    .replace(/ \([^)]*\)$/, '');
const link = (host, title) =>
  `https://${host}.wikipedia.org/wiki/${encodeURIComponent(title.replace(/ /g, '_')).replace(/%2C/g, ',').replace(/%2F/g, '/')}`;
for (const body of bodies) {
  const t = titles[body.id];
  const en = body.names?.en ?? bare(t.en);
  body.names = {
    en,
    fr: bare(t.fr) ?? en,
    es: bare(t.es) ?? en,
    'pt-BR': bare(t.pt) ?? en,
    ...body.names,
  };
  body.wiki = {
    en: link('en', t.en),
    fr: t.fr ? link('fr', t.fr) : link('en', t.en),
    ...(t.es ? { es: link('es', t.es) } : {}),
    ...(t.pt ? { 'pt-BR': link('pt', t.pt) } : {}),
  };
  body.command ??= `${body.sstr};`;
}

// ── Les faits ─────────────────────────────────────────────────────────────────────────────────

for (const { id, sstr, damit, names, official } of bodies) {
  add('scripts/fact-source-targets.json', ['sbdb'], id, sstr);
  add('scripts/display-names.json', [], id, names);
  await cached(
    `https://ssd-api.jpl.nasa.gov/sbdb.api?sstr=${encodeURIComponent(sstr)}&phys-par=1&sat=1`,
    /"object"/
  );
  await cached(
    `https://ssd-api.jpl.nasa.gov/sbdb.api?sstr=${encodeURIComponent(sstr)}&discovery=1`,
    /"object"/
  );
  if (!damit) continue;
  const { model, spin } = damit;
  add(
    'scripts/fact-source-targets.json',
    ['naifRotation', 'damit', 'bodies'],
    id,
    {
      naifId: 2000000 + Number(sstr),
      model,
      expect: `(${sstr}) ${official ?? names.en}`,
      ...(spin ? { iau: spin } : {}),
    }
  );
  await cached(`${DAMIT}asteroid_models/view/${model}`, /Model/);
  if (spin) await cached(`${DAMIT}${spin}`, /2451545/);
  await cached(
    `${DAMIT}generated_files/open/AsteroidModel/${model}/spin.txt`,
    /\d/
  );
}
node(
  'scripts/snapshot-fact-sources.mjs',
  '--offline',
  '--sections',
  'sbdb,naifRotation'
);
const snapshot = json('src/config/factSources.snapshot.json');

// ── Les éléments, au jour même du vecteur d'état qui les vérifie ──────────────────────────────

const D = Math.PI / 180;
/** L'inclinaison de l'axe sur l'orbite : pôle équatorial J2000 du relevé, normale de l'orbite. */
function tilt({ poleRaDeg: [ra], poleDecDeg: [dec] }, { iDeg, omDeg }) {
  const eps = (84381.448 / 3600) * D;
  const [x, y, z] = [
    Math.cos(dec * D) * Math.cos(ra * D),
    Math.cos(dec * D) * Math.sin(ra * D),
    Math.sin(dec * D),
  ];
  const pole = [
    x,
    y * Math.cos(eps) + z * Math.sin(eps),
    -y * Math.sin(eps) + z * Math.cos(eps),
  ];
  const normal = [
    Math.sin(iDeg * D) * Math.sin(omDeg * D),
    -Math.sin(iDeg * D) * Math.cos(omDeg * D),
    Math.cos(iDeg * D),
  ];
  return Math.acos(pole.reduce((s, v, k) => s + v * normal[k], 0)) / D;
}

for (const body of bodies) {
  const { id, command, epochJd = EPOCH_JD } = body;
  const epoch = new Date((epochJd - 2440587.5) * 86_400_000).toISOString();
  const facts = snapshot.sbdb[id];
  const printed = node(
    'scripts/derive-small-body-elements.mjs',
    command,
    body.horizonsName ?? facts.fullname.trim(),
    '--epoch',
    String(epochJd),
    '--years',
    '0',
    ...(body.barycentric ? ['--center', '500@0'] : [])
  );
  const value = (key) =>
    Number(new RegExp(`^ {4}${key}: ([-+.\\de]+),$`, 'm').exec(printed)[1]);
  const orbit = {
    ...Object.fromEntries(
      ['a', 'e', 'iDeg', 'omDeg', 'wDeg', 'maDeg'].map((key) => [
        key,
        value(key),
      ])
    ),
    epoch,
    ...(body.barycentric ? { barycentric: true } : {}),
  };
  const [, x, y, z] = new RegExp(
    `\\['${epoch}', ([-+.\\de]+), ([-+.\\de]+), ([-+.\\de]+)\\]`
  ).exec(printed);
  add(
    'src/config/smallBodyReferenceVectors.json',
    ['epoch'],
    id,
    [x, y, z].map(Number)
  );

  let shape = null;
  if (body.damit) {
    const { model, article, credit } = body.damit;
    const file = `.cache/shapes/${id}_damit${model}.obj`;
    if (!existsSync(path(file))) {
      const response = await fetch(
        `${DAMIT}generated_files/open/AsteroidModel/${model}/shape.obj`,
        { headers: HEADERS }
      );
      if (!response.ok)
        throw new Error(`${id} : forme, HTTP ${response.status}`);
      mkdirSync(dirname(path(file)), { recursive: true });
      writeFileSync(path(file), await response.text());
    }
    const { rotation, damitDiameterKm, damitAlbedo } =
      snapshot.naifRotation.bodies[id];
    const mesh = parseObj(read(file));
    const { ratio, radius } = extentRatio(mesh);
    // Une forme que DAMIT ne dit pas à l'échelle (Géographos) prend la taille publiée ailleurs, et son crédit le dit.
    const scale = damitDiameterKm ? 1 : facts.diameterKm.value / (2 * radius);
    add('scripts/shape-model-targets.json', ['bodies'], id, {
      cache: file,
      url: `${DAMIT}generated_files/open/AsteroidModel/${model}/shape.obj`,
      dataset: `DAMIT, modèle ${model} (${article})`,
      flags: [
        '--z-up',
        ...(scale === 1 ? [] : [`--scale=${scale.toFixed(4)}`]),
      ],
    });
    console.log(
      `${id} : ${mesh.faces.length} facettes, boule de même volume ${(2 * radius).toFixed(1)} de large, DAMIT ${damitDiameterKm?.value} km, SBDB ${facts.diameterKm?.value} km`
    );
    shape = {
      model,
      article,
      credit,
      extentRatio: ratio,
      diameterKm: damitDiameterKm,
      albedo: damitAlbedo,
      tiltDeg: tilt(rotation, orbit),
      hours: Number(((360 / rotation.pmRateDegPerDay) * 24).toFixed(6)),
    };
  }

  if (body.mesh) {
    const { url, dataset, credit } = body.mesh;
    const file = `.cache/shapes/${id}.obj`;
    if (!existsSync(path(file))) {
      const response = await fetch(url, { headers: HEADERS });
      if (!response.ok)
        throw new Error(`${id} : forme, HTTP ${response.status}`);
      writeFileSync(path(file), await response.text());
    }
    add('scripts/shape-model-targets.json', ['bodies'], id, {
      cache: file,
      url,
      dataset,
      flags: ['--z-up'],
    });
    const { ratio, radius } = extentRatio(parseObj(read(file)));
    console.log(`${id} : boule de même volume, rayon ${radius.toFixed(3)} km`);
    shape = { credit, extentRatio: ratio };
  }
  if (body.axis) {
    const { rotation } =
      body.axis.from === 'articleSpins'
        ? snapshot.naifRotation.bodies[id]
        : snapshot.articles[body.axis.from].shapeOf.find(
            (entry) => entry.body === id
          );
    body.facts.axialTilt = {
      value: Number(tilt(rotation, orbit).toFixed(1)),
      source: body.axis.source,
      method: 'derived',
      detail: 'obliquityFromPole',
    };
  }

  add('scripts/horizons-small-bodies.json', ['bodies'], id, {
    target: command,
    expectedName: (body.official ?? body.names.en).toLowerCase(),
    center: 'sun',
    // Une trajectoire que JPL a calculée d'avance (Siding Spring) n'a pas d'époque de solution : rien à couper.
    ...(body.precomputed ? {} : { splitAtSolutionEpoch: true }),
    ...(body.startTime ? { startTime: body.startTime } : {}),
    ...(body.stopTime ? { stopTime: body.stopTime } : {}),
  });
  for (const [name, segment] of Object.entries(body.segments ?? {}))
    add('scripts/horizons-small-bodies.json', ['bodies'], name, {
      target: command,
      expectedName: (body.official ?? body.names.en).toLowerCase(),
      segmentOf: id,
      approach: true,
      ...segment,
    });
  add('scripts/validation-targets.json', ['targets'], id, {
    command,
    expect: (body.official ?? body.names.en).toLowerCase(),
  });
  writeFileSync(
    path(`src/registry/entities/${id}.json`),
    `${JSON.stringify(smallBodyRecord(body, facts, orbit, shape), null, 2)}\n`
  );
  console.log(`${id} : fiche écrite`);
}
{
  const { order } = json('src/registry/entities/order.json');
  const next = [...new Set([...order, ...bodies.map(({ id }) => id)])];
  edit('src/registry/entities/order.json', (text) =>
    replaceList(text, ['order'], next)
  );
}

// ── Les positions, au pas le plus grossier qui tienne ─────────────────────────────────────────

const names = bodies.map(({ id }) => id).join(',');
const placed = json('public/assets/ephemerides/manifest.json').bodies;
const missing = bodies
  .flatMap(({ id, segments }) => [id, ...Object.keys(segments ?? {})])
  .filter((id) => !placed[id]);
if (missing.length > 0)
  node(
    'scripts/generate-horizons-ephemerides.mjs',
    '--only',
    missing.join(',')
  );
const steps = JSON.parse(
  node('scripts/measure-ephemeris-step.mjs', names, '--json')
    .split('\n')
    .find((line) => line.startsWith('{'))
);
const coarser = Object.entries(steps).filter(([, step]) => step > 4);
for (const [id, stepDays] of coarser)
  edit('scripts/horizons-small-bodies.json', (text) =>
    insertMember(text, ['bodies', id], 'stepDays', String(stepDays))
  );
if (coarser.length > 0)
  node(
    'scripts/generate-horizons-ephemerides.mjs',
    '--only',
    coarser.map(([id]) => id).join(',')
  );

const shaped = bodies
  .filter(({ damit, mesh }) => damit ?? mesh)
  .map(({ id }) => id);
for (const [script, ...rest] of [
  ...(shaped.length > 0
    ? [['scripts/generate-shape-models.mjs', '--only', shaped.join(',')]]
    : []),
  ['scripts/measure-display-albedo.mjs', '--write'],
  ['scripts/generate-discovery-index.mjs', '--offline'],
  ['scripts/generate-mission-index.mjs'],
  ['scripts/generate-search-index.mjs'],
]) {
  node(script, ...rest);
  console.log(`rejoué : ${script}`);
}
const manifest = json('public/assets/ephemerides/manifest.json');
for (const { id } of bodies) {
  const { file, stepDays } = manifest.bodies[id];
  const { size } = statSync(path(`public/assets/ephemerides/${file}`));
  console.log(`${id} : positions au pas de ${stepDays} j, ${size} o`);
}
console.log(
  'À faire : relire les fiches, `pnpm ephemeris:validate`, `pnpm build` puis `pnpm fingerprint:generated --write`.'
);
