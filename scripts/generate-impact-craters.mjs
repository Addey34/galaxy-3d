#!/usr/bin/env node
/* global AbortSignal, Buffer, console, fetch, process, setTimeout */
/**
 * LES CRATÈRES D'IMPACT DE LA TERRE (`pnpm craters:generate`, lot 51) : les 200 structures prouvées que recensent Schmieder et Kring (2020,
 * Astrobiology, CC BY 4.0), avec leur lieu, leur diamètre, leur âge recommandé et leur roche.
 *
 *   node scripts/generate-impact-craters.mjs [--check] [--refresh]
 *
 * Écrit `public/assets/craters/earth.json`. Cache `.cache/impact-craters/`. `--check` n'écrit rien, code 1 si le fichier a dérivé.
 *
 * LA TABLE SE TROMPE PARFOIS DE LIEU (Tcheliabinsk à 4° nord au lieu de 54°). Chaque position est donc confrontée à deux autres listes : la
 * copie de l'Earth Impact Database que la NASA garde (2006, au dixième de degré) et Wikidata (CC0). Il en faut deux qui s'accordent ; sinon
 * le lieu est tranché dans `scripts/impact-crater-targets.json`, avec sa raison, et le générateur REFUSE un désaccord que rien ne tranche.
 * La position livrée est celle de Wikidata quand elle s'accorde : elle est écrite à la seconde, la table à la minute (1,8 km).
 *
 * L'ÂGE garde ce que la table en dit : une valeur, un maximum, un minimum ou une fourchette. Plusieurs âges proposés (« 3.8 ± 0.3 ; ∼4 to 5 »)
 * deviennent la fourchette qui les contient tous, et un point d'interrogation reste un doute.
 *
 * TÉMOINS : Chicxulub, Manicouagan, Meteor Crater.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/impact-craters');
const OUT = join(ROOT, 'public/assets/craters/earth.json');
const ARTICLE =
  'https://www.ebi.ac.uk/europepmc/webservices/rest/PMC6987741/fullTextXML';
const NASA =
  'https://ares.jsc.nasa.gov/engagement/activities/resources/crater-comparisons/earth-impact-database.pdf';
const WIKIDATA = 'https://query.wikidata.org/sparql';
/** Cratère d'impact, champ de cratères, structure d'impact. */
const QUERY = `SELECT ?c ?cLabel ?lat ?lon WHERE { ?c wdt:P31 ?k . VALUES ?k { wd:Q55818 wd:Q1348725 wd:Q21561328 } ?c p:P625/psv:P625 ?v . ?v wikibase:geoLatitude ?lat ; wikibase:geoLongitude ?lon ; wikibase:geoGlobe wd:Q2 . SERVICE wikibase:label { bd:serviceParam wikibase:language "en". } } ORDER BY ?c`;
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');
const KM_PER_DEG = 111.2;
const { aliases, labels, places, alone } = JSON.parse(
  readFileSync(join(ROOT, 'scripts/impact-crater-targets.json'), 'utf8')
);

const problems = [];
const fail = (message) => {
  console.error(`REFUSÉ : ${message}`);
  process.exit(1);
};
const ask = async (url, accept = '*/*') => {
  for (let attempt = 0; ; attempt++) {
    const answer = await fetch(url, {
      headers: { 'user-agent': 'small-body-catalogue/1.0', accept },
      signal: AbortSignal.timeout(120_000),
    }).catch((error) => ({ ok: false, status: String(error) }));
    if (answer.ok) return answer;
    if (attempt === 3) fail(`${url} : ${answer.status}`);
    await new Promise((done) => setTimeout(done, 3_000 * (attempt + 1)));
  }
};
/** Lit le cache, ou le remplit : la date de lecture est celle de la réponse. */
const cached = async (name, load) => {
  const file = join(CACHE, name);
  if (!refresh && existsSync(file))
    return JSON.parse(readFileSync(file, 'utf8'));
  const value = {
    retrieved: new Date().toISOString().slice(0, 10),
    ...(await load()),
  };
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(file, JSON.stringify(value));
  return value;
};

const article = await cached('article.json', async () => ({
  xml: await (await ask(ARTICLE)).text(),
}));
const nasa = await cached('nasa.json', async () => {
  const bytes = Buffer.from(await (await ask(NASA)).arrayBuffer());
  if (bytes.subarray(0, 5).toString() !== '%PDF-') fail(`${NASA} : pas un PDF`);
  mkdirSync(CACHE, { recursive: true });
  const file = join(CACHE, 'nasa.pdf');
  writeFileSync(file, bytes);
  return {
    text: execFileSync('pdftotext', [
      '-layout',
      '-enc',
      'UTF-8',
      file,
      '-',
    ]).toString(),
  };
});
const wikidata = await cached('wikidata.json', async () => ({
  items: (
    await (
      await ask(
        `${WIKIDATA}?query=${encodeURIComponent(QUERY)}`,
        'application/sparql-results+json'
      )
    ).json()
  ).results.bindings.map((b) => [
    b.cLabel.value,
    Number(b.lat.value),
    Number(b.lon.value),
  ]),
}));
if (!article.xml.includes('https://creativecommons.org/licenses/by/4.0/'))
  fail("l'article ne dit plus CC BY 4.0 : relire les droits");

if (
  !/<pub-date[^>]*>(?:<day>\d+<\/day>)?<month>0?1<\/month><year>2020<\/year>/.test(
    article.xml
  )
)
  fail("la date de publication de l'article n'est plus janvier 2020");

// --- La table.
const unescape = (text) =>
  text
    .replace(/<[^>]+>/g, '')
    .replaceAll('&lt;', '<')
    .replaceAll('&gt;', '>')
    .replaceAll('&amp;', '&')
    .replace(/[\s\u2009\u00a0]+/g, ' ')
    .trim();
const table = /<table-wrap[\s\S]*?<\/table-wrap>/.exec(article.xml)?.[0] ?? '';
const rows = [...table.matchAll(/<tr[\s\S]*?<\/tr>/g)].map(([row]) =>
  [...row.matchAll(/<t[hd]\b[\s\S]*?<\/t[hd]>/g)].map(([cell]) =>
    unescape(cell.replace(/<sup>[\s\S]*?<\/sup>/g, ''))
  )
);
const head = rows.shift();
const COLUMNS = {
  name: 'Impact structure',
  country: 'Country',
  latitude: 'Latitude',
  longitude: 'Longitude',
  diameter: 'Diameter (km)',
  rock: 'Type of target rock',
  age: 'Recommended age (Ma)',
};
for (const [key, title] of Object.entries(COLUMNS)) {
  COLUMNS[key] = head.findIndex((cell) => cell.startsWith(title));
  if (COLUMNS[key] < 0) fail(`colonne « ${title} » absente de la table`);
}

/** « 62°39.0′N », « S27°46′ », « 20°07′30′′E » → degrés ; `null` si cela ne se lit pas. */
const degrees = (text) => {
  const found = /^([NSEW])?(\d+)°(?:([\d.]+)′?)?(?:([\d.]+)″)?([NSEW])?$/.exec(
    text
      .replaceAll('′′', '″')
      .replaceAll("'", '′')
      .replace(/CE$/, 'E')
      .replace(/WW$/, 'W')
      .replaceAll(' ', '')
  );
  const side = found?.[1] ?? found?.[5];
  return side
    ? (Number(found[2]) +
        Number(found[3] ?? 0) / 60 +
        Number(found[4] ?? 0) / 3600) *
        ('SW'.includes(side) ? -1 : 1)
    : null;
};
/** « ∼40 to 45 », « 7.5–14 », « 24 » → bornes en kilomètres. */
const span = (text) => {
  const numbers = (text.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
  return numbers.length ? [Math.min(...numbers), Math.max(...numbers)] : null;
};
const round = (value) => Number(value.toPrecision(6));
/** L'âge recommandé, en millions d'années : [nature, bas, haut, douteux]. Nature 0 : autour de ; 1 : au plus ; 2 : au moins ; 3 : entre. */
const ageOf = (text) => {
  const doubtful = text.includes('?') ? 1 : 0;
  const parts = text.split(';').map((raw) => {
    const part = raw.replace(/Ma|\?/g, '').trim();
    const numbers = (part.match(/\d+(?:\.\d+)?/g) ?? []).map(Number);
    if (numbers.length === 0) return null;
    if (/^[<≤]/.test(part)) {
      const top = part.includes('±')
        ? numbers[0] + numbers[1]
        : Math.max(...numbers);
      return { kind: 1, low: null, high: top };
    }
    if (/^>/.test(part)) return { kind: 2, low: numbers[0], high: null };
    if (part.includes('±')) {
      const [value, margin] = numbers;
      // Une marge de la moitié de la valeur ou plus : ce n'est plus une date, c'est une fourchette.
      return margin * 2 >= value
        ? { kind: 3, low: value - margin, high: value + margin }
        : { kind: 0, low: value, high: margin };
    }
    return numbers.length === 2
      ? { kind: 3, low: Math.min(...numbers), high: Math.max(...numbers) }
      : { kind: 0, low: numbers[0], high: null };
  });
  if (parts.length === 0 || parts.some((part) => part === null)) return null;
  let [age] = parts;
  if (parts.length > 1) {
    if (parts.some(({ kind }) => kind === 1 || kind === 2)) return null;
    const low = parts.map((p) =>
      p.kind === 0 ? p.low - (p.high ?? 0) : p.low
    );
    const high = parts.map((p) =>
      p.kind === 0 ? p.low + (p.high ?? 0) : p.high
    );
    age = { kind: 3, low: Math.min(...low), high: Math.max(...high) };
  }
  if (age.kind === 3 && age.low <= 0)
    age = { kind: 1, low: null, high: age.high };
  return [
    age.kind,
    age.low === null ? null : round(age.low),
    age.high === null ? null : round(age.high),
    doubtful,
  ];
};
const ROCKS = ['Crystalline', 'Sedimentary', 'Mixed', 'Ice'];
const key = (name) =>
  name
    .replace(/\(.*?\)/g, '')
    .normalize('NFD')
    .toLowerCase()
    .replace(/crater|impact|structure|basin|dome|lake|lac\b|saint/g, '')
    .replace(/[^a-z]/g, '');
const same = (a, b) => key(a) === key(b);
const distanceKm = ([aLat, aLon], [bLat, bLon]) =>
  Math.hypot(
    aLat - bLat,
    (((aLon - bLon + 540) % 360) - 180) * Math.cos((aLat * Math.PI) / 180)
  ) * KM_PER_DEG;
const nasaRows = nasa.text.split('\n').flatMap((line) => {
  const found = /^(\S.*?)\s{1,}.*?([\d.]+)([NS])\s+([\d.]+)\s?([EW])/.exec(
    line
  );
  return found
    ? [
        [
          line,
          Number(found[2]) * (found[3] === 'S' ? -1 : 1),
          Number(found[4]) * (found[5] === 'W' ? -1 : 1),
        ],
      ]
    : [];
});

let confirmed = 0;
const craters = rows.map((row) => {
  const cell = (name) => row[COLUMNS[name]];
  const name = cell('name');
  const diameter = span(cell('diameter'));
  const age = ageOf(cell('age'));
  const rock = ROCKS.findIndex((r) => cell('rock').startsWith(r));
  if (!diameter) fail(`${name} : diamètre illisible, « ${cell('diameter')} »`);
  if (!age) fail(`${name} : âge illisible, « ${cell('age')} »`);
  if (rock < 0 && cell('rock') !== '')
    fail(`${name} : roche inconnue, « ${cell('rock')} »`);
  const names = [name, ...(aliases[name] ?? [])];
  const said = [degrees(cell('latitude')), degrees(cell('longitude'))];
  const near = (list, matches) =>
    list
      .filter(([label]) => names.some((n) => matches(label, n)))
      .map(([, lat, lon]) => [lat, lon]);
  const wiki = near(wikidata.items, same)[0] ?? null;
  const old =
    near(nasaRows, (line, n) => {
      const bare = n.replace(/\s*\(.*$/, '');
      return line.startsWith(`${bare} `);
    })[0] ?? null;
  // À l'arrondi des sources près (un dixième de degré : 11 km), ou au quart du cratère : deux auteurs ne visent pas le même centre.
  const close = (a, b) => distanceKm(a, b) <= Math.max(12, diameter[1] / 4);
  const table = said.includes(null) ? null : said;
  let place = null;
  if (places[name]) {
    const { lat, lon } = places[name];
    place = [lat, lon];
    if (
      table &&
      wiki &&
      close(table, wiki) &&
      distanceKm(place, wiki) < diameter[1] / 4
    )
      problems.push(
        `${name} : tranché à la main alors que deux listes suffisent`
      );
  } else if (
    wiki &&
    ((table && close(table, wiki)) || (old && close(old, wiki)))
  )
    place = wiki;
  else if (table && old && close(table, old)) place = table;
  else if (table && !wiki && !old && alone.includes(name)) place = table;
  else
    problems.push(
      `${name} : table ${cell('latitude')} ${cell('longitude')}, NASA ${old}, Wikidata ${wiki}`
    );
  // La table arrondit à la minute d'arc, deux kilomètres : le bord d'un petit cratère tomberait à côté du vrai.
  const coarse = place !== wiki && diameter[1] < 5 ? 1 : 0;
  if (place && !places[name] && !alone.includes(name)) confirmed++;
  return [
    labels[name] ?? name.replace(/\s*\([Ff]ield\)/, ''),
    place && Number(place[0].toFixed(4)),
    place && Number(place[1].toFixed(4)),
    diameter[0],
    diameter[1],
    ...age,
    rock < 0 ? null : rock,
    coarse,
  ];
});
for (const name of [
  ...Object.keys(aliases),
  ...Object.keys(labels),
  ...Object.keys(places),
  ...alone,
])
  if (!rows.some((row) => row[COLUMNS.name] === name))
    problems.push(`${name} : déclaré, mais absent de la table`);
if (problems.length > 0) fail(`\n  ${problems.join('\n  ')}`);
if (craters.length !== 200) fail(`${craters.length} structures, 200 attendues`);
if (new Set(craters.map(([name]) => name)).size !== craters.length)
  fail('deux cratères du même nom');

/** Nom → latitude et longitude au degré, diamètre, âge. */
const WITNESSES = {
  Chicxulub: [21, -90, 180, 66.052],
  Manicouagan: [51, -69, 100, 215.56],
  'Meteor Crater': [35, -111, 1.186, 0.0563],
};
for (const [name, expected] of Object.entries(WITNESSES)) {
  const row = craters.find((r) => r[0] === name);
  const found = row && [
    Math.round(row[1]),
    Math.round(row[2]),
    row[3],
    name === 'Meteor Crater' ? row[6] + 0.0003 : row[6],
  ];
  if (
    !found ||
    found.some(
      (value, i) => Math.abs(value - expected[i]) > (i < 2 ? 1 : 0.001)
    )
  )
    fail(`témoin ${name} : ${found}, attendu ${expected}`);
}

const about = {
  source: {
    publisher: 'Schmieder and Kring 2020, Astrobiology',
    title:
      "Earth's Impact Events Through Geologic Time: A List of Recommended Ages for Terrestrial Impact Structures and Deposits",
    url: 'https://doi.org/10.1089/ast.2019.2085',
    licence: 'CC BY 4.0',
    licenceUrl: 'https://creativecommons.org/licenses/by/4.0/',
    changes:
      'Table 1, positions checked against two other lists and corrected where two of them agree, ages split into bounds.',
  },
  positions: [
    {
      publisher: 'NASA Johnson Space Center',
      title: 'Earth Impact Database (2006 copy)',
      url: NASA,
    },
    {
      publisher: 'Wikidata',
      title: 'impact craters on Earth',
      url: 'https://www.wikidata.org/',
      licence: 'CC0',
    },
  ],
  published: '2020-01',
  retrieved: [article, nasa, wikidata].map((s) => s.retrieved).sort()[0],
  confirmed,
  settled: Object.keys(places).length,
  alone: alone.length,
};
const text = `${JSON.stringify(about, null, 2).slice(0, -2)},\n  "craters": [\n${craters
  .sort((a, b) => b[4] - a[4] || (a[0] < b[0] ? -1 : 1))
  .map((row) => `    ${JSON.stringify(row)}`)
  .join(',\n')}\n  ]\n}\n`;
console.log(
  `${craters.length} cratères, ${confirmed} lieux confirmés par deux listes, ${Object.keys(places).length} tranchés, ${alone.length} sans témoin, ${craters.filter((row) => row.at(-1)).length} petits au lieu arrondi ; ${text.length} caractères`
);
if (check) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text)
    fail(`${OUT} a dérivé`);
} else {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, text);
}
console.log(check ? 'à jour' : 'écrit');
