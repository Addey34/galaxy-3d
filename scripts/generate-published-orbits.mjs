#!/usr/bin/env node
/* global console, process, Buffer, fetch */
/**
 * L'ORBITE DE HI'IAKA ET DE NAMAKA, tirée de l'éphéméride que publient Proudfoot et al. 2024 (arXiv 2403.12782).
 *
 * Horizons ne sert pas les lunes d'Hauméa. L'article, lui, joint à son texte une table : la place des deux lunes dans le ciel, vue
 * de la Terre, toutes les 8 heures de 2005 à 2036, avec son incertitude. Un ajustement par moindres carrés en tire l'ellipse que
 * l'application sait propager (`core/kepler.ts`, `precession`) : six éléments, une période, et deux dérives lentes, car Hauméa est
 * si aplatie qu'une orbite proche ne reste pas la même. L'axe de ces dérives n'est PAS ajusté : c'est le pôle publié d'Hauméa.
 *
 * Le modèle ajusté est la fonction livrée elle-même, chargée par Vite. L'écart publié sur la fiche est donc celui de la scène.
 *
 *   node scripts/generate-published-orbits.mjs            écrit src/config/publishedOrbits.json
 *   node scripts/generate-published-orbits.mjs --check    recalcule depuis le cache et compare
 *   node scripts/generate-published-orbits.mjs --refresh  retélécharge l'archive de l'article
 */
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { createServer } from 'vite';

const ARCHIVE = 'https://arxiv.org/e-print/2403.12782v1';
const TABLE = 'datafile3_2.txt';
const CACHE = resolve('.cache/published-orbits');
const OUT = resolve('src/config/publishedOrbits.json');
const CHECK = process.argv.includes('--check');

const DEG = Math.PI / 180;
const ARCSEC = DEG / 3600;
const AU_KM = 149_597_870.7;
const LIGHT_MS_PER_AU = 499_004.784;
const JD_UNIX = 2_440_587.5;
const DAY_MS = 86_400_000;
/** L'époque des éléments de l'article (table 2) : on repart d'elle, les deux se comparent directement. */
const EPOCH_JD = 2_454_615;
/** Le pôle d'Hauméa selon le même article (table 2), équatorial J2000. */
const POLE = { raDeg: 282.9, decDeg: -9.7 };
/**
 * Ce que l'ellipse ne sait pas rendre (l'attraction d'une lune sur l'autre), en km : ajouté à l'incertitude publiée, sans quoi les
 * années les mieux observées écraseraient toutes les autres.
 */
const MODEL_FLOOR_KM = 200;
/** La fenêtre où l'écart est mesuré et annoncé. Après 2030 l'article lui-même ne tient plus Namaka (3 000 km et plus). */
const WINDOW = { from: '2005-01-01', to: '2029-12-31' };

/** Éléments de départ, ceux de l'article à la même époque : écliptique J2000, km et degrés. */
const MOONS = {
  hiiaka: {
    /** Rang des colonnes après la date : est, nord, puis leurs incertitudes. */
    columns: [6, 7, 8, 9],
    start: { a: 49371, e: 0.0542, i: 77.394, O: 13.11, w: 98.34, M: 154.53 },
    startPeriod: 49.1,
  },
  namaka: {
    columns: [0, 1, 2, 3],
    start: { a: 25506, e: 0.2179, i: 69.005, O: 23.725, w: 118.35, M: 185.19 },
    startPeriod: 18.25,
  },
};

/** Le fichier `name` d'une archive tar : en-têtes de 512 octets, taille en octal. */
function fromTar(tar, name) {
  for (let at = 0; at + 512 <= tar.length;) {
    const entry = tar.toString('latin1', at, at + 100).replace(/\0.*$/s, '');
    if (!entry) break;
    const size = parseInt(tar.toString('latin1', at + 124, at + 136), 8);
    if (entry === name || entry.endsWith(`/${name}`))
      return tar.subarray(at + 512, at + 512 + size);
    at += 512 + Math.ceil(size / 512) * 512;
  }
  throw new Error(`${name} absent de l'archive`);
}

async function table() {
  const path = resolve(CACHE, TABLE);
  if (!existsSync(path) || process.argv.includes('--refresh')) {
    if (CHECK) throw new Error(`absent du cache : ${path}`);
    const response = await fetch(ARCHIVE);
    if (!response.ok) throw new Error(`${ARCHIVE} : ${response.status}`);
    const bytes = Buffer.from(await response.arrayBuffer());
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(path, fromTar(gunzipSync(bytes), TABLE));
  }
  const text = readFileSync(path, 'latin1');
  // Témoin : la table dit elle-même ce que porte chaque colonne.
  for (const label of [
    'Difference in right ascension of Namaka relative to Haumea',
    "Difference in right ascension of Hi'iaka relative to Haumea",
    'Geocentric Julian Date',
  ])
    if (!text.includes(label)) throw new Error(`colonne attendue : ${label}`);
  const rows = text
    .split('\n')
    .filter((line) => /^24\d{5}\.\d/.test(line))
    .map((line) => {
      const [jd, , , ...values] = line.trim().split(/\s+/);
      // Les tiers de jour sont arrondis au millième dans la table.
      return { jd: Math.round(Number(jd) * 6) / 6, values: values.map(Number) };
    });
  if (rows.length < 33_000) throw new Error(`${rows.length} lignes seulement`);
  return {
    // Une position par jour suffit : Namaka met 18 jours à faire un tour.
    rows: rows.filter((_, index) => index % 3 === 0),
    sha256: createHash('sha256').update(text, 'latin1').digest('hex'),
    retrieved: statSync(path).mtime.toISOString().slice(0, 10),
  };
}

/** Moindres carrés de Levenberg-Marquardt, dérivées numériques ; `residuals` rend un tableau à plat. */
function fit(residuals, start, scale) {
  const cost = (r) => r.reduce((sum, x) => sum + x * x, 0);
  let p = [...start];
  let r = residuals(p);
  let best = cost(r);
  let damping = 1e-3;
  for (let round = 0; round < 60; round++) {
    const columns = p.map((value, k) => {
      const q = [...p];
      q[k] = value + scale[k] * 1e-6;
      return residuals(q).map((x, index) => (x - r[index]) / 1e-6);
    });
    const normal = columns.map((a) =>
      columns.map((b) => a.reduce((sum, x, index) => sum + x * b[index], 0))
    );
    const slope = columns.map((a) =>
      a.reduce((sum, x, index) => sum + x * r[index], 0)
    );
    let gained = 0;
    while (damping < 1e9) {
      const step = solve(
        normal.map((row, i) =>
          row.map((x, j) => (i === j ? x * (1 + damping) : x))
        ),
        slope
      );
      const q = p.map((value, k) => value - step[k] * scale[k]);
      const next = residuals(q);
      const value = cost(next);
      if (value < best) {
        gained = (best - value) / best;
        [p, r, best] = [q, next, value];
        damping /= 10;
        break;
      }
      damping *= 10;
    }
    if (gained < 1e-9) break;
  }
  return { p, rms: Math.sqrt(best / (r.length / 2)) };
}

/** Élimination de Gauss avec pivot. */
function solve(matrix, vector) {
  const n = vector.length;
  const m = matrix.map((row, i) => [...row, vector[i]]);
  for (let i = 0; i < n; i++) {
    let pivot = i;
    for (let j = i + 1; j < n; j++)
      if (Math.abs(m[j][i]) > Math.abs(m[pivot][i])) pivot = j;
    [m[i], m[pivot]] = [m[pivot], m[i]];
    for (let j = i + 1; j < n; j++) {
      const f = m[j][i] / m[i][i];
      for (let k = i; k <= n; k++) m[j][k] -= f * m[i][k];
    }
  }
  const x = new Array(n).fill(0);
  for (let i = n - 1; i >= 0; i--) {
    let sum = m[i][n];
    for (let j = i + 1; j < n; j++) sum -= m[i][j] * x[j];
    x[i] = sum / m[i][i];
  }
  return x;
}

const wrap = (deg) => ((deg % 360) + 360) % 360;
const round = (value, digits) => Number(value.toFixed(digits));

const server = await createServer({
  configFile: false,
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  resolve: { alias: { '@': resolve(process.cwd(), 'src') } },
  optimizeDeps: { noDiscovery: true },
});
try {
  const load = (path) => server.ssrLoadModule(path);
  const { keplerianPositionEcliptic } = await load('/src/core/kepler.ts');
  const { eclipticToScene, equatorialToScene } = await load(
    '/src/core/frames.ts'
  );
  const { EphemerisService } = await load('/src/core/EphemerisService.ts');
  const { horizonsServiceFromDisk } = await load(
    '/src/core/horizonsTestFixture.ts'
  );
  const { Body } = await load('astronomy-engine');
  const earthAt = new EphemerisService();
  const horizons = horizonsServiceFromDisk();

  const { rows, sha256, retrieved } = await table();

  // Hauméa vue de la Terre à chaque ligne : l'instant où la lumière est partie, et le nord et l'est du ciel, par km.
  const north = equatorialToScene(0, 0, 1);
  const views = rows.map(({ jd }) => {
    const seen = (jd - JD_UNIX) * DAY_MS;
    const earth = earthAt.getHeliocentricAU(Body.Earth, new Date(seen));
    let left = seen;
    let sight;
    for (let pass = 0; pass < 3; pass++) {
      sight = horizons
        .getHeliocentricAU('haumea', new Date(left))
        .clone()
        .sub(earth);
      left = seen - sight.length() * LIGHT_MS_PER_AU;
    }
    const kmPerArcsec = sight.length() * AU_KM * ARCSEC;
    sight.normalize();
    const up = north
      .clone()
      .addScaledVector(sight, -north.dot(sight))
      .normalize();
    return {
      seen,
      left: new Date(left),
      up,
      east: up.clone().cross(sight).normalize(),
      kmPerArcsec,
    };
  });

  const poleScene = equatorialToScene(
    Math.cos(POLE.decDeg * DEG) * Math.cos(POLE.raDeg * DEG),
    Math.cos(POLE.decDeg * DEG) * Math.sin(POLE.raDeg * DEG),
    Math.sin(POLE.decDeg * DEG)
  );
  // Scène → écliptique : X = x, Y = z, Z = −y (`frames.eclipticToScene`).
  const pole = {
    poleLongitudeRad: Math.atan2(-poleScene.z, poleScene.x),
    poleLatitudeRad: Math.asin(poleScene.y),
  };
  const epoch = new Date((EPOCH_JD - JD_UNIX) * DAY_MS);
  const elementsOf = ([a, e, i, O, w, M, periodDays, node, periapsis]) => ({
    semiMajorAxisAU: a / AU_KM,
    eccentricity: e,
    inclinationRad: i * DEG,
    ascendingNodeRad: O * DEG,
    argPerihelionRad: w * DEG,
    meanAnomalyAtEpochRad: M * DEG,
    epoch,
    periodDays,
    precession: {
      ...pole,
      nodeRadPerYear: node * DEG,
      periapsisRadPerYear: periapsis * DEG,
    },
  });
  /** La lune dans le ciel, en km à la distance d'Hauméa : [est, nord]. */
  const project = (elements, view) => {
    const p = keplerianPositionEcliptic(elements, view.left);
    const v = eclipticToScene(p.x, p.y, p.z);
    return [v.dot(view.east) * AU_KM, v.dot(view.up) * AU_KM];
  };

  const [from, to] = [WINDOW.from, WINDOW.to].map((day, end) =>
    end ? Date.parse(`${day}T00:00:00Z`) + DAY_MS : Date.parse(`${day}T00:00Z`)
  );
  const moons = {};
  for (const [name, moon] of Object.entries(MOONS)) {
    const [cx, cy, sx, sy] = moon.columns;
    const seen = rows.map(({ values }, k) => {
      const km = views[k].kmPerArcsec;
      return {
        at: [values[cx] * km, values[cy] * km],
        sigma: [values[sx] * km, values[sy] * km],
      };
    });
    const { a, e, i, O, w, M } = moon.start;
    const scale = [a, 1, 60, 60, 60, 60, 1e-2, 1, 1];
    let found = null;
    // Trois vitesses de dérive au départ, puis une fenêtre qui s'élargit : partir d'emblée des 31 ans perd le compte des tours.
    for (const drift of [2, 6, 12]) {
      let p = [a, e, i, O, w, M, moon.startPeriod, -drift, 2 * drift];
      let rms = Infinity;
      for (const span of [400, 1500, 4000, 7000, 1e5]) {
        const used = rows
          .map(({ jd }, k) => (Math.abs(jd - EPOCH_JD) < span ? k : -1))
          .filter((k) => k >= 0 && k % (span > 3000 ? 3 : 1) === 0);
        ({ p, rms } = fit(
          (q) => {
            const elements = elementsOf(q);
            return used.flatMap((k) => {
              const [x, y] = project(elements, views[k]);
              const { at, sigma } = seen[k];
              return [
                (x - at[0]) / Math.hypot(MODEL_FLOOR_KM, sigma[0]),
                (y - at[1]) / Math.hypot(MODEL_FLOOR_KM, sigma[1]),
              ];
            });
          },
          p,
          scale
        ));
      }
      if (!found || rms < found.rms) found = { p, rms };
    }
    const [fa, fe, fi, fO, fw, fM, period, node, periapsis] = found.p;
    const elements = {
      semiMajorAxisKm: round(fa, 0),
      eccentricity: round(fe, 5),
      inclinationDeg: round(fi, 4),
      ascendingNodeDeg: round(wrap(fO), 4),
      argPericentreDeg: round(wrap(fw), 4),
      meanAnomalyDeg: round(wrap(fM), 4),
      epoch: epoch.toISOString(),
      periodDays: round(period, 6),
      poleLongitudeDeg: round(wrap(pole.poleLongitudeRad / DEG), 4),
      poleLatitudeDeg: round(pole.poleLatitudeRad / DEG, 4),
      nodeDegPerYear: round(node, 4),
      periapsisDegPerYear: round(periapsis, 4),
    };
    // L'écart se mesure sur les nombres ARRONDIS, ceux que la fiche porte.
    const delivered = elementsOf([
      elements.semiMajorAxisKm,
      elements.eccentricity,
      elements.inclinationDeg,
      elements.ascendingNodeDeg,
      elements.argPericentreDeg,
      elements.meanAnomalyDeg,
      elements.periodDays,
      elements.nodeDegPerYear,
      elements.periapsisDegPerYear,
    ]);
    const inside = views
      .map((view, k) => ({ view, k }))
      .filter(({ view }) => view.seen >= from && view.seen < to)
      .map(({ view, k }) => {
        const [x, y] = project(delivered, view);
        const { at, sigma } = seen[k];
        return {
          k,
          gap: Math.hypot(x - at[0], y - at[1]),
          sigma: Math.hypot(...sigma),
        };
      });
    const mean = (values) => values.reduce((s, x) => s + x, 0) / values.length;
    // Un tour complet autour des étoiles : l'anomalie, plus l'avance du péricentre, plus la part du nœud qui s'y projette.
    const p0 = keplerianPositionEcliptic(delivered, epoch);
    const p1 = keplerianPositionEcliptic(
      delivered,
      new Date(epoch.getTime() + 3_600_000)
    );
    const h = [
      p0.y * p1.z - p0.z * p1.y,
      p0.z * p1.x - p0.x * p1.z,
      p0.x * p1.y - p0.y * p1.x,
    ];
    const cosB = Math.cos(pole.poleLatitudeRad);
    const cosTilt =
      (h[0] * cosB * Math.cos(pole.poleLongitudeRad) +
        h[1] * cosB * Math.sin(pole.poleLongitudeRad) +
        h[2] * Math.sin(pole.poleLatitudeRad)) /
      Math.hypot(...h);
    const perDay =
      360 / elements.periodDays +
      (elements.periapsisDegPerYear + elements.nodeDegPerYear * cosTilt) /
        365.25;
    moons[name] = {
      elements,
      siderealPeriodDays: round(360 / perDay, 4),
      tiltToHaumeaEquatorDeg: round(Math.acos(cosTilt) / DEG, 2),
      gap: {
        ...WINDOW,
        meanKm: Math.round(mean(inside.map((x) => x.gap))),
        maxKm: Math.round(Math.max(...inside.map((x) => x.gap))),
        publishedSigmaKm: Math.round(mean(inside.map((x) => x.sigma))),
      },
      // Quelques lignes de la table, telles quelles, pour que le test y confronte la scène.
      published: inside
        .filter((_, index) => index % 181 === 0)
        .map(({ k }) => ({
          at: new Date(views[k].seen).toISOString(),
          eastArcsec: rows[k].values[cx],
          northArcsec: rows[k].values[cy],
        })),
    };
    console.log(
      name,
      `résidu ${found.rms.toFixed(2)}`,
      JSON.stringify(elements),
      JSON.stringify(moons[name].gap),
      `sidérale ${moons[name].siderealPeriodDays} j`
    );
  }

  const text = `${JSON.stringify(
    { url: ARCHIVE, table: TABLE, sha256, retrieved, pole: POLE, moons },
    null,
    2
  )}\n`;
  if (CHECK) {
    const kept = JSON.parse(readFileSync(OUT, 'utf-8'));
    const now = JSON.parse(text);
    if (JSON.stringify(kept.moons) !== JSON.stringify(now.moons)) {
      console.error(
        "publishedOrbits.json n'est pas ce que la table donne : relancer"
      );
      process.exitCode = 1;
    } else console.log('publishedOrbits.json à jour');
  } else {
    writeFileSync(OUT, text, 'utf-8');
    console.log(`écrit ${OUT}`);
  }
} finally {
  await server.close();
}
