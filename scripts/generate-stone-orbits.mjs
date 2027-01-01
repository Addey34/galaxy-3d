#!/usr/bin/env node
/* global AbortSignal, Buffer, console, fetch, process */
/**
 * D'OÙ VENAIENT LES PIERRES FILMÉES (`pnpm stones:generate`, lot 53) : l'orbite autour du Soleil de vingt-cinq météorites dont la chute a
 * été mesurée. Source : Granvik et Brown 2018 (arXiv 1804.07229, CC BY 4.0), qui ont recalculé toutes ces orbites de la même façon.
 *
 *   node scripts/generate-stone-orbits.mjs [--check] [--refresh]
 *
 * Écrit `public/assets/meteorites/orbits.json`. Cache `.cache/stone-orbits/`. `--check` n'écrit rien, code 1 si le fichier a dérivé.
 *
 * TÉMOINS, tous obligatoires :
 * - la pierre a touché la Terre : son orbite passe donc là où la Terre se trouvait à l'instant de la chute. Un chiffre mal recopié, un
 *   angle dans un autre repère, une date fausse, et elle passe à côté ;
 * - q et Q, publiés dans une autre table, sont bien a(1 - e) et a(1 + e) ;
 * - la date et le pays viennent aussi d'une AUTRE liste (Shober 2025, arXiv 2508.08409, CC BY 4.0).
 *
 * La ceinture d'astéroïdes est celle du JPL (demi-grand axe de 2,0 à 3,2 UA), lue dans sa page.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { fromTar } from './lib/orbit-fit.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/stone-orbits');
const OUT = join(ROOT, 'public/assets/meteorites/orbits.json');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');
const DEG = Math.PI / 180;
const CC_BY = 'creativecommons.org/licenses/by/4.0/';
/** Ce que l'orbite peut manquer la Terre, en UA : 0,005 au pire, pour une orbite connue à 0,27 UA près. */
const MISS_AU = 0.006;
/** Le nom écrit dans la seconde liste quand il diffère, et le pays (code ISO) qu'elle doit donner. */
const COUNTRIES = {
  'Czech Rep.': 'CZ',
  USA: 'US',
  Canada: 'CA',
  Germany: 'DE',
  Spain: 'ES',
  Australia: 'AU',
  Sudan: 'SD',
  Denmark: 'DK',
  Slovenia: 'SI',
  Slovakia: 'SK',
  Croatia: 'HR',
  Russia: 'RU',
};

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
  return Buffer.from(await answer.arrayBuffer());
};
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
/** Le texte d'un article et sa licence, lue sur sa page. */
const article = (id, file) =>
  cached(`${id}.json`, async () => {
    const page = (await ask(`https://arxiv.org/abs/${id}`)).toString('utf8');
    if (!page.includes(CC_BY)) fail(`${id} : la page ne dit plus CC BY 4.0`);
    const tar = gunzipSync(await ask(`https://arxiv.org/e-print/${id}`));
    return { tex: fromTar(tar, file).toString('utf8') };
  });

const orbits = await article('1804.07229', 'meteorite_sources.tex');
const other = await article('2508.08409', 'main.tex');
const belt = await cached('belt.json', async () => {
  const page = await ask('https://ssd-api.jpl.nasa.gov/doc/sbdb_filter.html');
  return { text: page.toString('utf8') };
});
if (!belt.text.includes('(2.0 au &lt; a &lt; 3.2 au; q &gt; 1.666 au)'))
  fail('la page du JPL ne définit plus la ceinture comme attendu');

/** « P\v{r}\'ibram », « Ko\v sice » → « Příbram », « Košice ». */
const MARKS = { v: '\u030c', "'": '\u0301', '~': '\u0303' };
const plain = (tex) =>
  tex
    .replace(/\\([v'~])\s*(?:\{(\w)\}|(\w))/g, (_, mark, a, b) =>
      `${a ?? b}${MARKS[mark]}`.normalize('NFC')
    )
    // L'apostrophe de « Zd'ár » est le signe de la lettre ď.
    .replace("d'á", 'ďá')
    .replace(/\s+/g, ' ')
    .trim();
const bare = (name) =>
  name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const numbers = (cell) => (cell.match(/-?\d+\.?\d*/g) ?? []).map(Number);
/** Les lignes d'une table, rangées par nom. */
const table = (label) => {
  const from = orbits.tex.indexOf(`\\label{${label}}`);
  const head = orbits.tex.indexOf(
    '\\hline',
    orbits.tex.indexOf('\\hline', from) + 1
  );
  const end = orbits.tex.indexOf('\\hline', head + 1);
  const rows = orbits.tex
    .slice(head + 6, end)
    .split('\n')
    .filter((line) => line.includes('&'))
    .map((line) => line.replace(/\\\\\s*$/, '').split('&'));
  if (rows.length !== 25) fail(`${label} : ${rows.length} lignes`);
  return new Map(rows.map(([name, ...cells]) => [plain(name), cells]));
};
const falls = table('table:trajectorydata');
const elements = table('table:orbits');
const reaches = table('table:qcapqvgvh');
const list = new Map(
  other.tex
    .slice(other.tex.indexOf('\\label{tab:meteorite_falls}'))
    .split('\n')
    .filter((line) => /&\s*\d{4}\/\d\d\/\d\d\s*&/.test(line))
    .map((line) => line.split('&').map((cell) => cell.trim()))
    .map(([name, , place, date]) => [
      bare(name),
      { place, date: date.replaceAll('/', '-') },
    ])
);

/** La longitude (écliptique J2000, degrés) et la distance (UA) de la Terre vue du Soleil : formule basse précision, 0,01 degré. */
const earthAt = (mjd) => {
  const d = mjd - 51544.5;
  const g = (357.529 + 0.98560028 * d) * DEG;
  return {
    lon:
      280.459 +
      0.98564736 * d +
      1.915 * Math.sin(g) +
      0.02 * Math.sin(2 * g) +
      180 -
      0.0000382 * d,
    r: 1.00014 - 0.01671 * Math.cos(g) - 0.00014 * Math.cos(2 * g),
  };
};

const stones = [...elements].map(([name, cells]) => {
  const [a, e, i, node, peri, [mjd]] = cells.map(numbers);
  const [q, Q] = reaches.get(name).map(numbers);
  const [day, hours] = falls.get(name);
  const said = list.get(bare(name));
  if (!said) fail(`${name} : absente de la seconde liste`);
  const at = new Date((mjd - 40587) * 86_400_000).toISOString();
  // Košice : la table des chutes écrit la latitude à la place de la longitude ; le pays vient de la seconde liste, le lieu n'est pas repris.
  if (day.trim() !== at.slice(0, 10) || said.date !== at.slice(0, 10))
    fail(`${name} : ${day.trim()}, ${said.date} et ${at} ne s'accordent pas`);
  if (Math.abs((mjd % 1) * 24 - Number(hours)) > 0.01)
    fail(`${name} : ${hours} h contre ${(mjd % 1) * 24}`);
  for (const [label, value, [published, margin]] of [
    ['q', a[0] * (1 - e[0]), q],
    ['Q', a[0] * (1 + e[0]), Q],
  ])
    if (Math.abs(value - published) > Math.max(margin, 0.002))
      fail(`${name} : ${label} = ${value}, publié ${published}`);
  const earth = earthAt(mjd);
  const at360 = (earth.lon - node[0] - peri[0]) % 360;
  const r =
    (a[0] * (1 - e[0] ** 2)) /
    (1 + e[0] * Math.cos((earth.lon - node[0] - peri[0]) * DEG));
  if (Math.abs(r - earth.r) > MISS_AU)
    fail(`${name} : son orbite manque la Terre de ${r - earth.r} UA`);
  const country = COUNTRIES[said.place];
  if (!country) fail(`${name} : pays inconnu, ${said.place}`);
  return {
    id: bare(name).replace(/[^a-z]+/g, '-'),
    name,
    country,
    fell: at.slice(0, 16) + 'Z',
    a: a[0],
    e: e[0],
    i: i[0],
    node: node[0],
    peri: peri[0],
    at: Number(((at360 + 360) % 360).toFixed(1)),
    nearest: q,
    farthest: Q,
  };
});

const text = `${JSON.stringify(
  {
    source: {
      publisher: 'arXiv',
      title:
        'Identification of meteorite source regions in the Solar System (Granvik, Brown 2018)',
      url: 'https://arxiv.org/abs/1804.07229',
      licence: 'CC BY 4.0',
    },
    retrieved: orbits.retrieved,
    belt: {
      fromAU: 2,
      toAU: 3.2,
      url: 'https://ssd-api.jpl.nasa.gov/doc/sbdb_filter.html',
    },
    /** Combien de chutes la liste de 2025 recense. */
    known: list.size,
    stones,
  },
  null,
  1
)}\n`;
if (check) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text)
    fail(`${OUT} a dérivé : relancer sans --check`);
  console.log('à jour');
} else {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, text);
  console.log(
    `${stones.length} orbites, ${list.size} chutes recensées → ${OUT}`
  );
}
