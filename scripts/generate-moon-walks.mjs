#!/usr/bin/env node
/* global AbortSignal, Buffer, console, fetch, process */
/**
 * LES PAS DES ASTRONAUTES SUR LA LUNE (lots 44 et 47, 2027-01-01) : où se tenaient les deux hommes de chaque mission, où roulait leur
 * voiture, et à quel moment.
 *
 *   node scripts/generate-moon-walks.mjs [--check] [--refresh]
 *
 * SOURCE : les relevés « spatio-temporels » de l'équipe de la caméra LROC (Arizona State University, Gonzales et al. 2019), un fichier de
 * points par sortie et par astronaute, placés sur l'ortho-image à 50 cm du site d'après les photos, les films et les paroles de la mission.
 * Apollo 15, 16 et 17 n'ont pas d'archive dans cette série : la même équipe les publie dans les cartes « Temporal Traverse » de son site,
 * un fichier GeoJSON par sortie pour chaque homme ET pour la voiture. Un point « caché » y veut dire que l'homme est à bord : ses pas
 * s'interrompent jusqu'au point suivant. La deuxième sortie de Jim Irwin n'a pas d'heures (son fichier de points est une copie de son
 * tracé) : elle est absente, et dite.
 *
 * L'HEURE est celle de la mission (temps depuis le lancement). Elle devient une date UTC par la chronologie d'« Apollo by the Numbers »
 * (NASA SP-4029), qui donne les deux heures du début de chaque sortie : la première sort l'instant zéro, les autres doivent retomber dessus
 * à une seconde près. Pour les trois dernières missions, la page publie l'instant de chaque ouverture d'écoutille ; l'horloge d'Apollo 17 a
 * été avancée de 2 h 40 en route, la chronologie le dit, et ces instants la suivent. Celle d'Apollo 16 l'a été de 11 min 48 s, et ils ne la suivent pas. TÉMOIN : les « Departed for station » de la chronologie, établie sans ces
 * cartes, doivent tomber sur un départ de la voiture (écart médian de quelques secondes le 2027-01-01).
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
/** La voiture se lit en ligne droite et à vitesse égale d'un point au suivant : un point qui ne change rien à plus de ça, m, s'enlève. */
const SIMPLIFIED_M = 1.5;
/** Un arrêt de la voiture, s, et l'écart toléré entre les départs des deux sources, s. */
const STOP_S = 150;
const SAME_DEPARTURE_S = 90;

const SITE = 'https://www.lroc.asu.edu';
/** Les missions à voiture. */
const DRIVES = [
  {
    mission: 'Apollo 15',
    people: { cdr_scott: 'Dave Scott', lmp_irwin: 'Jim Irwin' },
    untimed: ['2 lmp_irwin'],
  },
  {
    mission: 'Apollo 16',
    people: { cdr_young: 'John Young', lmp_duke: 'Charlie Duke' },
    untimed: [],
  },
  {
    mission: 'Apollo 17',
    people: { cdr_cernan: 'Gene Cernan', lmp_schmitt: 'Jack Schmitt' },
    untimed: [],
  },
];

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

async function read(url, refresh, name = url.split('/').pop()) {
  const file = join(CACHE, name);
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

/** La chronologie d'une mission, en texte nu. */
async function timeline(number, refresh) {
  const page = await read(
    `${TIMELINE}/Apollo_${number}i_Timeline.htm`,
    refresh
  );
  return page.bytes
    .toString('latin1')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/\s+/g, ' ');
}

const utcOf = (day, month, year, clock) =>
  Date.parse(`${day} ${month} ${year} ${clock} UTC`);

/** L'instant zéro de la mission, ms UTC, tiré des débuts de sortie de la chronologie. */
function missionZero(number, text, outings) {
  const starts = [
    ...text.matchAll(
      // Ni la sortie « debout » d'Apollo 15, la tête hors de l'écoutille, ni celles de l'espace au retour.
      /(?<!Stand-up |Transearth )EVA started \([^)]*\)\. (\d+:\d\d:\d\d) (\d\d:\d\d:\d\d) (\d\d) (\w{3}) (\d{4})/g
    ),
  ];
  if (starts.length !== outings)
    fail(`Apollo ${number} : ${starts.length} débuts de sortie lus`);
  const zeros = starts.map(
    ([, elapsed, utc, day, month, year]) =>
      utcOf(day, month, year, utc) - seconds(elapsed) * 1000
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
  const { zero, started } = missionZero(
    number,
    await timeline(number, refresh),
    m.outings
  );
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

const M_PER_DEGREE = (RADIUS_M * Math.PI) / 180;
const metres = (a, b) =>
  Math.hypot(
    (b.lat - a.lat) * M_PER_DEGREE,
    (b.lon - a.lon) * M_PER_DEGREE * Math.cos((a.lat * Math.PI) / 180)
  );

/** Les points qu'il faut garder pour retrouver la voiture à `SIMPLIFIED_M` près, à chaque instant. */
function simplifyDrive(points) {
  const keep = new Set([0, points.length - 1]);
  const stack = [[0, points.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop();
    const [from, to] = [points[a], points[b]];
    let worst = -1;
    let gap = SIMPLIFIED_M;
    for (let i = a + 1; i < b; i += 1) {
      const t = (points[i].at - from.at) / (to.at - from.at);
      const d = metres(points[i], {
        lat: from.lat + (to.lat - from.lat) * t,
        lon: from.lon + (to.lon - from.lon) * t,
      });
      if (d > gap) [worst, gap] = [i, d];
    }
    if (worst < 0) continue;
    keep.add(worst);
    stack.push([a, worst], [worst, b]);
  }
  return points.filter((_, i) => keep.has(i));
}

for (const m of DRIVES) {
  const number = m.mission.slice(-2);
  const url = `${SITE}/featured_sites/apollo-${number}/temporal-traverse`;
  // Les trois pages ont le même nom de fichier : chacune porte sa mission dans le cache.
  const page = await read(url, refresh, `apollo-${number}-traverse.html`);
  const opened = [
    ...page.bytes.toString('utf8').matchAll(/"launchToEvaSeconds": (\d+)/g),
  ].map((found) => Number(found[1]));
  const text = await timeline(number, refresh);
  const { zero, started } = missionZero(number, text, 3);
  // L'écoutille s'ouvre quelques minutes après la dépressurisation qui ouvre la sortie dans la chronologie. L'horloge de bord a pu être
  // avancée en route : un seul des décalages que la chronologie écrit (ou aucun) doit convenir aux trois sorties.
  const ahead = [
    0,
    ...[...text.matchAll(/clock updated \((\d+:\d\d:\d\d)/g)].map((found) =>
      seconds(found[1])
    ),
  ].filter((shift) =>
    opened.every(
      (s, i) => s - shift >= started[i] && s - shift < started[i] + 600
    )
  );
  if (opened.length !== 3 || ahead.length !== 1)
    fail(`${m.mission} : ouvertures ${opened}, sorties ${started}`);
  const hatch = opened.map((s) => s - ahead[0]);
  const departures = [];
  for (let outing = 1; outing <= 3; outing += 1)
    for (const role of [...Object.keys(m.people), 'lrv_rover']) {
      if (m.untimed.includes(`${outing} ${role}`)) continue;
      const name = `apollo_${number}_eva${outing}_${role}_point.geojson`;
      const file = await read(`${SITE}/geojson/${name}`, refresh);
      const drive = role === 'lrv_rover';
      const all = JSON.parse(file.bytes).features;
      let points = all
        .filter((f) => f.geometry?.type === 'Point')
        .map(({ properties: p, geometry }) => ({
          at: p.surface_seconds,
          lon: geometry.coordinates[0],
          lat: geometry.coordinates[1],
          aboard: !drive && p.show_position === false,
          hidden: p.show_position === false,
        }))
        // Le même point, au même instant, écrit deux fois (la voiture d'Apollo 16 quand on la pose).
        .filter(
          (p, i, list) =>
            i === 0 ||
            p.at !== list[i - 1].at ||
            p.lat !== list[i - 1].lat ||
            p.lon !== list[i - 1].lon
        );
      if (
        points.length < 100 ||
        all.length - points.length > 1 ||
        points.some(
          (p, i) =>
            ![p.at, p.lon, p.lat].every(Number.isFinite) ||
            (i > 0 && p.at <= points[i - 1].at)
        )
      )
        fail(`${name} : points illisibles ou en désordre`);
      let dropped = 0;
      if (drive) {
        // Pliée contre le module, la voiture est cachée : elle existe à partir du moment où elle est posée au sol.
        while (points[0].hidden) points.shift();
        points.forEach((p, i) => {
          const next = points[i + 1];
          if (next && next.at - p.at > STOP_S)
            departures.push(hatch[outing - 1] + next.at);
        });
        points = simplifyDrive(points);
      } else {
        const fast = (a, b) =>
          a && b && !a.aboard && metres(a, b) / (b.at - a.at) > TOO_FAST;
        const kept = points.filter(
          (p, i) => !(fast(points[i - 1], p) && fast(p, points[i + 1]))
        );
        dropped = points.length - kept.length;
        points = kept;
      }
      const micro = (p) => [Math.round(p.lon * 1e6), Math.round(p.lat * 1e6)];
      const steps = [];
      points.slice(1).forEach((p, i) => {
        const [lon, lat] = micro(points[i]);
        const [nextLon, nextLat] = micro(p);
        steps.push(p.at - points[i].at, nextLon - lon, nextLat - lat);
      });
      const [lon0, lat0] = micro(points[0]);
      const aboard = points.flatMap((p, i) => (p.aboard ? [i] : []));
      walks.push({
        mission: m.mission,
        name: drive ? 'Rover' : m.people[role],
        outing,
        start: new Date(
          zero + (hatch[outing - 1] + points[0].at) * 1000
        ).toISOString(),
        lat: lat0 / 1e6,
        lon: lon0 / 1e6,
        source: {
          label: 'NASA/GSFC/Arizona State University, LROC',
          url,
        },
        asOf: file.asOf,
        ...(drive ? { vehicle: true } : {}),
        ...(aboard.length ? { aboard } : {}),
        steps,
      });
      const far = Math.max(...points.map((p) => metres(points[0], p)));
      console.log(
        `${m.mission}, sortie ${outing}, ${walks.at(-1).name} : ${points.length} points, dès ${walks.at(-1).start}, au plus loin ${Math.round(far)} m${aboard.length ? `, ${aboard.length} fois à bord` : ''}${dropped ? `, ${dropped} point écarté` : ''}`
      );
    }
  const published = [
    ...text.matchAll(/Departed for station [^.]*?\. (\d+:\d\d:\d\d) /g),
  ].map((found) => seconds(found[1]));
  const gaps = published
    .map((s) => Math.min(...departures.map((d) => Math.abs(d - s))))
    .sort((a, b) => a - b);
  const median = gaps[Math.floor(gaps.length / 2)];
  console.log(
    `${m.mission} : ${gaps.length} départs de la chronologie, écarts ${gaps.join(', ')} s`
  );
  if (gaps.length < 3 || median > SAME_DEPARTURE_S)
    fail(`${m.mission} : la voiture ne part pas aux heures publiées`);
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
