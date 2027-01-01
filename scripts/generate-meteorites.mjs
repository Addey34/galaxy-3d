#!/usr/bin/env node
/* global AbortSignal, Buffer, URL, console, fetch, process, setTimeout */
/**
 * LES MÉTÉORITES (`pnpm meteorites:generate`, lot 50) : les pierres qu'on a vues tomber, les plus lourdes qu'on a trouvées, et celles qui
 * viennent de la Lune, de Mars et de Vesta. Source : le « Catalogue of Meteorites » du Muséum d'histoire naturelle de Londres, CC BY-SA,
 * arrêté à juin 2002. La base officielle (Meteoritical Bulletin) refuse les lectures automatiques, et la copie que la NASA en publie ne
 * dit pas ses droits : ni l'une ni l'autre n'est lue.
 *
 *   node scripts/generate-meteorites.mjs [--check] [--refresh]
 *
 * Écrit `public/assets/meteorites/catalogue.json` (sous la licence du catalogue, nommée dedans) et `src/config/meteoriteOriginIndex.json`
 * (les fiches des mondes). Cache `.cache/meteorites/`. `--check` n'écrit rien, code 1 si un fichier a dérivé.
 *
 * N'EST PAS GARDÉ, et compté : une entrée que le catalogue juge douteuse ou fausse, une chute sans lieu ou sans année. Un mois ou un jour
 * incertains (« 26 or 28 ») ne sont pas devinés : seule l'année reste. REFUSÉ : deux écritures d'un même lieu qui se contredisent.
 *
 * TÉMOINS : L'Aigle, Hoba, Nakhla et Allende, à leur place, à leur date et à leur poids.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/meteorites');
const OUT = join(ROOT, 'public/assets/meteorites/catalogue.json');
const INDEX = join(ROOT, 'src/config/meteoriteOriginIndex.json');
const API = 'https://data.nhm.ac.uk/api/3/action';
const DATASET = 'metcat';
const RESOURCE = '96dc3c09-49fd-4af6-b2fb-5a48a76d09ee';
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');
/** À partir de ce poids, une météorite trouvée est montrée (grammes). */
const HEAVY_GRAMS = 1e6;
/** Écart admis entre les degrés écrits et les degrés décimaux. */
const SAME_PLACE_DEG = 0.02;
const MONTHS =
  'January February March April May June July August September October November December'.split(
    ' '
  );
const { sources, worlds } = JSON.parse(
  readFileSync(join(ROOT, 'scripts/meteorite-targets.json'), 'utf8')
);

const fail = (message) => {
  console.error(`REFUSÉ : ${message}`);
  process.exit(1);
};
const today = () => new Date().toISOString().slice(0, 10);
const ask = async (url) => {
  for (let attempt = 0; ; attempt++) {
    const answer = await fetch(url, {
      headers: { 'user-agent': 'small-body-catalogue/1.0' },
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
  const value = { retrieved: today(), ...(await load()) };
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(file, JSON.stringify(value));
  return value;
};

const catalogue = await cached('catalogue.json', async () => {
  const about = (await (await ask(`${API}/package_show?id=${DATASET}`)).json())
    .result;
  const records = [];
  for (let after = null; ;) {
    const url = new URL(`${API}/datastore_search`);
    url.searchParams.set('resource_id', RESOURCE);
    url.searchParams.set('limit', '1000');
    if (after) url.searchParams.set('after', JSON.stringify(after));
    const { result } = await (await ask(url)).json();
    records.push(...result.records);
    if (!result.after || result.records.length === 0) {
      if (records.length !== result.total)
        fail(`${records.length} lignes reçues, ${result.total} annoncées`);
      break;
    }
    after = result.after;
  }
  return { licence: about.license_id, author: about.author, records };
});
if (catalogue.licence !== 'cc-by-sa')
  fail(`licence déclarée : ${catalogue.licence}, relire les droits`);

const UNITS = { mg: 0.001, g: 1, kg: 1e3, t: 1e6 };
/** « > 2 t », « 3-4 kg », « 14.15 kg » → grammes ; le bas d'une fourchette. Sans unité, le poids ne se devine pas. */
const grams = (text) => {
  const found = /^\D*?([\d,]*\.?\d+)\s*(?:-\s*[\d.]+\s*)?(mg|g|kg|t)\b/i.exec(
    text ?? ''
  );
  return found
    ? Number(
        (
          Number(found[1].replaceAll(',', '')) * UNITS[found[2].toLowerCase()]
        ).toPrecision(6)
      )
    : null;
};
const written = (text) => {
  const found =
    /^(\d+)° *(?:(\d+(?:\.\d+)?)'(?!'))? *(?:(\d+(?:\.\d+)?)'')? *([NSEW])$/.exec(
      (text ?? '').trim()
    );
  return found
    ? (Number(found[1]) +
        Number(found[2] ?? 0) / 60 +
        Number(found[3] ?? 0) / 3600) *
        ('SW'.includes(found[4]) ? -1 : 1)
    : null;
};

const origins = Object.fromEntries(
  Object.entries(worlds).flatMap(([world, { groups }]) =>
    groups.map((group) => [group, world])
  )
);
const ORIGIN_CODES = { moon: 1, mars: 2, vesta: 3 };
const KINDS = { Stone: 0, Iron: 1, 'Stony-iron': 2, 'Stony-Iron': 2 };

const valid = catalogue.records.filter((r) => r.Validity === 'Valid');
const clashes = [];
const row = (r) => {
  const [lat, lon] = [r['Decimal latitude'], r['Decimal longitude']];
  for (const [text, value] of [
    [r['Verbatim latitude'], lat],
    [r['Verbatim longitude'], lon],
  ]) {
    const said = written(text);
    if (said !== null && Math.abs(said - value) > SAME_PLACE_DEG)
      clashes.push(`${r.Name} : ${text} et ${value}`);
  }
  const month = MONTHS.indexOf(r.Month) + 1;
  // Une saisie de tableur glisse ici (Mamra Springs, jour « 42125 ») : un jour que le mois n'a pas est un jour inconnu.
  const day = month && /^\d+$/.test(r.Day ?? '') ? Number(r.Day) : 0;
  const lastDay = new Date(Date.UTC(Number(r.Year), month, 0)).getUTCDate();
  return [
    r.Name,
    Number(r.Year),
    month,
    day <= lastDay ? day : 0,
    Number(lat.toFixed(3)),
    Number(lon.toFixed(3)),
    grams(r['Recovered weight']),
    KINDS[r.Type] ?? null,
    ORIGIN_CODES[origins[r.Group]] ?? 0,
  ];
};
const placed = (r) =>
  typeof r['Decimal latitude'] === 'number' &&
  typeof r['Decimal longitude'] === 'number' &&
  /^\d+$/.test(r.Year ?? '');
const order = (a, b) =>
  a[1] - b[1] || a[2] - b[2] || a[3] - b[3] || (a[0] < b[0] ? -1 : 1);

const seen = valid.filter((r) => r['Find or fall'] === 'Fall');
const falls = seen.filter(placed).map(row).sort(order);
const finds = valid
  .filter(
    (r) =>
      r['Find or fall'] === 'Find' &&
      placed(r) &&
      ((grams(r['Recovered weight']) ?? 0) >= HEAVY_GRAMS ||
        ['moon', 'mars'].includes(origins[r.Group]))
  )
  .map(row)
  .sort(order);
if (clashes.length > 0) fail(`lieux contradictoires :\n${clashes.join('\n')}`);

for (const [list, name, ...expected] of [
  [falls, "L'Aigle", 1803, 4, 26, 48.767, 0.633, 37_000],
  [falls, 'Nakhla', 1911, 6, 28, 31.317, 30.35, 10_000],
  [falls, 'Allende', 1969, 2, 8, 26.967, -105.317, 2_000_000],
  [finds, 'Hoba', 1920, 0, 0, -19.583, 17.917, 60_000_000],
]) {
  const found = list.find((r) => r[0] === name)?.slice(1, 7);
  if (JSON.stringify(found) !== JSON.stringify(expected))
    fail(`témoin ${name} : ${found}, attendu ${expected}`);
}

// --- Ce que chaque monde nous a envoyé.
const ENTITIES = { amp: '&', apos: "'", quot: '"', nbsp: ' ', ndash: '–' };
const plain = (text) =>
  text
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(x?)([0-9a-f]+);/gi, (_, hex, code) =>
      String.fromCodePoint(parseInt(code, hex ? 16 : 10))
    )
    .replace(/&(\w+);/g, (whole, name) => ENTITIES[name.toLowerCase()] ?? whole)
    .replace(/[\u2019\u2018]/g, "'")
    .replace(/[\s\u00a0]+/g, ' ');
const pages = {};
for (const [key, { url }] of Object.entries(sources)) {
  const name = createHash('sha256').update(url).digest('hex').slice(0, 16);
  pages[key] = await cached(`${name}.json`, async () => {
    const bytes = Buffer.from(await (await ask(url)).arrayBuffer());
    if (!url.endsWith('.pdf')) return { url, text: bytes.toString('utf8') };
    if (bytes.subarray(0, 5).toString() !== '%PDF-')
      fail(`${url} : pas un PDF`);
    mkdirSync(CACHE, { recursive: true });
    const book = join(CACHE, `${name}.pdf`);
    writeFileSync(book, bytes);
    return {
      url,
      text: execFileSync('pdftotext', ['-enc', 'UTF-8', book, '-']).toString(),
    };
  });
}
const index = {
  sources: {
    meteoriteCatalogue: {
      publisher: 'Natural History Museum, London',
      title: 'Catalogue of Meteorites',
      url: `https://data.nhm.ac.uk/dataset/${DATASET}`,
      retrieved: catalogue.retrieved,
    },
    ...Object.fromEntries(
      Object.entries(sources).map(([key, source]) => [
        key,
        { ...source, retrieved: pages[key].retrieved },
      ])
    ),
  },
  worlds: Object.fromEntries(
    Object.entries(worlds).map(([world, target]) => {
      const quotes = target.proofs.map(({ source, quote }) => {
        if (!plain(pages[source].text).includes(quote))
          fail(`« ${quote} » absent de ${sources[source].url}`);
        return quote;
      });
      for (const number of [
        target.known,
        target.massKg,
        ...(target.alsoFell ?? []).flat(),
      ])
        if (
          number !== undefined &&
          !quotes.some((quote) => quote.includes(String(number)))
        )
          fail(`${world} : aucune phrase ne porte ${number}`);
      for (const [name, year] of target.alsoFell ?? [])
        if (!quotes.some((q) => q.includes(name) && q.includes(String(year))))
          fail(`${world} : aucune phrase ne dit ${name} en ${year}`);
      const mine = valid.filter((r) => target.groups.includes(r.Group));
      const fell = falls
        .filter((r) => r[8] === ORIGIN_CODES[world])
        .map((r) => [r[0], r[1]]);
      return [
        world,
        {
          known: target.known ?? null,
          massKg: target.massKg ?? null,
          listed: mine.length,
          fell: mine.filter((r) => r['Find or fall'] === 'Fall').length,
          falls: world === 'vesta' ? [] : [...fell, ...(target.alsoFell ?? [])],
          sources: [
            'meteoriteCatalogue',
            ...new Set(target.proofs.map((proof) => proof.source)),
          ],
        },
      ];
    })
  ),
};

const head = {
  source: {
    publisher: 'Natural History Museum, London',
    title: 'Catalogue of Meteorites',
    author: catalogue.author,
    url: `https://data.nhm.ac.uk/dataset/${DATASET}`,
    licence: 'CC BY-SA',
    licenceUrl: 'https://opendefinition.org/licenses/cc-by-sa/',
    changes:
      'Selection of entries, months as numbers, weights in grams, coordinates to three decimals.',
  },
  retrieved: catalogue.retrieved,
  until: '2002-06',
  records: catalogue.records.length,
  valid: valid.length,
  antarctica: valid.filter((r) => r.Country === 'Antarctica').length,
  witnessed: seen.length,
  withoutPlaceOrYear: seen.length - falls.length,
};
const list = (rows) => rows.map((r) => `    ${JSON.stringify(r)}`).join(',\n');
const text = `${JSON.stringify(head, null, 2).slice(0, -2)},\n  "falls": [\n${list(falls)}\n  ],\n  "finds": [\n${list(finds)}\n  ]\n}\n`;
const worldsText = `${JSON.stringify(index, null, 2)}\n`;
console.log(
  `${catalogue.records.length} entrées lues le ${catalogue.retrieved} ; ${falls.length} chutes vues et situées sur ${seen.length}, ${finds.length} trouvailles gardées ; ${text.length} caractères`
);
for (const [file, content] of [
  [OUT, text],
  [INDEX, worldsText],
])
  if (check) {
    if (!existsSync(file) || readFileSync(file, 'utf8') !== content)
      fail(`${file} a dérivé`);
  } else {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
console.log(check ? 'à jour' : 'écrit');
