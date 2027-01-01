#!/usr/bin/env node
/* global AbortSignal, Buffer, console, fetch, process */
/**
 * LES PAS DES ASTRONAUTES SUR LA LUNE (lot 44, 2027-01-01) : où se tenaient les deux hommes d'Apollo 11, 12 et 14, et à quel moment.
 *
 *   node scripts/generate-moon-walks.mjs [--check] [--refresh]
 *
 * SOURCE : les relevés « spatio-temporels » de l'équipe de la caméra LROC (Arizona State University, Gonzales et al. 2019), un fichier de
 * points par sortie et par astronaute, placés sur l'ortho-image à 50 cm du site d'après les photos, les films et les paroles de la mission.
 * Apollo 15, 16 et 17 n'ont pas de fichier dans cette série (404 le 2027-01-01).
 *
 * L'HEURE est celle de la mission (temps depuis le lancement). Elle devient une date UTC par la chronologie d'« Apollo by the Numbers »
 * (NASA SP-4029), qui donne les deux heures du début de chaque sortie : la première sort l'instant zéro, les autres doivent retomber dessus
 * à une seconde près.
 *
 * L'ORDRE est celui des heures ; le numéro de chaque point le confirme (les deux doivent croître ensemble, sinon échec). Un point qu'il
 * faudrait rejoindre puis quitter à plus de `TOO_FAST` est une faute de frappe de la source : écarté, et compté à l'écran.
 *
 * Écrit public/assets/routes/moon.json ; `--check` n'écrit rien et sort en code 1 si le fichier livré a dérivé.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readDbf, readPoints, unzip } from './lib/shapefile.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'public/assets/routes/moon.json');
const CACHE = join(ROOT, '.cache/apollo-walks');
const AGENT = 'small-body-catalogue/1.0';

const LROC =
  'https://pds.lroc.im-ldi.com/data/LRO-L-LROC-5-RDR-V1.0/LROLRC_2001/EXTRAS/SHAPEFILE';
const PAGE = 'https://data.lroc.im-ldi.com/lroc/view_rdr/SHAPEFILE';
const TIMELINE =
  'https://www.nasa.gov/wp-content/uploads/static/history/SP-4029';
/** Rayon de la sphère où la source projette ses points, m. */
const RADIUS_M = 1_737_400;
/** Personne ne courait plus vite en scaphandre : au-delà, m/s, l'heure ou le lieu est faux. */
const TOO_FAST = 3;

/** `commander` et `pilot` : les deux hommes des fichiers CDR et LMP. `parallel` : le parallèle d'échelle vraie du fichier de projection. */
const MISSIONS = [
  {
    mission: 'Apollo 11',
    commander: 'Neil Armstrong',
    pilot: 'Buzz Aldrin',
    outings: 1,
    parallel: 1,
  },
  {
    mission: 'Apollo 12',
    commander: 'Pete Conrad',
    pilot: 'Alan Bean',
    outings: 2,
    parallel: -3,
  },
  {
    mission: 'Apollo 14',
    commander: 'Alan Shepard',
    pilot: 'Edgar Mitchell',
    outings: 2,
    parallel: -3,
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
    if (!response.ok) fail(`${url} : HTTP ${response.status}`);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(file, Buffer.from(await response.arrayBuffer()));
    writeFileSync(stamp, new Date().toISOString().slice(0, 10));
  }
  return {
    bytes: readFileSync(file),
    asOf: readFileSync(stamp, 'utf8').trim(),
  };
}

const seconds = (text) => {
  const parts = /^(\d+):(\d\d):(\d\d)$/.exec(text)?.slice(1).map(Number);
  if (!parts) fail(`heure de mission illisible : « ${text} »`);
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
};

/** L'instant zéro de la mission, ms UTC, tiré des débuts de sortie de la chronologie. */
async function missionZero(number, outings, refresh) {
  const page = await read(
    `${TIMELINE}/Apollo_${number}i_Timeline.htm`,
    refresh
  );
  const text = page.bytes
    .toString('latin1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ');
  const starts = [
    ...text.matchAll(
      /EVA started \([^)]*\)\. (\d+:\d\d:\d\d) (\d\d:\d\d:\d\d) (\d\d) (\w{3}) (\d{4})/g
    ),
  ];
  if (starts.length !== outings)
    fail(`Apollo ${number} : ${starts.length} débuts de sortie lus`);
  const zeros = starts.map(
    ([, elapsed, utc, day, month, year]) =>
      Date.parse(`${day} ${month} ${year} ${utc} UTC`) - seconds(elapsed) * 1000
  );
  if (zeros.some((zero) => Math.abs(zero - zeros[0]) > 1000))
    fail(`Apollo ${number} : les sorties ne donnent pas le même lancement`);
  return { zero: zeros[0], started: starts.map((s) => seconds(s[1])) };
}

const refresh = process.argv.includes('--refresh');
const walks = [];
for (const m of MISSIONS) {
  const number = m.mission.slice(-2);
  const archive = await read(
    `${LROC}/APOLLO_${number}/APOLLO_${number}.ZIP`,
    refresh
  );
  const { zero, started } = await missionZero(number, m.outings, refresh);
  for (let outing = 1; outing <= m.outings; outing += 1)
    for (const [role, name] of [
      ['CDR', m.commander],
      ['LMP', m.pilot],
    ]) {
      const base = `APOLLO_${number}-${outing}_${role}_PTS`;
      const projection = unzip(archive.bytes, `${base}.PRJ`).toString('latin1');
      for (const expected of [
        'PROJECTION["Equidistant_Cylindrical"]',
        `"Moon_localRadius",${RADIUS_M}.0,0.0`,
        '"Central_Meridian",180.0',
        `"Standard_Parallel_1",${m.parallel}.0`,
        'UNIT["Meter",1.0]]',
      ])
        if (!projection.includes(expected))
          fail(`${base} : projection sans ${expected}`);
      const rows = readDbf(unzip(archive.bytes, `${base}.DBF`));
      const places = readPoints(unzip(archive.bytes, `${base}.SHP`));
      if (rows.length !== places.length || rows.length < 100)
        fail(`${base} : ${rows.length} lignes, ${places.length} points`);
      let points = rows
        .map((row, i) => ({
          id: Number(row.ID),
          at: seconds(row.G_E_Time),
          x: places[i][0],
          y: places[i][1],
        }))
        .sort((a, b) => a.at - b.at || a.id - b.id);
      if (points.some((p, i) => i > 0 && p.id <= points[i - 1].id))
        fail(`${base} : les numéros ne suivent pas les heures`);
      // La sortie commence à l'ouverture de l'écoutille : aucun point ne peut précéder la chronologie de plus de quelques minutes.
      if (Math.abs(points[0].at - started[outing - 1]) > 45 * 60)
        fail(`${base} : commence loin du début de la sortie`);
      const speed = (a, b) =>
        a && b
          ? Math.hypot(b.x - a.x, b.y - a.y) / Math.max(1, b.at - a.at)
          : 0;
      const wrong = points.filter(
        (p, i) =>
          speed(points[i - 1], p) > TOO_FAST &&
          speed(p, points[i + 1]) > TOO_FAST
      );
      points = points.filter((p) => !wrong.includes(p));
      const degrees = ({ x, y }) => [
        Math.round(
          ((180 +
            ((x / (RADIUS_M * Math.cos((m.parallel * Math.PI) / 180))) * 180) /
              Math.PI +
            540) %
            360) *
            1e6 -
            180e6
        ),
        Math.round((((y / RADIUS_M) * 180) / Math.PI) * 1e6),
      ];
      let [lon, lat] = degrees(points[0]);
      let at = points[0].at;
      const steps = [];
      for (const p of points.slice(1)) {
        const [nextLon, nextLat] = degrees(p);
        steps.push(p.at - at, nextLon - lon, nextLat - lat);
        [at, lon, lat] = [p.at, nextLon, nextLat];
      }
      const [lon0, lat0] = degrees(points[0]);
      walks.push({
        mission: m.mission,
        name,
        outing,
        start: new Date(zero + points[0].at * 1000).toISOString(),
        lat: lat0 / 1e6,
        lon: lon0 / 1e6,
        source: {
          label: 'NASA/GSFC/Arizona State University, LROC',
          url: `${PAGE}_APOLLO_${number}`,
        },
        asOf: archive.asOf,
        steps,
      });
      const far = Math.max(
        ...points.map((p) => Math.hypot(p.x - points[0].x, p.y - points[0].y))
      );
      console.log(
        `${m.mission}, sortie ${outing}, ${name} : ${points.length} points, de ${walks.at(-1).start} à ${new Date(zero + points.at(-1).at * 1000).toISOString()}, au plus loin ${Math.round(far)} m${wrong.length ? `, ${wrong.length} point écarté (${wrong.map((p) => p.id)})` : ''}`
      );
    }
}

const text = `{"walks":[\n${walks.map((x) => JSON.stringify(x)).join(',\n')}\n]}\n`;
if (process.argv.includes('--check')) {
  if (!existsSync(OUT) || readFileSync(OUT, 'utf8') !== text)
    fail('public/assets/routes/moon.json a dérivé : relancer sans --check');
  console.log('à jour');
} else {
  writeFileSync(OUT, text);
  console.log(`écrit, ${text.length} caractères`);
}
