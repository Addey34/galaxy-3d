/* global Buffer, fetch */
/**
 * LES LUNES D'ASTÉROÏDES DONT UN ARTICLE PUBLIE L'ORBITE ET LES POSITIONS OBSERVÉES (2026-12-29) : Romulus et Rémus (Sylvia), Skamandrios
 * (Hector), Alexhélios et Cléosélène (Cléopâtre), Ilmarë (Varda), et depuis le 2026-12-30 Linus (Calliope), les deux lunes de Camille,
 * Pénée (Daphné), Gǃòʼé ǃHú (Gǃkúnǁʼhòmdímà) et la lune sans nom de Huya. Horizons n'en sert aucune.
 *
 * L'orbite est celle de l'article, tournée dans l'écliptique J2000. Les positions que des télescopes ont relevées servent de témoins, par
 * le chemin de la scène (la Terre, le temps de lumière, `core/kepler.ts`) : leur écart moyen est celui que la fiche annonce. Sylvia et Varda
 * n'ont besoin de rien d'autre. Deux corrections, chacune prouvée par ces positions :
 *
 *   - CLÉOPÂTRE. La période imprimée est instantanée ; l'astéroïde en forme d'os la fait osciller, et la moyenne est plus courte. L'article
 *     dit de combien pour la lune du dehors (1,02246 fois), et les positions le confirment ; pour l'autre, elle est ajustée. Ses longitudes
 *     se comptent du nœud DESCENDANT : sans cela, chaque lune tombe de l'autre côté.
 *   - SKAMANDRIOS. Le tableau imprime un demi-grand axe de 623,5 km, que sa propre masse et sa propre période démentent (957 km) : à 623,5
 *     km, aucune des positions relevées n'est atteignable. Et son orbite tourne autour de l'axe d'Hector, qui est très aplati : ces deux
 *     vitesses de rotation et la période moyenne sont ajustées sur les treize positions, rien d'autre.
 *
 * La lune de PULCOVA n'est pas là : dans l'article qui la suit (arXiv 0804.1383), l'orbite imprimée (4,438 jours) et les dix positions
 * imprimées (tableau 5d) se contredisent. La recherche n'a trouvé aucune orbite de cette période à moins de 120 km des positions, même en en écartant
 * deux au choix, pour un demi-grand axe de 703 km.
 *
 * Les PDF sont lus par `pdftotext -raw`, qui garde une ligne de tableau sur une ligne.
 */
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { resolve } from 'node:path';
import { fit, round, wrap } from './orbit-fit.mjs';

const CACHE = resolve('.cache/published-orbits');
/** Le fichier de chaque notice du dépôt NTRS de la NASA. */
const NTRS_PDF = {
  20210012935:
    'https://ntrs.nasa.gov/api/citations/20210012935/downloads/21-52.pdf',
};
const DEG = Math.PI / 180;
const OBLIQUITY = (84381.448 / 3600) * DEG;
const JD_UNIX = 2_440_587.5;
const DAY_MS = 86_400_000;
const AU_KM = 149_597_870.7;
const G = 6.6743e-20;
const SUN_KG = 1.98841e30;
/** Le demi-grand axe (km) que donnent une masse et une période, quand l'article ne l'imprime pas ou l'imprime faux. */
const axisOf = (massKg, periodDays) =>
  Math.cbrt(G * massKg * ((periodDays * 86_400) / (2 * Math.PI)) ** 2);

const number = '([-+]?[\\d.]+)';
/** « 2004-08-10T07:19:16.00 0.3952 0.0136 … » : le ciel vers l'est et vers le nord, en secondes d'arc. */
const isoRows = (from, to) => (text) =>
  [
    ...text
      .slice(text.indexOf(from), to ? text.indexOf(to) : undefined)
      .matchAll(
        new RegExp(
          `^(?:24\\d+\\.\\d+ )?(\\d{4}-\\d\\d-\\d\\dT[\\d:]+)[.\\d]* ${number} ${number} `,
          'gm'
        )
      ),
  ].map(([, at, x, y]) => ({ at: `${at}Z`, x: Number(x), y: Number(y) }));
/** « 2008- 9-19 12: 2 -0.44 0.58 FeII » ; `rank` : le premier ou le second bloc du tableau, un par lune. */
const keckRows = (from, to, rank) => (text) => {
  const table = text.slice(text.lastIndexOf(from), text.lastIndexOf(to));
  const block = table.split(/^S\/2008 \(\(216\)\) \d\b.*$/m)[rank];
  const row = new RegExp(
    `^(\\d{4})-([ \\d]\\d)-([ \\d]\\d) (\\d+): ?(\\d+) ${number} ${number} \\w`,
    'gm'
  );
  return [...block.matchAll(row)].map(
    ([, year, month, day, hour, minute, x, y]) => ({
      at: new Date(
        Date.UTC(+year, +month - 1, +day, +hour, +minute)
      ).toISOString(),
      x: Number(x),
      y: Number(y),
    })
  );
};
/** « 2454947.91380 2009-04-26 HST/WFPC2 +0.12311 0.00334 -0.01033 0.00201 » */
const julianRows = (text) =>
  [
    ...text.matchAll(
      new RegExp(
        `^(24\\d{5}\\.\\d+) [-\\d]+ \\S+ ${number} [\\d.]+ ${number} [\\d.]+$`,
        'gm'
      )
    ),
  ].map(([, jd, x, y]) => ({
    at: new Date(
      Math.round((Number(jd) - JD_UNIX) * 1440) * 60_000
    ).toISOString(),
    x: Number(x),
    y: Number(y),
  }));

/** « 2459301.559 2021-03-28 Occultation -0.04146 0.00814 0.08291 0.00521 » : les mêmes colonnes, l'heure au millième de jour. */
const huyaRows = (text) => julianRows(text.slice(text.lastIndexOf('Table 5.')));
/** « 2008-03-28 12:05:30.1 Keck NIRC2 J -554 60 … », en millièmes de seconde d'arc. */
const daphneRows = (text) =>
  [
    ...text
      .slice(text.lastIndexOf('Table C.1:'), text.lastIndexOf('Table D.1:'))
      .matchAll(
        new RegExp(
          `^(\\d{4}-\\d\\d-\\d\\d) ([\\d:]+)[.\\d]* \\w+ \\w+ \\w+ ${number} ${number} `,
          'gm'
        )
      ),
  ].map(([, day, time, x, y]) => ({
    at: `${day}T${time}Z`,
    x: Number(x) / 1000,
    y: Number(y) / 1000,
  }));
/** « 2008/11/13 6h.6453 HST/WFPC2 45.566 44.658 0.50 -0.0871(37) -0.1215(28) … » ; une ligne à 0,06 seconde d'arc près (31 mars 2018, les deux
 * astres confondus) ne dit rien de la position : elle est laissée de côté. */
const grundyRows = (text) =>
  [
    ...text.matchAll(
      new RegExp(
        `^(\\d{4})/(\\d\\d)/(\\d\\d) (\\d+)h(\\.\\d+) (?:HST|Keck)/.*? [\\d.]+ [\\d.]+ [\\d.]+ ${number}\\((\\d+)\\) ${number}\\(\\d+\\)`,
        'gm'
      )
    ),
  ]
    .filter(([, , , , , , x]) => x.split('.')[1].length === 4)
    .map(([, year, month, day, hour, part, x, , y]) => ({
      at: new Date(
        Date.UTC(+year, +month - 1, +day, +hour) +
          Math.round(Number(part) * 60) * 60_000
      ).toISOString(),
      x: Number(x),
      y: Number(y),
    }));

/** « 45 Eugenia 06-Dec-03 12:42:32 -0.638 0.435 … » : un tableau par système, « 22 Kalliope », « 107 Camilla », « 762 Pulcova ». */
const marchisRows = (name, from, to) => (text) =>
  [
    ...text
      .slice(text.lastIndexOf(from), text.lastIndexOf(to))
      .matchAll(
        new RegExp(
          `^${name} (\\d+)-(\\w{3})-(\\d\\d) (\\d+):(\\d\\d):(\\d\\d) ${number} ${number} `,
          'gm'
        )
      ),
  ].map(([, day, month, year, hour, minute, second, x, y]) => ({
    at: new Date(
      Date.UTC(
        Number(year) + (Number(year) > 50 ? 1900 : 2000),
        'JanFebMarAprMayJunJulAugSepOctNovDec'.indexOf(month) / 3,
        +day,
        +hour,
        +minute,
        +second
      )
    ).toISOString(),
    x: Number(x),
    y: Number(y),
  }));

/** « 2001-03-01 05:48:13.0 HST ACS F439W -573 -84 … » : des millièmes de seconde d'arc. */
const camillaRows = (from, to) => (text) =>
  [
    ...text
      .slice(text.indexOf(from), text.indexOf(to))
      .matchAll(
        /^(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)[.\d]* \S+ \S+ \S+ (-?\d+) (-?\d+) /gm
      ),
  ].map(([, day, time, x, y]) => ({
    at: `${day}T${time}Z`,
    x: Number(x) / 1000,
    y: Number(y) / 1000,
  }));

/**
 * `frame` : `equator` (J2000), `ecliptic`, ou `turned-ecliptic`, celui de Brož et al. 2021 : leur nœud vaut 180 degrés plus la longitude du
 * pôle, là où l'usage donne 90.
 * `passage` : la date de passage au péricentre ; `anomaly` : l'anomalie moyenne à `epochJd`.
 */
export const ARTICLE_MOONS = {
  remus: {
    primary: 'sylvia',
    positions: { arxiv: '1407.1292v1', table: 'table 2', count: 25 },
    rows: isoRows('List of Remus astrometric', 'List of Romulus astrometric'),
    orbit: { arxiv: '1407.1292v1', table: 'table 7' },
    frame: 'equator',
    a: 684.4,
    e: 0,
    i: 8.6,
    node: 93.0,
    peri: 187.9,
    epochJd: 2455594.58824,
    anomaly: 0,
    period: 1.356654,
  },
  romulus: {
    primary: 'sylvia',
    positions: { arxiv: '1407.1292v1', table: 'table 3', count: 67 },
    rows: isoRows('List of Romulus astrometric', 'Timings and uncertainties'),
    orbit: { arxiv: '1407.1292v1', table: 'table 7' },
    frame: 'equator',
    a: 1351.7,
    e: 0.007,
    i: 8.3,
    node: 93.6,
    peri: 109.1,
    epochJd: 2455596.41837,
    anomaly: 0,
    period: 3.641191,
  },
  skamandrios: {
    primary: 'hektor',
    positions: { arxiv: '1402.7336v1', table: 'table S1', count: 13 },
    rows: isoRows('astrometric positions'),
    orbit: { arxiv: '1402.7336v1', table: 'table 1' },
    frame: 'equator',
    // Le tableau imprime 623,5 : voir plus haut.
    a: null,
    massKg: 7.9e18,
    e: 0.31,
    i: 166.2,
    node: 170.7,
    peri: 113.4,
    epochJd: 2453928.287,
    anomaly: 0,
    period: 2.9651,
    // L'axe d'Hector, écliptique (même tableau) ; départ de l'ajustement : degrés par an, et période moyenne.
    precession: {
      pole: [332, -32],
      start: {
        nodeDegPerYear: -90,
        periapsisDegPerYear: 50,
        periodDays: 2.9632,
      },
    },
  },
  cleoselene: {
    primary: 'kleopatra',
    positions: { arxiv: '1011.5263v1', table: 'table 1', count: 6 },
    rows: keckRows('Table 1:', 'Table 2:', 2),
    orbit: { arxiv: '2110.12702v1', table: 'table 1' },
    frame: 'turned-ecliptic',
    a: null,
    massKg: 1.492735e-12 * SUN_KG,
    e: 0,
    i: 70.104,
    node: 252.92,
    peri: 0,
    epochJd: 2454728.761806,
    anomaly: 59.665 - 252.92 + 180,
    period: 1.822359,
    meanPeriod: 'fitted',
  },
  alexhelios: {
    primary: 'kleopatra',
    positions: { arxiv: '1011.5263v1', table: 'table 1', count: 9 },
    rows: keckRows('Table 1:', 'Table 2:', 1),
    orbit: { arxiv: '2110.12702v1', table: 'table 1' },
    frame: 'turned-ecliptic',
    a: null,
    massKg: 1.492735e-12 * SUN_KG,
    e: 0,
    i: 70.347,
    node: 252.954,
    peri: 0,
    epochJd: 2454728.761806,
    anomaly: 108.357 - 252.954 + 180,
    period: 2.74582,
    meanPeriod: 2.74582 / 1.02246,
  },
  'petit-prince': {
    primary: 'eugenia',
    positions: { arxiv: '0804.1383v1', table: 'table 5b', count: 34 },
    rows: marchisRows('45 Eugenia', 'Table 5b:', 'Table 5c:'),
    orbit: { arxiv: '1008.2164v1', table: 'table 3' },
    frame: 'equator',
    a: 1164.51,
    e: 0.006,
    i: 107.6,
    node: 202.5,
    peri: 138,
    epochJd: 2452980,
    anomaly: 5,
    period: (2 * Math.PI) / 1.3322,
    // Le pôle d'Eugénie du même tableau, qui le dit « écliptique » : il ne rend l'inclinaison de 9,22 degrés que l'article publie sur cet
    // équateur que lu en ÉQUATORIAL, et DAMIT (ascension 121, déclinaison -15) le confirme. L'article ne publie pas la vitesse du nœud :
    // elle s'ajuste, avec la période, l'anomalie et le plan (à 2 degrés de celui de l'article). Orbite presque ronde : son péricentre ne
    // se voit pas, il suit le nœud dans le rapport d'un globe aplati.
    precession: {
      poleEquator: [122, -19.2],
      apsidesPerNode: -2,
      start: {
        nodeDegPerYear: -40,
        periodDays: 4.7147,
        meanAnomalyDeg: 6,
        inclinationDeg: 130.6,
        ascendingNodeDeg: 210.7,
      },
    },
  },
  linus: {
    primary: 'kalliope',
    positions: { arxiv: '0804.1383v1', table: 'table 5a', count: 46 },
    rows: marchisRows('22 Kalliope', 'Table 5a:', 'Table 5b:'),
    orbit: { arxiv: '0804.1383v1', table: 'table 6' },
    frame: 'equator',
    a: 1095,
    e: 0,
    i: 99.6,
    node: 284.5,
    peri: 268,
    epochJd: 2452183.997,
    anomaly: 0,
    period: 3.596,
    // La période imprimée est arrondie au millième, ce qui fait 15 degrés en cinq ans. Elle s'ajuste, avec le plan et l'anomalie.
    refit: {
      start: {
        periodDays: 3.596,
        meanAnomalyDeg: 0,
        inclinationDeg: 93.1,
        ascendingNodeDeg: 287.1,
      },
    },
  },
  'camilla-s1': {
    primary: 'camilla',
    positions: { arxiv: '1803.02722v1', table: 'table A.5', count: 80 },
    rows: camillaRows('Table A.5:', 'Table A.6:'),
    orbit: { arxiv: '1803.02722v1', table: 'table 1' },
    frame: 'equator',
    a: 1247.8,
    e: 0,
    i: 16,
    node: 140.1,
    peri: 98.7,
    epochJd: 2452835.902,
    anomaly: 0,
    period: 3.71234,
  },
  'camilla-s2': {
    primary: 'camilla',
    positions: { arxiv: '1803.02722v1', table: 'table A.6', count: 11 },
    rows: camillaRows('Table A.6:', 'Figure B.1:'),
    orbit: { arxiv: '1803.02722v1', table: 'table 1' },
    frame: 'equator',
    a: 643.8,
    e: 0.18,
    i: 27.7,
    node: 219.9,
    peri: 199.4,
    epochJd: 2452835.31589,
    anomaly: 0,
    period: 1.376,
    // Le passage au péricentre est imprimé douze ans avant la première photo, et la période au millième : l'anomalie se recale.
    refit: {
      start: {
        periodDays: 1.376,
        meanAnomalyDeg: 340,
        inclinationDeg: 47.9,
        ascendingNodeDeg: 203.7,
      },
    },
  },
  ilmare: {
    primary: 'varda',
    positions: { arxiv: '2605.28636v1', table: 'table 2', count: 15 },
    rows: julianRows,
    orbit: { arxiv: '2605.28636v1', table: 'table 3' },
    frame: 'ecliptic',
    a: 4815,
    e: 0.016,
    i: 77.4,
    node: 2.6,
    peri: 307,
    epochJd: 2455300,
    anomaly: 145,
    period: 5.750824,
  },
  peneius: {
    primary: 'daphne',
    positions: { arxiv: '1901.01890v1', table: 'table C.1', count: 30 },
    rows: daphneRows,
    orbit: { arxiv: '1901.01890v1', table: 'table 3' },
    frame: 'equator',
    a: 463.5,
    e: 0.009,
    i: 128.1,
    node: 272.7,
    peri: 171.9,
    epochJd: 2454550.586985,
    anomaly: 0,
    period: 1.137446,
  },
  'huya-moon': {
    primary: 'huya',
    positions: { arxiv: '2501.09739v1', table: 'table 5', count: 8 },
    rows: huyaRows,
    orbit: { arxiv: '2501.09739v1', table: 'table 6' },
    frame: 'ecliptic',
    a: 1898,
    e: 0.036,
    i: 65.8,
    node: 122.9,
    peri: 101,
    epochJd: 2452400,
    anomaly: 147,
    // L'article imprime 3,46293 jours, et le juge lui-même mal ajusté : cette période met la lune de l'autre côté de Huya en 2002. Celle qui
    // passe par ses huit positions est plus courte d'une minute et demie ; elle seule est ajustée ici, le reste est celui du tableau.
    period: 3.46293,
    meanPeriod: 'fitted',
    periodStart: 3.46186,
  },
  'goe-hu': {
    primary: 'gkunhomdima',
    positions: { ntrs: '20210012935', table: 'table 1', count: 7 },
    rows: grundyRows,
    orbit: { ntrs: '20210012935', table: 'table 3' },
    frame: 'equator',
    a: 6035,
    e: 0.0236,
    i: 43.75,
    node: 110.6,
    // L'article donne la LONGITUDE du péricentre (91 degrés) et la longitude moyenne à l'époque (344 degrés).
    peri: 91 - 110.6,
    epochJd: 2457000,
    anomaly: 344 - 91,
    period: 11.31473,
  },
};
/** Tourne une orbite de l'équateur J2000 à l'écliptique J2000 : inclinaison, nœud et argument du péricentre, en degrés. */
export function equatorToEcliptic({ i, node, peri }) {
  const [inc, om] = [i * DEG, node * DEG];
  const turn = ([x, y, z]) => [
    x,
    y * Math.cos(OBLIQUITY) + z * Math.sin(OBLIQUITY),
    -y * Math.sin(OBLIQUITY) + z * Math.cos(OBLIQUITY),
  ];
  const pole = turn([
    Math.sin(inc) * Math.sin(om),
    -Math.sin(inc) * Math.cos(om),
    Math.cos(inc),
  ]);
  const w = peri * DEG;
  const apse = turn([
    Math.cos(om) * Math.cos(w) - Math.sin(om) * Math.sin(w) * Math.cos(inc),
    Math.sin(om) * Math.cos(w) + Math.cos(om) * Math.sin(w) * Math.cos(inc),
    Math.sin(w) * Math.sin(inc),
  ]);
  const newNode = Math.atan2(pole[0], -pole[1]);
  const along = apse[0] * Math.cos(newNode) + apse[1] * Math.sin(newNode);
  const inclination = Math.acos(pole[2]);
  const up =
    Math.abs(Math.sin(inclination)) > 1e-6
      ? apse[2] / Math.sin(inclination)
      : -apse[0] * Math.sin(newNode) + apse[1] * Math.cos(newNode);
  return {
    i: inclination / DEG,
    node: wrap(newNode / DEG),
    peri: wrap(Math.atan2(up, along) / DEG),
  };
}

/** Une direction de l'équateur J2000 (ascension droite, déclinaison) en longitude et latitude écliptiques, en degrés. */
function equatorPoint([ra, dec]) {
  // Le pôle d'une orbite : inclinaison 90 - latitude, nœud à 90 degrés de sa longitude.
  const { i, node } = equatorToEcliptic({
    i: 90 - dec,
    node: ra + 90,
    peri: 0,
  });
  return [round(wrap(node - 90), 4), round(90 - i, 4)];
}

/** Où se lit un article : sa notice, et son PDF. Un article absent d'arXiv se lit au dépôt de la NASA (NTRS). */
const paperOf = ({ arxiv, ntrs }) =>
  arxiv
    ? {
        name: arxiv,
        page: `https://arxiv.org/abs/${arxiv}`,
        pdf: `https://arxiv.org/pdf/${arxiv}`,
      }
    : {
        name: `ntrs-${ntrs}`,
        page: `https://ntrs.nasa.gov/citations/${ntrs}`,
        pdf: NTRS_PDF[ntrs],
      };

async function pdfText({ name, pdf: url }, { check, refresh }) {
  const path = resolve(CACHE, `${name}.txt`);
  if (!existsSync(path) || refresh) {
    if (check) throw new Error(`absent du cache : ${path}`);
    mkdirSync(CACHE, { recursive: true });
    const response = await fetch(url);
    const pdf = Buffer.from(await response.arrayBuffer());
    if (pdf.subarray(0, 5).toString() !== '%PDF-')
      throw new Error(`pas un PDF : ${name}`);
    writeFileSync(`${path}.pdf`, pdf);
    execFileSync('pdftotext', ['-raw', `${path}.pdf`, path]);
  }
  return {
    text: readFileSync(path, 'latin1').replace(/\r/g, ''),
    retrieved: statSync(path).mtime.toISOString().slice(0, 10),
  };
}

/** Les éléments écrits, tels que la scène les lit. */
const delivered = (f) => ({
  semiMajorAxisAU: f.semiMajorAxisKm / AU_KM,
  eccentricity: f.eccentricity,
  inclinationRad: f.inclinationDeg * DEG,
  ascendingNodeRad: f.ascendingNodeDeg * DEG,
  argPerihelionRad: f.argPericentreDeg * DEG,
  meanAnomalyAtEpochRad: f.meanAnomalyDeg * DEG,
  epoch: new Date(f.epoch),
  periodDays: f.periodDays,
  ...(f.nodeDegPerYear !== undefined
    ? {
        precession: {
          poleLongitudeRad: f.poleLongitudeDeg * DEG,
          poleLatitudeRad: f.poleLatitudeDeg * DEG,
          nodeRadPerYear: f.nodeDegPerYear * DEG,
          periapsisRadPerYear: f.periapsisDegPerYear * DEG,
        },
      }
    : {}),
});

/** Un tour complet autour des étoiles, en jours : l'anomalie, plus l'avance du péricentre, plus la part du nœud qui s'y projette. */
export function siderealPeriodOf(f) {
  const point = (lon, lat) => [
    Math.cos(lat * DEG) * Math.cos(lon * DEG),
    Math.cos(lat * DEG) * Math.sin(lon * DEG),
    Math.sin(lat * DEG),
  ];
  const drift = f.nodeDegPerYear ?? 0;
  const orbit = point(f.ascendingNodeDeg - 90, 90 - f.inclinationDeg);
  const cosTilt = drift
    ? point(f.poleLongitudeDeg, f.poleLatitudeDeg).reduce(
        (sum, x, k) => sum + x * orbit[k],
        0
      )
    : 0;
  return (
    360 /
    (360 / f.periodDays +
      ((f.periapsisDegPerYear ?? 0) + drift * cosTilt) / 365.25)
  );
}

/** `sky(primary, jd)` : la même vue que `fixedEllipseMoons`. */
export async function articleOrbitMoons({ sky }, options) {
  const moons = {};
  for (const [id, moon] of Object.entries(ARTICLE_MOONS)) {
    const { text, retrieved } = await pdfText(paperOf(moon.positions), options);
    const rows = moon.rows(text);
    if (rows.length !== moon.positions.count)
      throw new Error(
        `${id} : ${rows.length} positions lues, ${moon.positions.count} attendues`
      );
    const turned =
      moon.frame === 'equator'
        ? equatorToEcliptic(moon)
        : {
            i: moon.i,
            node: moon.node - (moon.frame === 'turned-ecliptic' ? 90 : 0),
            peri: moon.peri,
          };
    const elements = {
      semiMajorAxisKm: round(moon.a ?? axisOf(moon.massKg, moon.period), 1),
      eccentricity: moon.e,
      inclinationDeg: round(turned.i, 4),
      ascendingNodeDeg: round(wrap(turned.node), 4),
      argPericentreDeg: round(wrap(turned.peri), 4),
      meanAnomalyDeg: round(wrap(moon.anomaly), 4),
      epoch: new Date(
        Math.round((moon.epochJd - JD_UNIX) * 86_400) * 1000
      ).toISOString(),
      periodDays: round(
        typeof moon.meanPeriod === 'number' ? moon.meanPeriod : moon.period,
        6
      ),
    };
    const views = rows.map(({ at }) =>
      sky(moon.primary, JD_UNIX + Date.parse(at) / DAY_MS)
    );
    /** L'écart de chaque position, vers l'est puis vers le nord, en km. */
    const misses = (candidate) =>
      rows.flatMap(({ x, y }, k) => {
        const [east, north] = views[k].project(delivered(candidate));
        return [east - x, north - y].map((d) => d * views[k].kmPerArcsec);
      });
    if (moon.meanPeriod === 'fitted') {
      // L'effet de l'aplatissement décroît comme le carré de la distance : le 1,02246 de la lune du dehors donne ici 1,0388, d'où l'on part.
      const tuned = (periodDays) => ({ ...elements, periodDays });
      const start = moon.periodStart ?? moon.period / 1.0388;
      const { p } = fit(([days]) => misses(tuned(days)), [start], [1e-4]);
      elements.periodDays = round(p[0], 6);
    }
    const adjusted = moon.precession ?? moon.refit;
    if (adjusted) {
      const { pole, poleEquator, apsidesPerNode, start } = adjusted;
      const [poleLongitudeDeg, poleLatitudeDeg] =
        pole ?? (poleEquator ? equatorPoint(poleEquator) : []);
      const turning = {
        ...elements,
        ...(moon.precession ? { poleLongitudeDeg, poleLatitudeDeg } : {}),
      };
      const names = Object.keys(start);
      const tuned = (q) => {
        const next = {
          ...turning,
          ...Object.fromEntries(names.map((name, k) => [name, q[k]])),
        };
        if (apsidesPerNode)
          next.periapsisDegPerYear = round(
            next.nodeDegPerYear * apsidesPerNode,
            2
          );
        return next;
      };
      const { p } = fit(
        (q) => misses(tuned(q)),
        Object.values(start),
        names.map((name) => (name === 'periodDays' ? 1e-5 : 0.1))
      );
      Object.assign(
        elements,
        tuned(
          p.map((x, k) =>
            round(
              x,
              { periodDays: 6, nodeDegPerYear: 2, periapsisDegPerYear: 2 }[
                names[k]
              ] ?? 4
            )
          )
        )
      );
    }
    const final = misses(elements);
    const gaps = rows.map((_, k) => Math.hypot(final[2 * k], final[2 * k + 1]));
    const days = rows.map(({ at }) => at.slice(0, 10)).sort();
    moons[id] = {
      source: {
        url: paperOf(moon.orbit).page,
        table: moon.orbit.table,
        positions: `${paperOf(moon.positions).page}, ${moon.positions.table}`,
        sha256: createHash('sha256').update(text, 'latin1').digest('hex'),
        retrieved,
      },
      elements,
      siderealPeriodDays: round(siderealPeriodOf(elements), 4),
      gap: {
        from: days[0],
        to: days.at(-1),
        meanKm: round(gaps.reduce((sum, x) => sum + x, 0) / gaps.length, 0),
        maxKm: round(Math.max(...gaps), 0),
      },
      published: rows.map(({ at, x, y }) => ({
        at,
        eastArcsec: x,
        northArcsec: y,
      })),
    };
  }
  return moons;
}
