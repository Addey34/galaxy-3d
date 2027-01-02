/* global AbortSignal, Buffer, console, fetch, process, URLSearchParams */
/**
 * LA CEINTURE D'ASTÉROÏDES ET SES TROUS (`pnpm belt:generate`, lot 89) → `public/assets/belt-gaps/`.
 *
 * Toutes les orbites de la base du JPL (SBDB, domaine public) entre 1,9 et 5,5 UA jusqu'à la magnitude 15 : la ceinture, les Hilda, les Troyens de
 * Jupiter. `orbits.bin` : six colonnes de 16 bits (demi-grand axe, excentricité, inclinaison, nœud, argument, anomalie moyenne ramenée à une
 * même date), puis une colonne d'un octet (le groupe). Rangées par distance moyenne. `index.json` : les comptes.
 *
 * Ces orbites sont des ellipses simples, celles d'un seul jour : Jupiter les déforme. Le script mesure l'écart avec les trajectoires de JPL Horizons
 * que Galaxy livre (neuf astéroïdes, vingt ans de chaque côté) et refuse plus de sept degrés ; la couche s'efface hors de ces années.
 *
 * Témoins : cet écart ; chacun des quatre vides à moitié vide au moins ; les deux essaims à 60 degrés de Jupiter. `--refresh` relit la source,
 * `--check` compare sans écrire. Cache : `.cache/belt/`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { Body, Ecliptic, HelioVector, MakeTime } from 'astronomy-engine';

const ROOT = resolve(import.meta.dirname, '..');
const CACHE = join(ROOT, '.cache/belt');
const OUT = join(ROOT, 'public/assets/belt-gaps');
const EPHEMERIDES = join(ROOT, 'public/assets/ephemerides');
const refresh = process.argv.includes('--refresh');
const check = process.argv.includes('--check');

const API = 'https://ssd-api.jpl.nasa.gov/sbdb_query.api';
const FAINTEST = 15;
const RANGE = [1.9, 5.5];
const YEARS = 20;
const WORST_DEG = 7;
/** La largeur d'un vide qu'on compte, et celle de ses deux bords (UA). */
const HALF_GAP = 0.005;
const SIDE = [0.04, 0.08];
const JUPITER_AU = 5.2026;
/** 1,9 million de miles : d'un astéroïde de plus d'un mile à son voisin (NASA, questions sur la mission Dawn). */
const EMPTY_KM = 3_000_000;
/** Tours de l'astéroïde pour tours de Jupiter. */
const RESONANCES = [
  [3, 1],
  [5, 2],
  [7, 3],
  [2, 1],
];
/** Ce que disent la fiche et la visite, cherché dans la page citée. */
const PAGES = {
  gaps: {
    url: 'https://ssd.jpl.nasa.gov/diagrams/mb_hist.html',
    file: 'mb-hist.html',
    says: [
      'caused by mean-motion resonances between an asteroid and jupiter',
      'completes 3 orbits for every 1 orbit of jupiter',
    ],
  },
  kirkwood: {
    url: 'https://en.wikipedia.org/wiki/Kirkwood_gap',
    file: 'kirkwood.html',
    says: [
      'first noticed in 1866 by daniel kirkwood',
      'evolve onto planet-crossing orbits within a few million years',
      'the gaps are not seen in a simple snapshot',
    ],
  },
  hildas: {
    url: 'https://en.wikipedia.org/wiki/Hilda_asteroid',
    file: 'hilda.html',
    says: ['while jupiter orbits twice, the hildas orbit three times'],
  },
  trojans: {
    url: 'https://en.wikipedia.org/wiki/Jupiter_trojan',
    file: 'trojan.html',
    says: [
      'the greek camp in front of and the trojan camp trailing behind jupiter',
    ],
  },
  mass: {
    url: 'https://science.nasa.gov/solar-system/asteroids/facts/',
    file: 'nasa-facts.html',
    says: [
      'total mass of all the asteroids combined is less than that of earth',
      'brought an end to the formation of planetary bodies in this region',
    ],
  },
  empty: {
    url: 'https://science.nasa.gov/mission/dawn/faq/',
    file: 'dawn-faq.html',
    says: [
      'about 1.9 million miles',
      'the asteroid belt is mostly empty space',
    ],
  },
};

mkdirSync(CACHE, { recursive: true });
async function cached(name, url) {
  const path = join(CACHE, name);
  if (!refresh && existsSync(path)) return readFileSync(path, 'utf8');
  const answer = await fetch(url, {
    headers: { 'User-Agent': 'small-body-catalogue/1.0' },
    signal: AbortSignal.timeout(120_000),
  });
  if (!answer.ok) throw new Error(`${url} : ${answer.status}`);
  const text = await answer.text();
  writeFileSync(path, text);
  if (name === 'orbits.json')
    writeFileSync(
      join(CACHE, 'read.txt'),
      new Date().toISOString().slice(0, 10)
    );
  return text;
}
const ask = (fields, filters, extra = {}) =>
  `${API}?${new URLSearchParams({ fields, 'sb-cdata': JSON.stringify({ AND: filters }), ...extra })}`;

const between = `a|RG|${RANGE[0]}|${RANGE[1]}`;
const answer = JSON.parse(
  await cached(
    'orbits.json',
    ask('pdes,class,a,e,i,om,w,ma,epoch,H', [between, `H|LT|${FAINTEST}`], {
      'full-prec': '1',
    })
  )
);
const known = JSON.parse(
  await cached('known.json', ask('pdes', [between], { limit: '1' }))
).count;
for (const { url, file, says } of Object.values(PAGES)) {
  const text = (await cached(file, url))
    .replace(/<script[\s\S]*?<\/script>/g, ' ')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\[[^\]]{1,6}\]/g, ' ')
    .replace(/\s+/g, ' ')
    .replace(/ ([,.;:])/g, '$1')
    .toLowerCase();
  for (const phrase of says)
    if (!text.includes(phrase))
      throw new Error(`${url} ne dit plus « ${phrase} »`);
}

const turn = (deg) => ((deg % 360) + 360) % 360;
const RAD = Math.PI / 180;
const motion = (a) => 0.9856076686 / a ** 1.5;
const rows = answer.data.map(([id, kind, ...numbers]) => {
  const [a, e, i, node, peri, mean, epoch, h] = numbers.map(Number);
  if (!(a > RANGE[0] && a < RANGE[1] && e >= 0 && e < 1 && i >= 0))
    throw new Error(`orbite illisible : ${id}`);
  return { id, kind, a, e, i, node, peri, mean, epoch, h };
});
/** La date la plus partagée ; les autres orbites y sont amenées par leur mouvement moyen. */
const dates = new Map();
for (const { epoch } of rows) dates.set(epoch, (dates.get(epoch) ?? 0) + 1);
const epochJd = [...dates].sort((x, y) => y[1] - x[1])[0][0];
for (const row of rows) {
  row.mean = turn(row.mean + motion(row.a) * (epochJd - row.epoch));
  row.epoch = epochJd;
}

const time = MakeTime(new Date((epochJd - 2440587.5) * 86_400_000));
const jupiter = Ecliptic(HelioVector(Body.Jupiter, time)).elon;
for (const row of rows) {
  const ahead = turn(row.node + row.peri + row.mean - jupiter);
  // Hilda : les bornes de l'article de Wikipédia, d'après Brož et Vokrouhlický.
  row.group =
    row.kind === 'TJN'
      ? ahead < 180
        ? 2
        : 3
      : row.a > 3.7 && row.a < 4.2 && row.e <= 0.3 && row.i <= 20
        ? 1
        : 0;
  row.ahead = ahead;
}
rows.sort((x, y) => x.a - y.a || (x.id < y.id ? -1 : 1));

const median = (list) => list.sort((x, y) => x - y)[list.length >> 1];
for (const [group, want] of [
  [2, 60],
  [3, 300],
]) {
  const middle = median(
    rows.filter((row) => row.group === group).map((row) => row.ahead)
  );
  if (!(Math.abs(middle - want) < 8))
    throw new Error(`essaim ${group} à ${middle}° de Jupiter`);
}

/** Position autour du Soleil, en UA, dans l'écliptique. */
function seat({ a, e, i, node, peri, mean, epoch }, jd) {
  const m = (mean + motion(a) * (jd - epoch)) * RAD;
  let bend = m;
  for (let k = 0; k < 20; k++)
    bend -= (bend - e * Math.sin(bend) - m) / (1 - e * Math.cos(bend));
  const x = a * (Math.cos(bend) - e);
  const y = a * Math.sqrt(1 - e * e) * Math.sin(bend);
  const [cw, sw] = [Math.cos(peri * RAD), Math.sin(peri * RAD)];
  const [co, so] = [Math.cos(node * RAD), Math.sin(node * RAD)];
  const [ci, si] = [Math.cos(i * RAD), Math.sin(i * RAD)];
  return [
    (cw * co - sw * so * ci) * x - (sw * co + cw * so * ci) * y,
    (cw * so + sw * co * ci) * x - (sw * so - cw * co * ci) * y,
    sw * si * x + cw * si * y,
  ];
}

/** Témoin : ces ellipses simples contre les trajectoires d'Horizons livrées. */
const manifest = JSON.parse(
  readFileSync(join(EPHEMERIDES, 'manifest.json'), 'utf8')
).bodies;
let worst = 0;
for (const [name, id] of Object.entries({
  ceres: '1',
  vesta: '4',
  psyche: '16',
  hygiea: '10',
  hektor: '624',
  patroclus: '617',
  eurybates: '3548',
  orus: '21900',
  leucus: '11351',
})) {
  const { file, startJdTdb, stepDays } = manifest[name];
  const path = join(EPHEMERIDES, file);
  if (!existsSync(path)) throw new Error(`trajectoire absente : ${file}`);
  const bytes = readFileSync(path);
  const row = rows.find((each) => each.id === id);
  for (let year = -YEARS; year <= YEARS; year += 2) {
    const k = Math.round((epochJd + year * 365.25 - startJdTdb) / stepDays);
    const truth = [0, 1, 2].map((n) => bytes.readDoubleLE((k * 6 + n) * 8));
    const ours = seat(row, startJdTdb + k * stepDays);
    const dot = truth.reduce((sum, v, n) => sum + v * ours[n], 0);
    const angle =
      Math.acos(Math.min(1, dot / Math.hypot(...truth) / Math.hypot(...ours))) /
      RAD;
    if (!(angle < WORST_DEG))
      throw new Error(`${name} : ${angle.toFixed(1)}° d'écart à ${year} ans`);
    worst = Math.max(worst, angle);
  }
}

const inside = (low, high) =>
  rows.filter(({ a }) => a >= low && a < high).length;
const gaps = RESONANCES.map(([laps, of]) => {
  const au = JUPITER_AU * (of / laps) ** (2 / 3);
  const count = inside(au - HALF_GAP, au + HALF_GAP);
  const beside =
    (inside(au - SIDE[1], au - SIDE[0]) + inside(au + SIDE[0], au + SIDE[1])) /
    2;
  // Les bords sont quatre fois plus larges que le vide.
  const left = (count / (beside / 4)) * 100;
  if (!(left < 50)) throw new Error(`${laps}:${of} : pas de vide (${left} %)`);
  return { laps, of, au: Number(au.toFixed(3)), leftPercent: Math.round(left) };
});

const unit = (value, span) => Math.round((value / span) * 65_536) % 65_536;
const columns = [
  (r) => Math.round(((r.a - RANGE[0]) / (RANGE[1] - RANGE[0])) * 65_535),
  (r) => Math.round(r.e * 65_535),
  (r) => Math.round((r.i / 180) * 65_535),
  (r) => unit(r.node, 360),
  (r) => unit(r.peri, 360),
  (r) => unit(r.mean, 360),
];
const bytes = Buffer.alloc(rows.length * 13);
columns.forEach((read, c) =>
  rows.forEach((row, k) =>
    bytes.writeUInt16LE(read(row), (c * rows.length + k) * 2)
  )
);
rows.forEach((row, k) => bytes.writeUInt8(row.group, rows.length * 12 + k));

const size = (albedo) =>
  Math.round((1329 / Math.sqrt(albedo)) * 10 ** (-FAINTEST / 5));
const index = {
  retrieved: readFileSync(join(CACHE, 'read.txt'), 'utf8').trim(),
  source: 'https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html',
  pages: Object.fromEntries(
    Object.entries(PAGES).map(([name, { url }]) => [name, url])
  ),
  faintest: FAINTEST,
  rangeAu: RANGE,
  epochJd,
  years: YEARS,
  driftDeg: Math.ceil(worst),
  objects: rows.length,
  known,
  groups: [0, 1, 2, 3].map(
    (group) => rows.filter((row) => row.group === group).length
  ),
  /** Diamètre d'un astéroïde de cette magnitude, clair (25 % de la lumière rendue) puis sombre (5 %). */
  sizeKm: [size(0.25), size(0.05)],
  emptyKm: EMPTY_KM,
  gaps,
};
console.log(JSON.stringify(index));

const files = {
  'index.json': Buffer.from(`${JSON.stringify(index)}\n`),
  'orbits.bin': bytes,
};
mkdirSync(OUT, { recursive: true });
let wrong = 0;
for (const [name, content] of Object.entries(files)) {
  const path = join(OUT, name);
  if (!check) writeFileSync(path, content);
  else if (!existsSync(path) || !readFileSync(path).equals(content)) {
    console.error(`${name} ne correspond plus à sa source`);
    wrong++;
  }
}
console.log(
  `${rows.length} orbites, ${(bytes.length / 1e6).toFixed(2)} Mo, écart ${worst.toFixed(2)}° en ${YEARS} ans`
);
process.exitCode = wrong ? 1 : 0;
