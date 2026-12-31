#!/usr/bin/env node
/* global AbortSignal, Buffer, console, fetch, process */
/**
 * LES ROUTES DES ROVERS SUR MARS (lot 41, 2026-12-31) : le tracé que Spirit, Opportunity, Curiosity et Perseverance ont suivi, jour
 * martien par jour martien, et la distance parcourue à la fin de chacun.
 *
 *   node scripts/generate-rover-routes.mjs [--check] [--refresh]
 *
 * SOURCES (cache `.cache/rover-routes/`, `--refresh` les redemande ; la date de lecture est celle de la RÉPONSE) :
 *  - Curiosity et Perseverance : les fichiers de parcours de la NASA (`traverse` : la ligne ; `waypoints` : les arrêts, leur sol et la
 *    distance publiée). La ligne de Curiosity n'est pas datée : chaque arrêt y est retrouvé, dans l'ordre, à moins de 2 m ;
 *  - Spirit et Opportunity : les tracés corrigés du PDS (Geosciences Node), une archive dont la table porte la longitude et la latitude
 *    de chaque point. La distance est la longueur du tracé corrigé : les roues, qui patinent, en comptent une autre.
 *
 * RIEN N'EST DÉPLACÉ. Le 2026-12-31, un premier essai calait Spirit sur le point d'atterrissage de l'ODE : la route s'arrêtait à 150 m du
 * bord de Bonneville, que le rover a longé. Les positions de la source tombent, elles, sur les cratères de l'image livrée ; le point
 * d'atterrissage de ces deux rovers est donc devenu le premier point de leur route (`generate-landing-sites.mjs` lit ce fichier).
 *
 * LE SOL (jour martien) devient une date par la formule d'Allison et McEwen 2000 (minuit moyen au méridien de l'atterrissage). TÉMOIN :
 * l'horloge de bord de Perseverance, à la fin de chaque trajet, doit tomber dans le sol annoncé (560 trajets sur 562 le 2026-12-31 ; les
 * deux autres sont d'un jour en avance dans la source).
 *
 * LA DISTANCE des deux rovers en service est `dist_total_m`, publiée à chaque arrêt, et confrontée à la longueur de la ligne. Leur champ
 * `dist_km` ne sert pas : pour Curiosity il recule 300 fois et vaut 39,37 au sol 3708.
 *
 * Écrit public/assets/routes/mars.json ; `--check` n'écrit rien et sort en code 1 si le fichier livré a dérivé.
 */
import { inflateRawSync } from 'node:zlib';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public/assets/routes/mars.json');
const CACHE = join(ROOT, '.cache/rover-routes');
const AGENT = 'small-body-catalogue/1.0';

const M_PER_DEGREE = (3_396_190 * Math.PI) / 180;
const SOL_MS = 88_775_244;
/** Un détour plus petit que ça ne se voit pas à la finesse des images livrées (1 et 5 m). */
const TOLERANCE_M = 1;
/** Un arrêt de Curiosity doit tomber sur sa ligne à moins de cette distance. */
const ON_LINE_M = 2;

const MMGIS = 'https://mars.nasa.gov/mmgis-maps';
const PDS = 'https://an.rsl.wustl.edu/mera/AN/meri/MER/traverse';
const PDS_PAGE = 'https://an.rsl.wustl.edu/mera/AN/pages/mer/mer_traverse.htm';

/** `landed` : l'instant de l'atterrissage (UTC). `landingSol` : le numéro que la mission donne à ce jour-là. */
const ROVERS = [
  {
    name: 'Spirit',
    landed: '2004-01-04T04:35:00Z',
    landingSol: 1,
    zip: `${PDS}/MERA_traverse.zip`,
    source: { label: 'NASA PDS Geosciences Node', url: PDS_PAGE },
  },
  {
    name: 'Opportunity',
    landed: '2004-01-25T05:05:00Z',
    landingSol: 1,
    zip: `${PDS}/MERB_traverse_5130.zip`,
    source: { label: 'NASA PDS Geosciences Node', url: PDS_PAGE },
  },
  {
    name: 'Curiosity',
    landed: '2012-08-06T05:17:57Z',
    landingSol: 0,
    json: `${MMGIS}/MSL/Layers/json/MSL`,
    source: {
      label: 'NASA/JPL-Caltech, Curiosity',
      url: `${MMGIS}/MSL/Layers/json/MSL_waypoints.json`,
    },
  },
  {
    name: 'Perseverance',
    landed: '2021-02-18T20:55:00Z',
    landingSol: 0,
    json: `${MMGIS}/M20/Layers/json/M20`,
    source: {
      label: 'NASA/JPL-Caltech, Perseverance',
      url: `${MMGIS}/M20/Layers/json/M20_waypoints.json`,
    },
  },
];

const fail = (message) => {
  throw new Error(message);
};

async function read(url, refresh) {
  const file = join(CACHE, url.split('/').pop());
  const stamp = `${file}.date`;
  if (refresh || !existsSync(file) || !existsSync(stamp)) {
    const response = await fetch(url, {
      headers: { 'user-agent': AGENT },
      signal: AbortSignal.timeout(60_000),
    });
    const bytes = Buffer.from(await response.arrayBuffer());
    // Un site qui rend sa page d'erreur en 200 : ni un JSON ni une archive ne commence par « < ».
    if (!response.ok || bytes.toString('latin1', 0, 64).trim().startsWith('<'))
      fail(`${url} : HTTP ${response.status}, pas le fichier attendu`);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, bytes);
    writeFileSync(stamp, new Date().toISOString().slice(0, 10));
  }
  return {
    bytes: readFileSync(file),
    asOf: readFileSync(stamp, 'utf8').trim(),
  };
}

/** Le fichier de l'archive ZIP dont le nom finit ainsi, lu par le répertoire central. */
function unzip(bytes, suffix) {
  let end = bytes.length - 22;
  while (end >= 0 && bytes.readUInt32LE(end) !== 0x06054b50) end -= 1;
  let at = bytes.readUInt32LE(end + 16);
  for (let n = bytes.readUInt16LE(end + 10); n > 0; n -= 1) {
    const [name, extra, note] = [28, 30, 32].map((o) =>
      bytes.readUInt16LE(at + o)
    );
    if (bytes.toString('latin1', at + 46, at + 46 + name).endsWith(suffix)) {
      const local = bytes.readUInt32LE(at + 42);
      const start =
        local +
        30 +
        bytes.readUInt16LE(local + 26) +
        bytes.readUInt16LE(local + 28);
      const data = bytes.subarray(start, start + bytes.readUInt32LE(at + 20));
      return bytes.readUInt16LE(at + 10) === 0 ? data : inflateRawSync(data);
    }
    at += 46 + name + extra + note;
  }
  return fail(`aucun ${suffix} dans l'archive`);
}

/** Une table dBase III : un objet de nombres par ligne. */
function readDbf(bytes) {
  const [rows, header, width] = [
    bytes.readUInt32LE(4),
    bytes.readUInt16LE(8),
    bytes.readUInt16LE(10),
  ];
  const fields = [];
  let from = 1;
  for (let at = 32; bytes[at] !== 0x0d; at += 32) {
    const size = bytes[at + 16];
    fields.push({
      name: bytes.toString('latin1', at, at + 11).split('\0')[0],
      from,
      size,
    });
    from += size;
  }
  return Array.from({ length: rows }, (_, i) => {
    const row = header + i * width;
    return Object.fromEntries(
      fields.map((f) => [
        f.name,
        Number(
          bytes.toString('latin1', row + f.from, row + f.from + f.size).trim()
        ),
      ])
    );
  });
}

/** Distance en mètres entre deux points [lon, lat] voisins. */
const metres = (a, b) =>
  Math.hypot(
    (b[1] - a[1]) * M_PER_DEGREE,
    (b[0] - a[0]) * M_PER_DEGREE * Math.cos((a[1] * Math.PI) / 180)
  );

/** Millisecondes UTC du minuit moyen local qui ouvre le jour martien de l'atterrissage (Allison et McEwen 2000). */
function landingMidnight(landed, lon) {
  const ms = Date.parse(landed);
  // TT moins UTC : 32,184 s, plus les secondes intercalaires (32 en 2004, 35 en 2012, 37 en 2021).
  const year = new Date(ms).getUTCFullYear();
  const leap = year < 2006 ? 32 : year < 2015 ? 35 : 37;
  const jdTT = ms / 86_400_000 + 2_440_587.5 + (32.184 + leap) / 86_400;
  const msd = (jdTT - 2_451_549.5) / 1.0274912517 + 44_796 - 0.0009626;
  const local = (msd + lon / 360) % 1;
  return Math.round(ms - local * SOL_MS);
}

/** Douglas-Peucker : les points qui s'écartent de la corde de plus de `TOLERANCE_M`. */
function simplify(points) {
  if (points.length < 3) return points;
  const keep = new Set([0, points.length - 1]);
  const stack = [[0, points.length - 1]];
  const flat = points.map(([lon, lat]) => [
    (lon - points[0][0]) *
      M_PER_DEGREE *
      Math.cos((points[0][1] * Math.PI) / 180),
    (lat - points[0][1]) * M_PER_DEGREE,
  ]);
  while (stack.length) {
    const [a, b] = stack.pop();
    const [ax, ay] = flat[a];
    const dx = flat[b][0] - ax;
    const dy = flat[b][1] - ay;
    const length2 = dx * dx + dy * dy;
    let worst = 0;
    let at = -1;
    for (let i = a + 1; i < b; i += 1) {
      const px = flat[i][0] - ax;
      const py = flat[i][1] - ay;
      const t = length2
        ? Math.max(0, Math.min(1, (px * dx + py * dy) / length2))
        : 0;
      const d = Math.hypot(px - t * dx, py - t * dy);
      if (d > worst) [worst, at] = [d, i];
    }
    if (worst > TOLERANCE_M) {
      keep.add(at);
      stack.push([a, at], [at, b]);
    }
  }
  return points.filter((_, i) => keep.has(i));
}

const lines = (feature) =>
  feature.geometry.type === 'LineString'
    ? [feature.geometry.coordinates]
    : feature.geometry.coordinates;

/** Les tracés du site de la NASA : [{ sol, km, points }]. */
async function fromMmgis(rover, refresh) {
  const track = await read(`${rover.json}_traverse.json`, refresh);
  const stops = await read(`${rover.json}_waypoints.json`, refresh);
  const features = JSON.parse(track.bytes).features;
  const waypoints = JSON.parse(stops.bytes).features.map((f) => f.properties);
  const days = new Map();
  const add = (sol, points) => {
    if (!days.has(sol)) days.set(sol, []);
    days.get(sol).push(...points);
  };
  if (features[0].properties.sol !== undefined) {
    // Témoin : l'horloge de bord compte les secondes depuis le 1er janvier 2000, 11:58:55,816 UTC.
    const midnight = landingMidnight(rover.landed, waypoints[0].lon);
    let early = 0;
    for (const { properties: p } of features) {
      const at = Date.UTC(2000, 0, 1, 11, 58, 55, 816) + p.SCLK_END * 1000;
      const sol = Math.floor((at - midnight) / SOL_MS) + rover.landingSol;
      if (sol === p.sol - 1) early += 1;
      else if (sol !== p.sol)
        fail(`${rover.name} : sol ${p.sol} annoncé, ${sol} calculé`);
    }
    if (early > features.length / 100)
      fail(`${rover.name} : ${early} trajets un jour trop tôt`);
    for (const f of features)
      add(
        f.properties.sol,
        lines(f)
          .flat()
          .map(([lon, lat]) => [lon, lat])
      );
  } else {
    const points = features.flatMap((f) => lines(f).flat());
    let from = 0;
    for (const stop of waypoints) {
      let at = from;
      while (
        at < points.length &&
        metres(points[at], [stop.lon, stop.lat]) > ON_LINE_M
      )
        at += 1;
      if (at === points.length)
        fail(`${rover.name} : arrêt du sol ${stop.sol} hors de la ligne`);
      add(
        stop.sol,
        points.slice(from, at + 1).map(([lon, lat]) => [lon, lat])
      );
      from = at;
    }
  }
  const total = new Map();
  for (const stop of waypoints) total.set(stop.sol, stop.dist_total_m / 1000);
  const drawn = features
    .flatMap(lines)
    .reduce(
      (sum, line) =>
        sum + line.slice(1).reduce((n, p, i) => n + metres(line[i], p), 0),
      0
    );
  const published = waypoints.at(-1).dist_total_m;
  if (Math.abs(drawn / published - 1) > 0.03)
    fail(`${rover.name} : ${drawn} m tracés, ${published} m publiés`);
  return {
    asOf: track.asOf,
    start: [waypoints[0].lon, waypoints[0].lat],
    lastSol: waypoints.at(-1).sol,
    days: [...days].map(([sol, points]) => ({ sol, points })),
    kmAt: (sol) => total.get(sol) ?? null,
  };
}

/** Les tracés corrigés du PDS. */
async function fromPds(rover, refresh) {
  const archive = await read(rover.zip, refresh);
  const rows = readDbf(unzip(archive.bytes, '.dbf'));
  if (
    rows.length < 1000 ||
    rows.some(
      (row) => ![row.LON, row.LAT, row.START_SOL].every(Number.isFinite)
    )
  )
    fail(`${rover.name} : table illisible`);
  const days = new Map();
  let latest = rover.landingSol;
  let previous = null;
  let run = 0;
  const km = new Map();
  for (const row of rows) {
    const point = [row.LON, row.LAT];
    // Quelques lignes d'Opportunity portent un jour antérieur au précédent : l'ordre des lignes fait foi.
    latest = Math.max(latest, row.START_SOL);
    if (!days.has(latest)) days.set(latest, previous ? [previous] : []);
    days.get(latest).push(point);
    if (previous) run += metres(previous, point);
    km.set(latest, run / 1000);
    previous = point;
  }
  return {
    asOf: archive.asOf,
    start: [rows[0].LON, rows[0].LAT],
    lastSol: Math.max(...rows.map((row) => row.END_SOL)),
    days: [...days].map(([sol, points]) => ({ sol, points })),
    kmAt: (sol) => km.get(sol) ?? null,
  };
}

const refresh = process.argv.includes('--refresh');
const routes = [];
for (const rover of ROVERS) {
  const route = rover.zip
    ? await fromPds(rover, refresh)
    : await fromMmgis(rover, refresh);
  const [lon, lat] = route.start;
  const unit = 1e6;
  let last = [Math.round(lon * unit), Math.round(lat * unit)];
  let km = 0;
  const days = [];
  for (const { sol, points } of route.days) {
    km = Math.max(km, route.kmAt(sol) ?? km);
    const deltas = [];
    for (const p of simplify(points)) {
      const q = [Math.round(p[0] * unit), Math.round(p[1] * unit)];
      if (q[0] === last[0] && q[1] === last[1]) continue;
      deltas.push(q[0] - last[0], q[1] - last[1]);
      last = q;
    }
    if (deltas.length) days.push([sol, Math.round(km * 1000), ...deltas]);
  }
  routes.push({
    name: rover.name,
    lat,
    lon,
    landed: rover.landed,
    landingSol: rover.landingSol,
    firstMidnight: landingMidnight(rover.landed, lon),
    lastSol: route.lastSol,
    source: rover.source,
    asOf: route.asOf,
    days,
  });
  console.log(
    `${rover.name} : ${days.length} jours de route, ${days.reduce((n, d) => n + (d.length - 2) / 2, 0)} points, ${km.toFixed(2)} km, sol ${route.lastSol}`
  );
}

const text = `{"solMs":${SOL_MS},"routes":[\n${routes.map((r) => JSON.stringify(r)).join(',\n')}\n]}\n`;
if (process.argv.includes('--check')) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text)
    fail('public/assets/routes/mars.json a dérivé : relancer sans --check');
  console.log('à jour');
} else {
  mkdirSync(dirname(OUT), { recursive: true });
  writeFileSync(OUT, text);
  console.log(`écrit, ${text.length} caractères`);
}
