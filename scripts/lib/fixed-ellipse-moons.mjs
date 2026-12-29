/* global URL, fetch, Buffer */
/**
 * SIX LUNES QU'UNE ELLIPSE FIXE SUFFIT À PLACER (2026-12-26, Queta le 2026-12-29).
 *
 *   - Dysnomie (Éris) et Vanth (Orcus) : Horizons les sert de 2000 à 2030 seulement. Une ellipse fixe rend ses positions à moins de
 *     200 m près sur toute cette fenêtre : un fichier de positions n'apporterait rien, et elle répond hors de la fenêtre.
 *   - Weywot (Quaoar) : la solution d'Horizons ne s'appuie que sur 2006 à 2011 et se trompe de plus de 20 000 km sur les positions
 *     observées depuis (`horizonsMaxKm`, mesuré ici). L'ellipse est ajustée aux 18 positions que publient Proudfoot et al. 2025.
 *   - La lune de Makémaké, dite MK2 : douze positions relevées sur les images de Hubble de 2015 à 2019 (Bamberger 2025), et un cercle.
 *     Deux orbites en miroir de part et d'autre du plan du ciel les rendent presque aussi bien : `mirror` garde l'autre.
 *   - Xiangliu (Gonggong) : six positions de Hubble de 2009 à 2017 (Kiss et al. 2019), une ellipse nette, et là aussi deux plans
 *     possibles. L'article publie les deux orbites : leurs pôles servent de départ et de témoin.
 *   - Queta (Eurybate) : neuf positions de Hubble de 2018 à 2021 (Brown et al. 2021), une ellipse, et un seul plan possible.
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
const MK2_ARTICLE = 'https://arxiv.org/e-print/2509.05880v3';
const XIANGLIU_ARTICLE = 'https://arxiv.org/e-print/1903.05439v1';
const QUETA_ARTICLE = 'https://arxiv.org/e-print/2106.02079v1';
/** Les deux orbites de l'article (table 2) : pôle en longitude et latitude écliptiques, demi-grand axe, excentricité, période. */
const XIANGLIU_PUBLISHED = [
  { lonDeg: 305.972, latDeg: 26.447, aKm: 24021, e: 0.2908, days: 25.22073 },
  { lonDeg: 0.098, latDeg: -32.101, aKm: 24274, e: 0.2828, days: 25.22385 },
];
/**
 * La table 2 de Brown et al. 2021 a perdu le signe moins de la déclinaison sur ses trois premières détections. Tel qu'imprimé, rien ne
 * passe par les neuf points (khi-deux de 19 577) ; avec les trois signes il tombe à 16,6 et chaque point retrouve l'écart que l'article
 * imprime dans sa dernière colonne (`xi`, gardé pour le test). Aucune autre combinaison de signes ne descend sous 72.
 */
const QUETA_SOUTH = [1, 2, 5];
/** L'erreur de pointé que l'article suppose, en pixels de Hubble, et la taille d'un pixel, en secondes d'arc. */
const MK2_PIXEL = { sigma: 0.7, arcsec: 0.04 };
const DEG = Math.PI / 180;
const AU_KM = 149_597_870.7;
const JD_UNIX = 2_440_587.5;
const DAY_MS = 86_400_000;

/** `center` : le CORPS central d'Horizons (`920…`), et non le barycentre de sa solution (`20…`) : c'est de lui que part la scène. */
const SERVED = {
  dysnomia: { target: '120136199', center: '920136199', name: 'Dysnomia' },
  vanth: { target: '120090482', center: '920090482', name: 'Vanth' },
  actaea: { target: '120120347', center: '920120347', name: 'Actaea' },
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

/** Les positions de MK2 : la table de l'article, en km à l'ouest et au nord de Makémaké ; une nuit sans détection porte un tiret. */
const positionsOfMk2 = (tex) =>
  tex
    .split('\n')
    .filter((line) => /^I(COH|DMG|DX)\w+\.\.\. &/.test(line))
    .map((line) => line.split('&').map((c) => c.replace(/\\\\/g, '').trim()))
    .filter((cells) => cells[6] !== '-')
    .map(([, date, au, , , , west, north]) => ({
      at: `${date.replace(' ', 'T')}:00Z`,
      distanceAu: Number(au),
      eastKm: -Number(west),
      northKm: Number(north),
    }));

/** Les positions de Xiangliu : la table 1 de l'article, milliseconde d'arc est et nord, au milieu de chaque pose (jours juliens). */
const positionsOfXiangliu = (tex) =>
  tex
    .split('\n')
    .filter((line) => /^5[58]\d{3}\.\d{5} &/.test(line))
    .map((line) => line.split('&').map((c) => c.trim()))
    .map(([start, stop, east, north]) => {
      const [x, y] = [east, north].map((c) => c.split('$\\pm$').map(Number));
      const jd = 2_400_000.5 + (Number(start) + Number(stop)) / 2;
      return {
        at: new Date(Math.round((jd - JD_UNIX) * 1440) * 60_000).toISOString(),
        eastArcsec: round(x[0] / 1000, 3),
        northArcsec: round(y[0] / 1000, 3),
        sigmaArcsec: [round(x[1] / 1000, 3), round(y[1] / 1000, 3)],
      };
    });

/** Les positions de Queta : la table 2 de l'article, milliseconde d'arc est et nord ; une nuit sans détection porte un tiret. */
const positionsOfQueta = (tex) =>
  tex
    .slice(tex.indexOf('Measured position of Queta'))
    .split('\n')
    .filter((line) => /^\d+\s*&\s*24\d{5}\.\d{4}\s*&/.test(line))
    .map((line) => line.split('&').map((c) => c.replace(/\\\\/g, '').trim()))
    .filter((cells) => cells[3] !== '-')
    .map(([night, jd, , east, north, sigma, xi]) => ({
      jd: Number(jd),
      at: new Date(
        Math.round((Number(jd) - JD_UNIX) * 1440) * 60_000
      ).toISOString(),
      eastArcsec: round(Number(east) / 1000, 3),
      northArcsec: round(
        ((QUETA_SOUTH.includes(Number(night)) ? -1 : 1) * Number(north)) / 1000,
        3
      ),
      sigmaArcsec: round(Number(sigma) / 1000, 3),
      xi: Number(xi),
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

  moons.mk2 = await fitMk2({ sky, toElements, fiche, delivered }, options);
  moons.xiangliu = await fitXiangliu(
    { sky, toElements, fiche, delivered },
    options
  );
  moons.queta = await fitQueta({ sky, toElements, fiche, delivered }, options);
  return moons;
}

/** Le pôle d'une orbite, vecteur unité écliptique, et l'angle entre deux pôles, en degrés. */
const poleOf = (i, O) => [
  Math.sin(i * DEG) * Math.sin(O * DEG),
  -Math.sin(i * DEG) * Math.cos(O * DEG),
  Math.cos(i * DEG),
];
const angle = (x, y) =>
  Math.acos(
    Math.min(
      1,
      x.reduce((sum, v, k) => sum + v * y[k], 0)
    )
  ) / DEG;

/** Xiangliu : une ellipse, ajustée depuis chacun des deux plans que l'article publie. */
async function fitXiangliu({ sky, toElements, fiche, delivered }, options) {
  const { text: tex, retrieved } = await cached(
    'kiss-2019-xiangliu.tex',
    options,
    async () => {
      const response = await fetch(XIANGLIU_ARTICLE);
      if (!response.ok)
        throw new Error(`${XIANGLIU_ARTICLE} : ${response.status}`);
      return fromTar(
        gunzipSync(Buffer.from(await response.arrayBuffer())),
        'or10sat2_icarus_arxiv.tex'
      );
    }
  );
  const observed = positionsOfXiangliu(tex);
  if (observed.length !== 6)
    throw new Error(`Xiangliu : ${observed.length} positions, 6 attendues`);
  const jdOf = ({ at }) => Date.parse(at) / DAY_MS + JD_UNIX;
  const views = observed.map((o) => sky('gonggong', jdOf(o)));
  // L'époque de l'article : au milieu des observations, la phase et la période s'y démêlent.
  const epochJd = 2_457_000;
  const residuals = (q) => {
    const elements = toElements(q, epochJd);
    return observed.flatMap(({ eastArcsec, northArcsec, sigmaArcsec }, n) => {
      const [x, y] = views[n].project(elements);
      return [
        (x - eastArcsec) / sigmaArcsec[0],
        (y - northArcsec) / sigmaArcsec[1],
      ];
    });
  };
  const scale = [1e3, 1e-2, 1e-2, 1, 1, 1, 1e-3];
  const solutions = XIANGLIU_PUBLISHED.map((o) => {
    let best;
    for (let w = 0; w < 360; w += 60)
      for (let L = 0; L < 360; L += 60) {
        // Le nœud ascendant est à 90 degrés du pôle, en avant.
        const start = [
          o.aKm,
          o.e * Math.cos(w * DEG),
          o.e * Math.sin(w * DEG),
          90 - o.latDeg,
          wrap(o.lonDeg + 90),
          L,
          o.days,
        ];
        const { p, rms } = fit(residuals, start, scale);
        // Un demi-axe négatif est la même ellipse, péricentre retourné ; un plan à plus de 30 degrés du départ est l'autre orbite.
        if (
          p[0] <= 0 ||
          angle(poleOf(p[3], p[4]), poleOf(...start.slice(3, 5))) > 30
        )
          continue;
        const chiSquare = rms ** 2 * observed.length;
        if (!best || chiSquare < best.chiSquare) best = { p, chiSquare };
      }
    if (!best) throw new Error('Xiangliu : aucune orbite près du plan publié');
    return best;
  }).sort((x, y) => x.chiSquare - y.chiSquare);
  const [best, mirror] = solutions;
  const elements = fiche(best.p, epochJd);
  const gaps = observed.map(({ eastArcsec, northArcsec }, n) => {
    const [x, y] = views[n].project(delivered(elements));
    return Math.hypot(x - eastArcsec, y - northArcsec) * views[n].kmPerArcsec;
  });
  const errors = standardErrors(residuals, best.p, scale);
  return {
    source: {
      url: XIANGLIU_ARTICLE,
      table: 'or10sat2_icarus_arxiv.tex, table 1',
      sha256: hash(tex),
      retrieved,
    },
    elements,
    siderealPeriodDays: round(elements.periodDays, 4),
    gap: {
      from: observed[0].at.slice(0, 10),
      to: observed.at(-1).at.slice(0, 10),
      meanKm: Math.round(gaps.reduce((x, y) => x + y, 0) / gaps.length),
      maxKm: Math.round(Math.max(...gaps)),
      chiSquare: round(best.chiSquare, 1),
    },
    errors: {
      semiMajorAxisKm: Math.round(errors[0]),
      phaseDeg: round(errors[5], 2),
      periodDays: round(errors[6], 6),
    },
    mirror: {
      elements: fiche(mirror.p, epochJd),
      chiSquare: round(mirror.chiSquare, 1),
    },
    published: observed,
  };
}

/** Queta : une ellipse, ajustée depuis les éléments que l'article publie (table 3), à trois périodes voisines. */
async function fitQueta({ sky, toElements, fiche, delivered }, options) {
  const { text: tex, retrieved } = await cached(
    'brown-2021-queta.tex',
    options,
    async () => {
      const response = await fetch(QUETA_ARTICLE);
      if (!response.ok)
        throw new Error(`${QUETA_ARTICLE} : ${response.status}`);
      return fromTar(
        gunzipSync(Buffer.from(await response.arrayBuffer())),
        'eury_arxiv.tex'
      );
    }
  );
  const observed = positionsOfQueta(tex);
  if (observed.length !== 9)
    throw new Error(`Queta : ${observed.length} positions, 9 attendues`);
  const views = observed.map(({ jd }) => sky('eurybates', jd));
  // Au milieu des observations bien datées : la phase et la période s'y démêlent.
  const epochJd = 2_459_100;
  const residuals = (q) => {
    const elements = toElements(q, epochJd);
    return observed.flatMap(({ eastArcsec, northArcsec, sigmaArcsec }, n) => {
      const [x, y] = views[n].project(elements);
      return [(x - eastArcsec) / sigmaArcsec, (y - northArcsec) / sigmaArcsec];
    });
  };
  const scale = [1e2, 1e-2, 1e-2, 1, 1, 1, 1e-2];
  let best = null;
  for (const days of [82.34, 82.46, 82.58]) {
    const L = wrap(345 + 53 + (360 * (epochJd - 2_458_373.9064)) / days);
    const found = fit(residuals, [2350, 0.075, 0.1, 155, 207, L, days], scale);
    if (!best || found.rms < best.rms) best = found;
  }
  const elements = fiche(best.p, epochJd);
  const gaps = observed.map(({ eastArcsec, northArcsec }, n) => {
    const [x, y] = views[n].project(delivered(elements));
    return Math.hypot(x - eastArcsec, y - northArcsec) * views[n].kmPerArcsec;
  });
  const errors = standardErrors(residuals, best.p, scale);
  return {
    source: {
      url: QUETA_ARTICLE,
      table: 'eury_arxiv.tex, table 2',
      sha256: hash(tex),
      retrieved,
    },
    elements,
    siderealPeriodDays: round(elements.periodDays, 4),
    gap: {
      from: observed[0].at.slice(0, 10),
      to: observed.at(-1).at.slice(0, 10),
      meanKm: Math.round(gaps.reduce((x, y) => x + y, 0) / gaps.length),
      maxKm: Math.round(Math.max(...gaps)),
      chiSquare: round(best.rms ** 2 * observed.length, 1),
    },
    errors: {
      semiMajorAxisKm: Math.round(errors[0]),
      phaseDeg: round(errors[5], 2),
      periodDays: round(errors[6], 4),
    },
    published: observed.map(({ jd: _, ...row }) => row),
  };
}

/** MK2 : un cercle ajusté aux douze positions, depuis des plans de départ qui couvrent le ciel, et sa solution en miroir. */
async function fitMk2({ sky, toElements, fiche, delivered }, options) {
  const { text: tex, retrieved } = await cached(
    'bamberger-2025-mk2.tex',
    options,
    async () => {
      const response = await fetch(MK2_ARTICLE);
      if (!response.ok) throw new Error(`${MK2_ARTICLE} : ${response.status}`);
      return fromTar(
        gunzipSync(Buffer.from(await response.arrayBuffer())),
        'Makemake_moon_orbit.tex'
      );
    }
  );
  const observed = positionsOfMk2(tex);
  if (observed.length !== 12)
    throw new Error(`MK2 : ${observed.length} positions, 12 attendues`);
  // Une minute d'écart entre UTC et TDB : le centième d'un pixel.
  const jdOf = ({ at }) => Date.parse(at) / DAY_MS + JD_UNIX;
  const views = observed.map((o) => sky('makemake', jdOf(o)));
  const epochJd = 2_458_191.5;
  const elementsOf = ([a, i, O, L, period]) =>
    toElements([a, 0, 0, i, O, L, period], epochJd);
  const sigma = MK2_PIXEL.sigma * MK2_PIXEL.arcsec;
  const residuals = (q) => {
    const elements = elementsOf(q);
    return observed.flatMap(({ eastKm, northKm }, n) => {
      const [x, y] = views[n].project(elements);
      const km = views[n].kmPerArcsec;
      return [(x - eastKm / km) / sigma, (y - northKm / km) / sigma];
    });
  };
  const scale = [1e3, 1, 1, 1, 1e-3];
  const found = [];
  for (let i = 15; i < 180; i += 30)
    for (let O = 0; O < 360; O += 60)
      for (let L = 0; L < 360; L += 90)
        for (const period of [18.0, 18.023, 18.045]) {
          const { p, rms } = fit(residuals, [22_250, i, O, L, period], scale);
          if (p[0] <= 0) continue;
          const [tilt, node] = [wrap(p[1]) * DEG, p[2] * DEG];
          const normal = [
            Math.sin(tilt) * Math.sin(node),
            -Math.sin(tilt) * Math.cos(node),
            Math.cos(tilt),
          ];
          found.push({ p, chiSquare: rms ** 2 * observed.length, normal });
        }
  found.sort((x, y) => x.chiSquare - y.chiSquare);
  const [best] = found;
  const cosine = (x, y) => x.reduce((sum, v, k) => sum + v * y[k], 0);
  // L'autre orbite : même période, plan retourné. Toute autre solution doit être nettement moins bonne.
  const mirror = found.find((f) => cosine(f.normal, best.normal) < 0);
  const period = (f) => f.p[4];
  if (Math.abs(period(mirror) - period(best)) > 0.01)
    throw new Error('MK2 : la solution en miroir n’a pas la même période');
  const tidy = ({ p, normal }) => {
    // Inclinaison ramenée entre 0 et 180 degrés ; la longitude comptée du nœud garde la même place à la lune.
    const i = Math.acos(normal[2]) / DEG;
    const O = wrap(Math.atan2(normal[0], -normal[1]) / DEG);
    const turned = Math.cos((O - p[2]) * DEG) < 0;
    const flipped = Math.sin(p[1] * DEG) < 0;
    if (turned !== flipped) throw new Error('MK2 : nœud mal ramené');
    return fiche([p[0], 0, 0, i, O, p[3] + (turned ? 180 : 0), p[4]], epochJd);
  };
  const elements = tidy(best);
  const gaps = observed.map(({ eastKm, northKm }, n) => {
    const [x, y] = views[n].project(delivered(elements));
    const km = views[n].kmPerArcsec;
    return Math.hypot(x * km - eastKm, y * km - northKm);
  });
  const errors = standardErrors(residuals, best.p, scale);
  return {
    source: {
      url: MK2_ARTICLE,
      table: 'Makemake_moon_orbit.tex, table 1',
      sha256: hash(tex),
      retrieved,
    },
    elements,
    siderealPeriodDays: round(elements.periodDays, 4),
    gap: {
      from: observed[0].at.slice(0, 10),
      to: observed.at(-1).at.slice(0, 10),
      meanKm: Math.round(gaps.reduce((x, y) => x + y, 0) / gaps.length),
      maxKm: Math.round(Math.max(...gaps)),
      chiSquare: round(best.chiSquare, 1),
    },
    // Ce que vaut la place de la lune loin des observations : l'erreur de la période s'accumule.
    errors: {
      semiMajorAxisKm: Math.round(errors[0]),
      phaseDeg: round(errors[3], 2),
      periodDays: round(errors[4], 4),
    },
    mirror: { elements: tidy(mirror), chiSquare: round(mirror.chiSquare, 1) },
    published: observed,
  };
}

/** Erreurs types des paramètres, tirées de la courbure du khi-deux au minimum. */
function standardErrors(residuals, p, scale) {
  const base = residuals(p);
  const columns = p.map((value, k) => {
    const q = [...p];
    q[k] = value + scale[k] * 1e-4;
    return residuals(q).map((x, n) => (x - base[n]) / 1e-4);
  });
  const n = p.length;
  const m = columns.map((a, i) => [
    ...columns.map((b) => a.reduce((sum, x, k) => sum + x * b[k], 0)),
    ...columns.map((_, j) => (i === j ? 1 : 0)),
  ]);
  for (let i = 0; i < n; i++) {
    const pivot = m[i][i];
    m[i] = m[i].map((x) => x / pivot);
    for (let j = 0; j < n; j++) {
      const f = m[j][i];
      if (j !== i) m[j] = m[j].map((x, k) => x - f * m[i][k]);
    }
  }
  return p.map((_, k) => Math.sqrt(m[k][n + k]) * scale[k]);
}
