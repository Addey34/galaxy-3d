/* global URL, fetch, Buffer */
/**
 * TROIS LUNES DE PLANÈTES NAINES QU'UNE ELLIPSE FIXE SUFFIT À PLACER (2026-12-26).
 *
 *   - Dysnomie (Éris) et Vanth (Orcus) : Horizons les sert de 2000 à 2030 seulement. Une ellipse fixe rend ses positions à moins de
 *     200 m près sur toute cette fenêtre : un fichier de positions n'apporterait rien, et elle répond hors de la fenêtre.
 *   - Weywot (Quaoar) : la solution d'Horizons ne s'appuie que sur 2006 à 2011 et se trompe de plus de 20 000 km sur les positions
 *     observées depuis (`horizonsMaxKm`, mesuré ici). L'ellipse est ajustée aux 18 positions que publient Proudfoot et al. 2025.
 *
 * Le modèle ajusté est la fonction livrée (`core/kepler.ts`), comme pour les lunes d'Hauméa.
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
import { fit, fromTar, round, wrap } from './orbit-fit.mjs';

const CACHE = resolve('.cache/published-orbits');
const HORIZONS = 'https://ssd.jpl.nasa.gov/api/horizons.api';
const ARTICLE = 'https://arxiv.org/e-print/2511.07351v1';
const DEG = Math.PI / 180;
const AU_KM = 149_597_870.7;
const JD_UNIX = 2_440_587.5;
const DAY_MS = 86_400_000;

/** `center` : le CORPS central d'Horizons (`920…`), et non le barycentre de sa solution (`20…`) : c'est de lui que part la scène. */
const SERVED = {
  dysnomia: { target: '120136199', center: '920136199', name: 'Dysnomia' },
  vanth: { target: '120090482', center: '920090482', name: 'Vanth' },
};
const SERVED_WINDOW = { from: '2000-01-05', to: '2029-12-25' };

/** L'orbite de Weywot selon Horizons (cible 120050000, centre 920050000, JD 2461041 TDB), lue le 2026-12-26 : sa solution de 2022. */
const HORIZONS_WEYWOT = {
  semiMajorAxisKm: 13517.62537,
  eccentricity: 0.2526736796,
  inclinationDeg: 154.3222917682,
  ascendingNodeDeg: 330.9962378018,
  argPericentreDeg: 36.299622624,
  meanAnomalyDeg: 26.359371442,
  epoch: '2025-12-31T12:00:00.000Z',
  // La période moyenne de ses positions de 2000 à 2030 : l'osculatrice (11,686225) perd un quart de tour en trente ans.
  periodDays: 11.6866502,
};

const hash = (text) => createHash('sha256').update(text).digest('hex');

async function cached(file, { check, refresh }, download) {
  const path = resolve(CACHE, file);
  if (!existsSync(path) || refresh) {
    if (check) throw new Error(`absent du cache : ${path}`);
    mkdirSync(CACHE, { recursive: true });
    writeFileSync(path, await download());
  }
  return {
    text: readFileSync(path, 'utf-8'),
    retrieved: statSync(path).mtime.toISOString().slice(0, 10),
  };
}

/** Positions relatives au corps central, écliptique J2000, km, toutes les 37 heures (un pas qui ne retombe sur aucune des périodes). */
function served({ target, center, name }, options) {
  return cached(`horizons-${target}.txt`, options, async () => {
    const url = new URL(HORIZONS);
    const query = {
      COMMAND: `'${target}'`,
      CENTER: `'500@${center}'`,
      EPHEM_TYPE: "'VECTORS'",
      START_TIME: `'${SERVED_WINDOW.from}'`,
      STOP_TIME: `'${SERVED_WINDOW.to}'`,
      STEP_SIZE: "'37 h'",
      VEC_TABLE: "'1'",
      CSV_FORMAT: "'YES'",
      REF_PLANE: "'ECLIPTIC'",
      REF_SYSTEM: "'ICRF'",
      OUT_UNITS: "'KM-D'",
      OBJ_DATA: "'NO'",
      format: 'text',
    };
    for (const [key, value] of Object.entries(query))
      url.searchParams.set(key, value);
    const response = await fetch(url);
    const text = await response.text();
    if (!text.includes(`Target body name: ${name} (${target})`))
      throw new Error(`Horizons n'a pas rendu ${name} : ${text.slice(0, 200)}`);
    return text;
  });
}

const rowsOf = (text) =>
  text
    .slice(text.indexOf('$$SOE') + 5, text.indexOf('$$EOE'))
    .trim()
    .split('\n')
    .map((line) => line.split(','))
    .map(([jd, , x, y, z]) => ({ jd: Number(jd), at: [+x, +y, +z] }));

/** Les 18 positions observées de Weywot : la table 1 de l'article, seconde d'arc est et nord, puis leurs incertitudes. */
const observedOf = (tex) =>
  tex
    .split('\n')
    .filter((line) => /^24\d{5}\.\d{5} &/.test(line))
    .map((line) => line.split('&').map((cell) => cell.replace(/\\\\|\s/g, '')))
    .map(([jd, , , x, y, sx, sy]) => ({
      jd: Number(jd),
      at: [Number(x), Number(y)],
      sigma: [Number(sx), Number(sy)],
    }));

/**
 * @param {object} tools la fonction livrée et ses repères : `toElements(q)`, `positionKm(elements, jdTdb)` (écliptique, km) et
 * `sky(primary, jd)` qui rend `project(elements)` (secondes d'arc est et nord vues de la Terre) et `kmPerArcsec`.
 */
export async function fixedEllipseMoons({ positionKm, sky }, options) {
  // q = [a, e·cos ϖ, e·sin ϖ, i, Ω, L, période] : bien défini même pour une orbite presque ronde.
  const toElements = ([a, h, k, i, O, L, periodDays], epochJd) => {
    const periapsis = Math.atan2(k, h);
    return {
      semiMajorAxisAU: a / AU_KM,
      eccentricity: Math.hypot(h, k),
      inclinationRad: i * DEG,
      ascendingNodeRad: O * DEG,
      argPerihelionRad: periapsis,
      meanAnomalyAtEpochRad: L * DEG - periapsis,
      epoch: new Date((epochJd - JD_UNIX) * DAY_MS),
      periodDays,
    };
  };
  const scale = [1e3, 1e-2, 1e-2, 1, 1, 1, 1e-3, 1e-3, 1e-3];
  const fiche = (q, epochJd) => {
    const e = toElements(q, epochJd);
    return {
      semiMajorAxisKm: round(q[0], 0),
      eccentricity: round(e.eccentricity, 6),
      inclinationDeg: round(q[3], 4),
      ascendingNodeDeg: round(wrap(q[4]), 4),
      argPericentreDeg: round(wrap(e.argPerihelionRad / DEG), 4),
      meanAnomalyDeg: round(wrap(e.meanAnomalyAtEpochRad / DEG), 4),
      epoch: e.epoch.toISOString(),
      periodDays: round(q[6], 7),
    };
  };
  /** Les nombres ARRONDIS de la fiche, tels que la scène les lira. */
  const delivered = (f) => ({
    semiMajorAxisAU: f.semiMajorAxisKm / AU_KM,
    eccentricity: f.eccentricity,
    inclinationRad: f.inclinationDeg * DEG,
    ascendingNodeRad: f.ascendingNodeDeg * DEG,
    argPerihelionRad: f.argPericentreDeg * DEG,
    meanAnomalyAtEpochRad: f.meanAnomalyDeg * DEG,
    epoch: new Date(f.epoch),
    periodDays: f.periodDays,
  });
  const mean = (values) => values.reduce((s, x) => s + x, 0) / values.length;
  const moons = {};

  for (const [id, moon] of Object.entries(SERVED)) {
    const { text, retrieved } = await served(moon, options);
    const rows = rowsOf(text);
    if (rows.length < 7000) throw new Error(`${id} : ${rows.length} lignes`);
    const epochJd = 2_461_041; // 2025-12-31 12:00 TDB, l'époque de repli des autres lunes à une demi-journée près.
    // Départ : l'orbite vue par deux positions proches de l'époque (plan, phase) et la période comptée sur la fenêtre.
    const near = rows.reduce(
      (best, row, k) =>
        Math.abs(row.jd - epochJd) < Math.abs(rows[best]?.jd - epochJd)
          ? k
          : best,
      0
    );
    const [p, r] = [rows[near].at, rows[near + 1].at];
    const h = [
      p[1] * r[2] - p[2] * r[1],
      p[2] * r[0] - p[0] * r[2],
      p[0] * r[1] - p[1] * r[0],
    ];
    const a = mean(rows.map(({ at }) => Math.hypot(...at)));
    const i = Math.acos(h[2] / Math.hypot(...h)) / DEG;
    const O = Math.atan2(h[0], -h[1]);
    const u = Math.atan2(
      p[2] / Math.sin(i * DEG),
      p[0] * Math.cos(O) + p[1] * Math.sin(O)
    );
    const turn = Math.acos(
      p.reduce((s, x, k) => s + x * r[k], 0) /
        (Math.hypot(...p) * Math.hypot(...r))
    );
    const period = ((2 * Math.PI) / turn) * (rows[near + 1].jd - rows[near].jd);
    let q = [a, 0, 1e-4, i, O / DEG, u / DEG, period];
    q[5] += (360 / period) * (epochJd - rows[near].jd);
    // La fenêtre s'élargit : la période se cale sans perdre le compte des tours.
    for (const span of [30, 120, 500, 2000, 1e5]) {
      const inside = rows.filter(({ jd }) => Math.abs(jd - epochJd) < span);
      const every = Math.max(1, Math.floor(inside.length / 400));
      const used = inside.filter((_, k) => k % every === 0);
      ({ p: q } = fit(
        (candidate) => {
          const elements = toElements(candidate, epochJd);
          return used.flatMap(({ jd, at }) =>
            positionKm(elements, jd).map((x, k) => x - at[k])
          );
        },
        q,
        scale.slice(0, 7)
      ));
    }
    const elements = fiche(q, epochJd);
    const gaps = rows.map(({ jd, at }) =>
      Math.hypot(
        ...positionKm(delivered(elements), jd).map((x, k) => x - at[k])
      )
    );
    moons[id] = {
      source: {
        url: HORIZONS,
        target: moon.target,
        center: moon.center,
        sha256: hash(text),
        retrieved,
      },
      elements,
      siderealPeriodDays: round(elements.periodDays, 4),
      gap: {
        ...SERVED_WINDOW,
        meanKm: round(mean(gaps), 2),
        maxKm: round(Math.max(...gaps), 2),
      },
      // Quelques positions servies, telles quelles : le test y confronte la scène.
      published: rows
        .filter((_, k) => k % 331 === 0)
        .map(({ jd, at }) => ({ jdTdb: jd, km: at.map((x) => round(x, 1)) })),
    };
  }

  const { text: tex, retrieved } = await cached(
    'proudfoot-2025-weywot.tex',
    options,
    async () => {
      const response = await fetch(ARTICLE);
      if (!response.ok) throw new Error(`${ARTICLE} : ${response.status}`);
      return fromTar(
        gunzipSync(Buffer.from(await response.arrayBuffer())),
        'main.tex'
      );
    }
  );
  if (!tex.includes('Observed Astrometric Positions of Weywot'))
    throw new Error('Weywot : la table des positions observées a changé');
  const observed = observedOf(tex);
  if (observed.length !== 18)
    throw new Error(`Weywot : ${observed.length} positions, 18 attendues`);
  const views = observed.map(({ jd }) => sky('quaoar', jd));
  const epochJd = 2_458_000;
  // Départ : la solution « contrainte » de l'article (table 2, JD 2454000), avancée jusqu'à l'époque à plusieurs périodes voisines.
  let best = null;
  for (let k = -6; k <= 6; k++) {
    const period = 12.4293 + k * 0.0009;
    const L = wrap(353.3 + 97 + 79 + (360 * (epochJd - 2_454_000)) / period);
    const found = fit(
      (q) => {
        const elements = toElements(q, epochJd);
        return observed.flatMap(({ at, sigma }, n) =>
          views[n]
            .project(elements)
            // Les deux derniers paramètres : le centre de la lumière de Quaoar n'est pas son centre (l'article le mesure aussi).
            .map((x, axis) => (x - q[7 + axis] - at[axis]) / sigma[axis])
        );
      },
      [13_329, 0, 0.0111, 13.62, 353.3, L, period, 0, 0],
      scale
    );
    if (!best || found.rms < best.rms) best = found;
  }
  const elements = fiche(best.p, epochJd);
  const gapsOf = (e) =>
    observed.map(({ at }, n) => {
      const [x, y] = views[n].project(e);
      return Math.hypot(x - at[0], y - at[1]) * views[n].kmPerArcsec;
    });
  const gaps = gapsOf(delivered(elements));
  // Le témoin contraire : les éléments d'Horizons sur les mêmes positions.
  const horizonsGaps = gapsOf(delivered(HORIZONS_WEYWOT));
  const day = (jd) =>
    new Date((jd - JD_UNIX) * DAY_MS).toISOString().slice(0, 10);
  moons.weywot = {
    source: {
      url: ARTICLE,
      table: 'main.tex, table 1',
      sha256: hash(tex),
      retrieved,
    },
    elements,
    siderealPeriodDays: round(elements.periodDays, 4),
    gap: {
      from: day(observed[0].jd),
      to: day(observed.at(-1).jd),
      meanKm: Math.round(mean(gaps)),
      maxKm: Math.round(Math.max(...gaps)),
      horizonsMeanKm: Math.round(mean(horizonsGaps)),
      horizonsMaxKm: Math.round(Math.max(...horizonsGaps)),
      chiSquare: round(best.rms ** 2 * observed.length, 1),
    },
    published: observed.map(({ jd, at }) => ({
      at: new Date(Math.round((jd - JD_UNIX) * DAY_MS)).toISOString(),
      eastArcsec: at[0],
      northArcsec: at[1],
    })),
  };
  return moons;
}
