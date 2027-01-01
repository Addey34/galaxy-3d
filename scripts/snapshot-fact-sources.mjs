#!/usr/bin/env node
/* global console, process, fetch, Buffer, URL, setTimeout */
/**
 * Instantané des SOURCES PRIMAIRES des faits affichés (fiche d'un corps, pages par corps).
 *
 * Pourquoi un instantané. Chaque valeur affichée cite une source (`realData.sources`, registre
 * `src/config/factSources.ts`). Une citation qu'aucun test ne confronte à la source est une
 * affirmation de plus, pas une preuve : le catalogue a longtemps porté des valeurs « sourcées »
 * qui ne figuraient dans aucune (gravité de Jupiter 24,79 m/s² quand la fiche NASA donne 25,92
 * en moyenne et 23,12 à l'équateur ; masse d'Itokawa 3,15e10 kg pour 3,51e10 publiés). Ce
 * script lit les tables elles-mêmes et écrit `src/config/factSources.snapshot.json`, que
 * `factProvenance.test.ts` compare à chaque valeur citée. Le JSON n'est importé QUE par ce test :
 * rien de ceci n'atteint le bundle client.
 *
 *   node scripts/snapshot-fact-sources.mjs            (réseau, réponses mises en cache)
 *   node scripts/snapshot-fact-sources.mjs --offline  (cache .cache/fact-sources/ seul)
 *   node scripts/snapshot-fact-sources.mjs --carry-over-unavailable
 *       reprend du relevé précédent une entrée que la source REFUSE de servir, en l'écrivant
 *       `retrieved: null` + `carriedOver: true`. Sans ce drapeau, le relevé échoue : voir plus bas.
 *
 * Sources lues : fiches NASA NSSDCA (Sun, planètes, Lune, Pluton et Charon), tables JPL SSD
 * des satellites (paramètres physiques, éléments moyens), pages NASA Science des lunes
 * (nombre de lunes « as of »), API JPL SBDB (petits corps : diamètre, GM, rotation, pôle,
 * satellites confirmés), fiches du NSSDCA Master Catalog des onze sondes (date de lancement,
 * masse, lanceur), API SBDB des trois interstellaires (excentricité, périhélie, arc d'observation).
 * Un libellé introuvable fait ÉCHOUER le script : une table qui change
 * de forme ne doit pas produire un instantané silencieusement vide.
 */
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';

import {
  rotationFromOccultation,
  rotationFromPhase,
  orbitPole,
  rotationSeenByProbe,
  rotationFacingAtEpoch,
  rotationLockedTo,
  rotationFacingCompanion,
} from './lib/occultation-rotation.mjs';
import {
  CACHE_DIR,
  assertEveryUrlDated,
  cacheKey,
  sectionDates,
  stampNow,
  stampOf,
} from './fact-source-cache.mjs';
import {
  JPL_ELEMENTS_URL,
  JPL_PHYSICAL_URL,
  meanElements,
  NSSDCA_MOON_SHEETS,
  nssdcaMoonSheet,
  number,
  physicalParameters,
  tableRows,
} from './lib/moon-tables.mjs';
import { planetMoons } from './lib/planet-moons.mjs';

const OFFLINE = process.argv.includes('--offline');
const OUT = 'src/config/factSources.snapshot.json';

/**
 * UNE SOURCE QUI REFUSE DE SERVIR UNE FICHE, ET CE QU'ON EN FAIT.
 *
 * Par défaut, rien : le relevé ÉCHOUE, et c'est voulu. Une source muette ne doit pas produire un
 * relevé silencieusement incomplet, pas plus qu'une table qui change de forme.
 *
 * `--carry-over-unavailable` demande explicitement l'autre comportement : REPRENDRE du relevé
 * précédent l'entrée qu'on n'a pas pu relire, en DISANT dans le fichier qu'elle a été reprise et
 * qu'on n'a donc pas de date de lecture pour elle. Le besoin est mesuré : le 2026-09-28, quatre
 * fiches du Master Catalog du NSSDCA (Cassini, Rosetta, BepiColombo, Hayabusa2) ont servi leur
 * page « Errors and Messages » en HTTP 200 pendant plus de sept heures, les mêmes quatre à chaque
 * tour, quel que soit le client HTTP et par n'importe quelle autre adresse du site ; les sept
 * autres répondaient. Et le cache qui portait leur dernière lecture avait été vidé, donc leur
 * date de lecture n'existe plus nulle part : elle ne se devine pas, elle s'écrit absente.
 *
 * Ce n'est PAS un rattrapage silencieux : sans le drapeau rien ne change, l'entrée reprise porte
 * `retrieved: null` et `carriedOver: true`, et `factSourceDates.test.ts` énumère exactement
 * lesquelles le sont. Cette liste doit se VIDER quand la source répond de nouveau.
 */
const CARRY_OVER = process.argv.includes('--carry-over-unavailable');

/** La source n'a pas servi le document, par opposition à un document qu'on n'a pas su lire. */
class SourceUnavailable extends Error {}

const PREVIOUS = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};

/**
 * Lit une entrée, ou la REPREND du relevé précédent quand la source refuse de la servir et que le
 * drapeau l'autorise. Toute autre erreur passe : un libellé introuvable reste un échec.
 */
async function entry(section, key, read) {
  try {
    return await read();
  } catch (error) {
    // Deux entrées peuvent citer la même page (Huygens est partie avec Cassini) : ce qu'on en a déjà lu vaut pour l'autre.
    const previous = PREVIOUS[section] ?? {};
    const kept =
      previous[key] ??
      Object.values(previous).find(({ url }) => error.message?.endsWith(url));
    if (!CARRY_OVER || !(error instanceof SourceUnavailable) || !kept)
      throw error;
    console.warn(
      `reprise du relevé précédent : ${section}.${key} (${error.message})`
    );
    const { retrieved: _unknown, carriedOver: _again, url, ...values } = kept;
    return { url, retrieved: null, carriedOver: true, ...values };
  }
}
mkdirSync(CACHE_DIR, { recursive: true });

/**
 * UN HTTP 200 N'EST PAS TOUJOURS UNE RÉPONSE. Le Master Catalog du NSSDCA sert sa page
 * « Errors and Messages » avec un code 200 sur une requête sur deux environ, et pas sur les
 * mêmes fiches d'un tour à l'autre (mesuré le 2026-09-28 : 4 des 11 sondes en erreur à un
 * tour, 1 au tour précédent, toutes lisibles quelques minutes plus tard).
 *
 * Sans ce contrôle, la page d'erreur entre au CACHE et y reste : le relevé échoue alors
 * définitivement, sur un fichier qui a l'air d'une réponse valide, et relancer n'y change
 * rien. C'est exactement le piège du site en production, où la réécriture SPA rend
 * `index.html` avec un 200 pour un chemin qui n'existe pas.
 */
const SERVED_ERROR = /Errors and Messages|An error has occurred/;

/**
 * Une réponse ET LA DATE À LAQUELLE ELLE A ÉTÉ LUE. Les deux voyagent ensemble, sans quoi la
 * seconde finit par être celle de l'exécution : c'est le défaut que la ligne 23.1 corrige, et il
 * a publié le 2026-09-28 pour huit réponses lues le 2026-09-20.
 */
async function get(url) {
  const path = `${CACHE_DIR}/${cacheKey(url)}.txt`;
  if (existsSync(path))
    return { text: readFileSync(path, 'utf8'), retrieved: stampOf(path) };
  // Hors ligne, une réponse absente du cache est une réponse qu'on ne peut pas obtenir : c'est le
  // même cas qu'une source qui refuse de servir, et `--carry-over-unavailable` s'y applique donc.
  // C'est ce qui rend une régénération sans réseau identique octet pour octet.
  if (OFFLINE)
    throw new SourceUnavailable(`absent du cache (--offline) : ${url}`);
  // L'API SSD de JPL répond 502 par intermittence (mesuré : environ une requête sur trois le
  // 2026-09-20, indépendamment de l'en-tête `Origin`). Une erreur de SERVEUR se retente, avec
  // une attente qui double ; une réponse 4xx est définitive et fait échouer le relevé.
  for (let attempt = 0; ; attempt++) {
    // Certains éditeurs (Nature) servent une page d'interstitiel sans en-tête de navigateur.
    // Une connexion refusée ou coupée (le NSSDCA, 2026-12-26) se retente comme une erreur de serveur : `status` dit alors sa raison.
    const response = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0 (galaxy fact-source snapshot)' },
    }).then(
      async (r) => ({ ok: r.ok, status: r.status, body: await r.text() }),
      (error) => ({ ok: false, status: error.cause?.code ?? error.message })
    );
    const retryable =
      !response.ok && !(response.status >= 400 && response.status < 500);
    const text = response.ok ? response.body : '';
    const served = response.ok && SERVED_ERROR.test(text);
    if (!retryable && !served) {
      if (!response.ok) throw new Error(`HTTP ${response.status} : ${url}`);
      writeFileSync(path, text);
      return { text, retrieved: stampNow(path) };
    }
    if (attempt >= 7)
      throw new SourceUnavailable(
        served
          ? `page d'erreur servie en HTTP 200 après ${attempt + 1} tentatives : ${url}`
          : `HTTP ${response.status} après ${attempt + 1} tentatives : ${url}`
      );
    await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
  }
}

const decode = (s) =>
  s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&omega;/g, 'ω')
    .replace(/&#39;/g, "'")
    .replace(/&quot;/g, '"')
    // « >>1000 bars », « <~5 x 10-15 bar » : la pression de surface des fiches (2026-10-07).
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');

/**
 * HTML → lignes de texte, espaces normalisés. Les balises sont retirées SANS saut de ligne :
 * `Mass (10<sup>24</sup> kg)` doit rester un seul libellé, sinon l'exposant 24 se lit comme la
 * valeur. Les tables placent déjà chaque cellule sur sa propre ligne de source.
 */
const htmlLines = (html) =>
  decode(html.replace(/<[^>]*>/g, ''))
    .split('\n')
    .map((line) => line.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

// ── NASA NSSDCA : fiches par corps ───────────────────────────────────────────────────────────

const NSSDCA_BASE = 'https://nssdc.gsfc.nasa.gov/planetary/factsheet/';

/**
 * Valeur de la ligne `label` d'une fiche : le premier nombre qui SUIT le libellé. Les fiches
 * alternent deux mises en page (tableau HTML d'une cellule par valeur, bloc `<pre>` d'une ligne
 * par grandeur) ; les deux se ramènent à « libellé puis nombres » une fois découpées en jetons.
 */
function sheetValue(lines, label, { occurrence = 0 } = {}) {
  let seen = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.startsWith(label)) continue;
    if (seen++ < occurrence) continue;
    const rest = `${line.slice(label.length)} ${lines[i + 1] ?? ''}`
      .trimStart()
      // Renvoi de note accolé au libellé : « Sidereal rotation period (hrs)* 609.12 ».
      .replace(/^\*\s*/, '');
    const match = rest.match(/^(-?[\d,]+\.?\d*(?:[eE][-+]?\d+)?)\*?(?:\s|$)/);
    if (!match) throw new Error(`valeur illisible après « ${label} »`);
    return number(match[1]);
  }
  throw new Error(`libellé introuvable : « ${label} »`);
}

const lastUpdated = (lines) => {
  const line = lines.find((l) => l.startsWith('Last Updated:'));
  if (!line) throw new Error('date « Last Updated » introuvable');
  return new Date(
    `${line.replace('Last Updated:', '').split(',')[0].trim()} UTC`
  )
    .toISOString()
    .slice(0, 10);
};

/** Colonnes d'une ligne du tableau principal, dans l'ordre des en-têtes du tableau. */
const MAIN_COLUMNS = [
  'mercury',
  'venus',
  'earth',
  'moon',
  'mars',
  'jupiter',
  'saturn',
  'uranus',
  'neptune',
  'pluto',
];
function mainRow(lines, label) {
  const at = lines.findIndex(
    (l) => l.replace(/ /g, '') === label.replace(/ /g, '')
  );
  if (at < 0)
    throw new Error(`ligne introuvable dans la table principale : ${label}`);
  const out = {};
  MAIN_COLUMNS.forEach((body, k) => (out[body] = number(lines[at + 1 + k])));
  return out;
}

async function nssdca() {
  // Les blocs <pre> portent « libellé   valeur » sur une ligne : garder la ligne entière
  // (le libellé en tête) suffit à `sheetValue`.
  const sheet = async (file) => {
    const response = await get(`${NSSDCA_BASE}${file}`);
    return { lines: htmlLines(response.text), retrieved: response.retrieved };
  };
  const index = await get(`${NSSDCA_BASE}index.html`);
  const main = htmlLines(index.text);
  const meanTemperature = mainRow(main, 'Mean Temperature (C)');
  const out = {
    url: NSSDCA_BASE,
    retrieved: index.retrieved,
    mainTableUpdated: lastUpdated(main),
    bodies: {},
  };
  const planet = async (name, file, labels, extra) => {
    const { lines, retrieved } = await sheet(file);
    const entry = {
      updated: lastUpdated(lines),
      url: `${NSSDCA_BASE}${file}`,
      retrieved,
    };
    for (const [key, label, options] of labels)
      entry[key] = sheetValue(lines, label, options);
    const pressure = surfacePressure(lines);
    if (pressure) entry.surfacePressure = pressure;
    if (meanTemperature[name] !== undefined)
      entry.meanTemperatureC = meanTemperature[name];
    if (extra) Object.assign(entry, extra(lines));
    out.bodies[name] = entry;
  };

  const common = (radiusLabel, gravityLabel) => [
    ['mass1e24Kg', 'Mass (1024 kg)'],
    ['equatorialRadiusKm', radiusLabel],
    ['volumetricMeanRadiusKm', 'Volumetric mean radius (km)'],
    ['meanGravity', gravityLabel],
    ['siderealRotationHours', 'Sidereal rotation period (hrs)'],
    ['siderealOrbitDays', 'Sidereal orbit period (days)'],
    ['obliquityDeg', 'Obliquity to orbit (deg)'],
    // L'ALBÉDO GÉOMÉTRIQUE (2026-10-07), que la luminosité affichée d'une surface suit
    // désormais (`core/displayAlbedo.ts`). Libellé de la table « Bulk parameters ».
    ['geometricAlbedo', 'Geometric albedo'],
  ];
  // LE J2 (2026-10-11, ligne 45.10) : l'aplatissement du champ de gravité, qui gouverne une
  // sonde en orbite basse (Juno à 4 000 km des nuages de Jupiter). Il n'est pas affiché : le
  // manifeste des éphémérides le publie pour la propagation (`pnpm ephemeris:oblateness`),
  // avec le rayon équatorial de la même fiche, son rayon de référence.
  const j2 = ['j2e6', 'J2 (x 10-6)'];
  const terrestrial = [
    ...common('Equatorial radius (km)', 'Surface gravity (mean) (m/s2)'),
    ['semiMajorAxisAU', 'Semimajor axis (AU)'],
    ['moonCount', 'Number of natural satellites'],
    j2,
  ];
  const giant = [
    ...common(
      'Equatorial radius (1 bar level) (km)',
      'Gravity (mean, 1 bar) (m/s2)'
    ),
    ['semiMajorAxisAU', 'Semimajor axis (AU)'],
    ['moonCount', 'Number of natural satellites'],
    j2,
  ];
  await planet('mercury', 'mercuryfact.html', terrestrial);
  const surfaceAtmosphereOf = (lines) => ({
    atmosphere: surfaceAtmosphere(lines),
  });
  await planet('venus', 'venusfact.html', terrestrial, surfaceAtmosphereOf);
  await planet('earth', 'earthfact.html', terrestrial, surfaceAtmosphereOf);
  await planet('mars', 'marsfact.html', terrestrial, surfaceAtmosphereOf);
  const giantAtmosphere = (lines) => ({ atmosphere: atmosphere(lines) });
  await planet('jupiter', 'jupiterfact.html', giant, giantAtmosphere);
  await planet('saturn', 'saturnfact.html', giant, giantAtmosphere);
  await planet('uranus', 'uranusfact.html', giant, giantAtmosphere);
  await planet('neptune', 'neptunefact.html', giant, giantAtmosphere);
  await planet('pluto', 'plutofact.html', [
    ...common('Equatorial radius (km)', 'Surface Gravity (mean) (m/s2)'),
    ['semiMajorAxisAU', 'Semimajor axis (AU)'],
    ['moonCount', 'Number of natural satellites'],
  ]);
  // Charon est décrit dans la fiche de Pluton, APRÈS les grandeurs de Pluton : deuxième
  // occurrence de chaque libellé.
  await planet('charon', 'plutofact.html', [
    ['mass1e21Kg', 'Mass (1021 kg)'],
    ['equatorialRadiusKm', 'Equatorial radius (km)', { occurrence: 1 }],
    ['surfaceGravity', 'Surface gravity (m/s2)'],
    ['siderealOrbitDays', 'Sidereal orbit period (days)', { occurrence: 1 }],
    ['siderealRotationDays', 'Sidereal rotation period (days)'],
    // L'albédo de Charon (2026-10-07), écrit « Albedo » avec une majuscule, contrairement à
    // celui de Pluton : les deux libellés ne se confondent donc pas.
    ['geometricAlbedo', 'Geometric Albedo'],
  ]);
  delete out.bodies.charon.meanTemperatureC;
  // La fiche de Pluton ne publie que la pression de Pluton.
  delete out.bodies.charon.surfacePressure;
  out.plutoSmallMoons = await plutoSmallMoons();
  await planet('moon', 'moonfact.html', [
    ['mass1e24Kg', 'Mass (1024 kg)'],
    ['volumetricMeanRadiusKm', 'Volumetric mean radius (km)'],
    ['surfaceGravity', 'Surface gravity (m/s2)'],
    ['semiMajorAxis1e6Km', 'Semimajor axis (106 km)'],
    ['siderealOrbitDays', 'Revolution period (days)'],
    ['siderealRotationHours', 'Sidereal rotation period (hrs)'],
    ['obliquityDeg', 'Obliquity to orbit (deg)'],
    ['geometricAlbedo', 'Geometric albedo'],
  ]);
  await planet('sun', 'sunfact.html', [
    ['mass1e24Kg', 'Mass (1024 kg)'],
    ['volumetricMeanRadiusKm', 'Volumetric mean radius (km)'],
    ['surfaceGravityEq', 'Surface gravity (eq.) (m/s2)'],
    ['siderealRotationHours', 'Sidereal rotation period (hrs)'],
    ['obliquityDeg', 'Obliquity to ecliptic (deg.)'],
    ['effectiveTemperatureK', 'Effective temperature:'],
  ]);
  return out;
}

/**
 * LA PRESSION DE SURFACE d'une fiche de corps (2026-10-07), qui décide si le disque vu est une
 * surface ou une atmosphère (`core/displayAlbedo.ts`). Cinq écritures mesurées sur les fiches :
 * « 6.36 mb », « 92 bars », « >>1000 bars » (géantes : une BORNE, il n'y a pas de surface),
 * « 3 x 10-15 bar » (exposant collé par la suppression du `<sup>`) et « ~13 microbar ». La
 * valeur est convertie en bar ; le texte est gardé tel quel. Pas de ligne : `null` (le Soleil).
 */
function surfacePressure(lines) {
  const line = lines.find((l) => /^Surface pressure/i.test(l));
  if (!line) return null;
  const raw = line.slice(line.indexOf(':') + 1).trim();
  const unit = { bar: 1, bars: 1, mb: 1e-3, microbar: 1e-6 };
  const sci = raw.match(
    /([\d.]+)\s*x\s*10\s*([-−]?\d+)\s*(bars?|mb|microbar)\b/i
  );
  const plain = raw.match(/([\d.,]+)\s*(bars?|mb|microbar)\b/i);
  const m = sci ?? plain;
  if (!m) throw new Error(`pression de surface illisible : « ${raw} »`);
  const mantissa = number(m[1]);
  const exponent = sci ? Number(m[2].replace('−', '-')) : 0;
  const u = unit[(sci ? m[3] : m[2]).toLowerCase()];
  return {
    raw,
    bar: mantissa * 10 ** exponent * u,
    lowerBound: raw.startsWith('>'),
  };
}

/**
 * L'ATMOSPHÈRE D'UNE GÉANTE (lot 51, 2026-10-15) : le bloc « … Atmosphere » des quatre fiches,
 * qui publie des POINTS et non un profil. Écritures mesurées sur les quatre fiches :
 * « Temperature at 1 bar: 165 K (-108 C) », « Density at 1 bar: 0.16 kg/m3 » (exposant
 * collé par la suppression du `<sup>`), « Scale height: 27 km » et, pour Neptune, des
 * INTERVALLES : « Scale height: 19.1 - 20.3 km », « Mean molecular weight: 2.53 - 2.69 ».
 * Un intervalle reste un intervalle, `[min, max]` : son milieu serait un nombre que la source
 * n'écrit pas. La température à 1 bar est celle de la FICHE ; la table principale en donne une
 * autre (`meanTemperatureC`, « at the one bar level » selon sa note), à 1 ou 2 K près, et les
 * deux sont gardées, puisqu'elles divergent.
 */
function atmosphere(lines) {
  const field = (label, unit) => {
    const line = lines.find((l) => l.startsWith(label));
    if (!line) throw new Error(`ligne d'atmosphère introuvable : « ${label} »`);
    const rest = line.slice(label.length).trim();
    const m = rest.match(
      new RegExp(String.raw`^(-?[\d.]+)(?:\s*-\s*([\d.]+))?\s*${unit}(?:\s|$)`)
    );
    if (!m) throw new Error(`valeur d'atmosphère illisible : « ${line} »`);
    return m[2] === undefined ? number(m[1]) : [number(m[1]), number(m[2])];
  };
  return {
    temperature1BarK: field('Temperature at 1 bar:', 'K'),
    temperature01BarK: field('Temperature at 0.1 bar:', 'K'),
    density1BarKgM3: field('Density at 1 bar:', String.raw`kg/m\s*3`),
    scaleHeightKm: field('Scale height:', 'km'),
    meanMolecularWeight: field('Mean molecular weight:', ''),
    windSpeedMs: winds(lines),
  };
}

/**
 * L'ATMOSPHÈRE AU SOL d'une planète tellurique à atmosphère (2026-10-28) : Vénus, la Terre et Mars
 * publient le même bloc, défini à la SURFACE (les géantes, elles, à 1 bar). Écritures mesurées sur
 * les trois fiches : « Surface density: ~65. kg/m3 » (le « ~ » est l'aveu d'une valeur
 * approchée, gardé dans `surfaceDensityApproximate`), « Surface density: ~0.016 +/- 0.006 kg/m3 »
 * (Mars : l'incertitude absolue est gardée), « Surface density: 1.217 kg/m3 ». La pression vient
 * de `surfacePressure()` ; celle de Mars est « 6.36 mb at mean radius (variable from 4.0 to 8.7 mb
 * depending on season) » et la parenthèse reste dans `surfacePressure.raw`. Les vents ne sont pas
 * lus : trois formes sans rapport (une plage, une liste par saison, un maximum).
 */
function surfaceAtmosphere(lines) {
  const pressure = surfacePressure(lines);
  if (!pressure || pressure.lowerBound)
    throw new Error('pression de surface absente ou bornée');
  const line = lines.find((l) => l.startsWith('Surface density:'));
  if (!line) throw new Error('ligne « Surface density » introuvable');
  const m = line
    .slice('Surface density:'.length)
    .trim()
    .match(/^(~?)\s*([\d.]+)\s*(?:\+\/-\s*([\d.]+)\s*)?kg\/m\s*3(?:\s|$)/);
  if (!m) throw new Error(`densité de surface illisible : « ${line} »`);
  const field = (label, unit) => {
    const l = lines.find((x) => x.startsWith(label));
    if (!l) throw new Error(`ligne d'atmosphère introuvable : « ${label} »`);
    const v = l
      .slice(label.length)
      .trim()
      .match(new RegExp(String.raw`^([\d.]+)\s*${unit}(?:\s|$)`));
    if (!v) throw new Error(`valeur d'atmosphère illisible : « ${l} »`);
    return number(v[1]);
  };
  return {
    surfacePressureBar: pressure.bar,
    surfaceDensityKgM3: number(m[2]),
    ...(m[3] === undefined ? {} : { surfaceDensitySigmaKgM3: number(m[3]) }),
    surfaceDensityApproximate: m[1] === '~',
    scaleHeightKm: field('Scale height:', 'km'),
    meanMolecularWeight: field('Mean molecular weight:', ''),
  };
}

/**
 * LES VENTS D'UNE GÉANTE (lot 51), deux écritures mesurées sur les quatre fiches, gardées telles :
 *   - une PLAGE sur la ligne même, « Wind speeds: 0-250 m/s » (Uranus, Neptune) → `[0, 250]` ;
 *   - deux MAXIMA par bande de latitude sur les deux lignes suivantes, « Up to 150 m/s (<30 degrees
 *     latitude) » puis « Up to 40 m/s (>30 degrees latitude) » (Jupiter, Saturne) →
 *     `{ belowLatDeg, belowMaxMs, aboveMaxMs }`, la frontière devant être la MÊME sur les deux.
 * Toute autre écriture échoue : une forme non relue ne se publie pas.
 */
function winds(lines) {
  const at = lines.findIndex((l) => l.startsWith('Wind speeds'));
  if (at < 0) throw new Error('ligne des vents introuvable');
  const span = lines[at].match(/^Wind speeds:\s*(\d+)\s*-\s*(\d+)\s*m\/s$/);
  if (span) return [number(span[1]), number(span[2])];
  const band = (line, sign) => {
    const m = line?.match(
      new RegExp(
        String.raw`^Up to (\d+) m/s \(${sign}(\d+) degrees latitude\)$`
      )
    );
    if (!m) throw new Error(`vents illisibles : « ${line} »`);
    return { ms: number(m[1]), lat: number(m[2]) };
  };
  const below = band(lines[at + 1], '<');
  const above = band(lines[at + 2], '>');
  if (lines[at] !== 'Wind speeds' || below.lat !== above.lat)
    throw new Error(
      `vents illisibles : « ${lines.slice(at, at + 3).join(' / ')} »`
    );
  return { belowLatDeg: below.lat, belowMaxMs: below.ms, aboveMaxMs: above.ms };
}

// ── NASA NSSDCA : fiches des satellites ──────────────────────────────────────────────────────

/**
 * Section « Orbital parameters » des fiches de satellites : demi-grand axe (10³ km), rayons
 * planétaires, période orbitale SIDÉRALE (jours, suffixe R si rétrograde), puis la rotation :
 * `S` synchrone, `C` chaotique, ou rien. Préférée à la table JPL des éléments moyens pour la
 * période, dont la colonne P est anomalistique (Io : 1,7627 j contre 1,7691 j sidéraux).
 */
async function nssdcaSatellites() {
  const out = {};
  const measured = physicalParameters((await get(JPL_PHYSICAL_URL)).text).moons;
  for (const [planet, url] of Object.entries(NSSDCA_MOON_SHEETS)) {
    const response = await get(url);
    const lines = htmlLines(response.text);
    const updated = lastUpdated(lines);
    // Ces fiches ne publient AUCUNE température, et c'est ce qu'une vingtaine de fiches de
    // corps citent comme raison de n'en afficher aucune. Une raison qui parle d'une source
    // doit être vérifiée CONTRE la source, sinon c'est une affirmation de plus.
    const publishesTemperature = lines.some((l) => /temperature/i.test(l));
    const sheet = nssdcaMoonSheet(response.text);
    for (const { id, parent, name } of planetMoons()) {
      const row = parent === planet ? sheet.get(name) : undefined;
      if (row?.siderealOrbitDays === undefined) continue;
      out[id] = {
        url,
        retrieved: response.retrieved,
        updated,
        publishesTemperature,
        semiMajorAxisKm: row.semiMajorAxisKm,
        siderealOrbitDays: row.siderealOrbitDays,
        rotation: row.rotation,
        ...(row.rotationDays ? { rotationDays: row.rotationDays } : {}),
        // Le rayon d'ici ne sert qu'aux lunes que la table du JPL ne mesure pas.
        ...(measured.get(name)?.meanRadiusKm || row.radiiKm.length === 0
          ? {}
          : { radiiKm: row.radiiKm }),
        ...(row.visualGeometricAlbedo
          ? { visualGeometricAlbedo: row.visualGeometricAlbedo }
          : {}),
      };
    }
  }
  // Phobos et Déimos sont décrits dans la fiche de Mars, deux colonnes par grandeur.
  const marsSheet = await get(`${NSSDCA_BASE}marsfact.html`);
  const mars = htmlLines(marsSheet.text);
  const pair = (label) => {
    // DERNIÈRE occurrence : les mêmes libellés décrivent d'abord Mars elle-même.
    const at = mars.findLastIndex((l) => l === label);
    if (at < 0) throw new Error(`fiche de Mars : ${label} introuvable`);
    return [number(mars[at + 1]), number(mars[at + 2])];
  };
  const moonSection = mars.slice(mars.indexOf('Satellites of Mars'));
  const marsMoonsPublishTemperature = moonSection.some((l) =>
    /temperature/i.test(l)
  );
  const semiMajor = pair('Semimajor axis* (km)');
  const period = pair('Sidereal orbit period (days)');
  const rotation = pair('Sidereal rotation period (days)');
  const albedo = pair('Geometric albedo');
  ['phobos', 'deimos'].forEach((body, k) => {
    out[body] = {
      url: `${NSSDCA_BASE}marsfact.html`,
      retrieved: marsSheet.retrieved,
      updated: lastUpdated(mars),
      publishesTemperature: marsMoonsPublishTemperature,
      semiMajorAxisKm: semiMajor[k],
      siderealOrbitDays: period[k],
      rotation: rotation[k] === period[k] ? 'S' : null,
      visualGeometricAlbedo: { value: albedo[k], raw: String(albedo[k]) },
    };
  });
  return out;
}

/**
 * LES PETITES LUNES DE PLUTON (2026-10-07) : la fiche de Pluton les décrit dans un tableau
 * « Other Moons of Pluto », dont la dernière colonne est l'albédo géométrique. Elles n'ont pas
 * d'autre fiche au NSSDCA, d'où une section à part plutôt qu'une entrée de `bodies`. L'en-tête
 * est CONFRONTÉ à ce qu'on lit, pour qu'une colonne ajoutée ne décale pas les valeurs en silence.
 */
async function plutoSmallMoons() {
  const url = `${NSSDCA_BASE}plutofact.html`;
  const response = await get(url);
  const at = response.text.indexOf('Other Moons of Pluto');
  if (at < 0)
    throw new Error('fiche de Pluton : tableau des petites lunes absent');
  const rows = tableRows(
    response.text.slice(at, response.text.indexOf('</table>', at))
  );
  const header = rows[0] ?? [];
  const column = header.findIndex((h) => h === 'Geometric Albedo');
  // La période de rotation (2026-10-07), mesurée par New Horizons : ces lunes tournent sans
  // synchronisme, et c'est la seule colonne de rotation que publie une source du relevé pour elles.
  const rotation = header.findIndex((h) => h === 'Rotation Period (days)');
  if (column < 0 || rotation < 0)
    throw new Error(
      `fiche de Pluton : colonne d'albédo ou de rotation absente (${header.join(' | ')})`
    );
  const bodies = {};
  for (const cells of rows.slice(1)) {
    const name = cells[0]?.split(' (')[0]?.toLowerCase();
    if (!name) continue;
    bodies[name] = {
      geometricAlbedo: number(cells[column]),
      rotationPeriodDays: number(cells[rotation]),
    };
  }
  for (const name of ['styx', 'nix', 'kerberos', 'hydra'])
    if (
      bodies[name]?.geometricAlbedo === undefined ||
      !(bodies[name]?.rotationPeriodDays > 0)
    )
      throw new Error(`fiche de Pluton : ${name} sans albédo ou sans rotation`);
  return {
    url,
    updated: lastUpdated(htmlLines(response.text)),
    retrieved: response.retrieved,
    columns: header,
    bodies,
  };
}

// ── JPL SSD : satellites ─────────────────────────────────────────────────────────────────────

/** Les lunes du catalogue présentes dans une table, sous leur clé, dans l'ordre de la table. */
function ofCatalogue(table) {
  const keys = new Map(planetMoons().map(({ id, name }) => [name, id]));
  return Object.fromEntries(
    [...table]
      .filter(([name]) => keys.has(name))
      .map(([name, row]) => [keys.get(name), row])
  );
}

async function jplSatellites() {
  const physResponse = await get(JPL_PHYSICAL_URL);
  // Les intitulés de la table, pour la même raison que ci-dessus : les quatre petites lunes de
  // Pluton n'ont pas de fiche NSSDCA, leurs chiffres viennent d'ici, et leur fiche dit qu'on
  // n'y trouve pas de température.
  const { columns, moons } = physicalParameters(physResponse.text);
  const elemResponse = await get(JPL_ELEMENTS_URL);
  const elem = ofCatalogue(meanElements(elemResponse.text));
  // Une lune sans taille mesurée manque à la première table ; aucune ne manque à la seconde.
  for (const { id } of planetMoons())
    if (!elem[id]) throw new Error(`JPL elem : ${id} introuvable`);
  return {
    physicalParameters: {
      url: JPL_PHYSICAL_URL,
      retrieved: physResponse.retrieved,
      columns,
      bodies: ofCatalogue(moons),
    },
    meanElements: {
      url: JPL_ELEMENTS_URL,
      retrieved: elemResponse.retrieved,
      bodies: Object.fromEntries(
        Object.entries(elem).map(
          ([id, { frame, epoch, semiMajorAxisKm, periodDays }]) => [
            id,
            { frame, epoch, semiMajorAxisKm, periodDays },
          ]
        )
      ),
    },
  };
}

// ── NASA Science : les pages de corps ────────────────────────────────────────────

const NASA_BODY_TARGET = JSON.parse(
  readFileSync(new URL('./fact-source-targets.json', import.meta.url), 'utf8')
).nasaScienceBodies;

/**
 * Température de surface des corps dont une page de la NASA en publie une.
 *
 * Aucune table d'agence ne publie de température pour un satellite ou pour un objet
 * transneptunien : ce qui existe est une PHRASE, dans la page que la NASA consacre au corps.
 * On la relève telle quelle, avec son ancre déclarée à côté du script, et on en extrait les
 * valeurs en degrés Celsius — celles que la page met entre parenthèses derrière ses degrés
 * Fahrenheit.
 *
 * UNE valeur veut dire une moyenne, et la fiche du corps l'affiche. PLUSIEURS veut dire une
 * plage, jamais une moyenne : la fiche écrit alors une raison, qui doit citer ces mêmes
 * nombres. C'est ce que fait déjà Io, dont la NASA publie une plage et pas une moyenne.
 *
 * Une ancre qui ne retrouve rien fait ÉCHOUER le relevé : une page réécrite ne doit pas
 * produire un relevé silencieusement vide, et surtout pas laisser une valeur affichée sans
 * plus rien derrière elle.
 */
async function nasaScienceBodies() {
  const out = {};
  for (const [body, target] of Object.entries(NASA_BODY_TARGET.bodies)) {
    const url = `https://science.nasa.gov/${target.path}/`;
    const response = await get(url);
    const text = htmlLines(response.text).join(' ');
    const sentence = text
      .split(/(?<=[.!?]) /)
      .find((part) => part.includes(target.anchor));
    if (!sentence)
      throw new Error(
        `NASA Science : « ${target.anchor} » introuvable sur ${url}`
      );
    const celsius = [
      ...sentence.matchAll(/(minus |-|−)?(\d+(?:\.\d+)?) degrees Celsius/g),
    ].map((m) => (m[1] ? -number(m[2]) : number(m[2])));
    if (celsius.length === 0)
      throw new Error(
        `NASA Science : aucune valeur Celsius dans « ${sentence} »`
      );
    out[body] = {
      url,
      retrieved: response.retrieved,
      sentence: sentence.trim(),
      celsius,
    };
  }
  return out;
}

// ── NASA NAIF : le modèle de rotation de l'UAI ─────────────────────────────────

const NAIF_TARGET = JSON.parse(
  readFileSync(new URL('./fact-source-targets.json', import.meta.url), 'utf8')
).naifRotation;

/**
 * La rotation que DAMIT publie avec un modèle de forme, dans le repère de CE modèle (`naifRotation.damit` des cibles). Le fichier joint
 * est recopié tel quel, après deux contrôles : la page du modèle nomme bien cet astéroïde, et l'autre fichier du même modèle
 * (pôle écliptique, période, instant de phase nulle) décrit la même orientation, aux arrondis de la période près.
 */
async function damitRotation() {
  const { url, bodies } = NAIF_TARGET.damit;
  const cells = async (path) =>
    (await get(url + path)).text.trim().split(/\s+/).map(Number);
  const D = Math.PI / 180;
  const out = {};
  for (const [body, { naifId, model, expect, iau }] of Object.entries(bodies)) {
    const page = (await get(`${url}asteroid_models/view/${model}`)).text;
    if (!collapse(page).includes(`Model ${model} - ${expect}`))
      throw new Error(`DAMIT : le modèle ${model} n'est pas ${expect}`);
    // La taille que l'auteur du modèle a mesurée avec lui, et l'albédo qui va avec quand la page en donne un. Une forme sans échelle
    // (« Calibrated Size 0 (No) ») n'a pas de taille : `null`.
    const quoted = page.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');
    const measured = (label) => {
      const cell = new RegExp(`${label} ([\\d.]+) σ ${label} ([\\d.]+)`).exec(
        quoted
      );
      return cell && { value: Number(cell[1]), sigma: Number(cell[2]) };
    };
    const calibrated = quoted.includes('Calibrated Size 1 (Yes)');
    const [lambda, beta, hours, zero, phase] = await cells(
      `generated_files/open/AsteroidModel/${model}/spin.txt`
    );
    // Géographos n'a pas de fichier de l'UAI : sa rotation se calcule plus bas depuis l'autre fichier, avec l'accélération de la page.
    const file = iau ? await cells(iau) : null;
    const yorp = Number(/YORP ([\d.e-]+)/.exec(quoted)?.[1] ?? 0);
    if (file && yorp)
      throw new Error(
        `DAMIT : ${body} accélère, son fichier UAI ne le dit pas`
      );
    // Rz(λ)·Ry(90° − β), puis l'écliptique ramenée à l'équateur : les axes Z et X du modèle à la phase nulle.
    const eps = (84381.448 / 3600) * D;
    const equatorial = (longitude, latitude) => {
      const [x, y, z] = [
        Math.cos(latitude * D) * Math.cos(longitude * D),
        Math.cos(latitude * D) * Math.sin(longitude * D),
        Math.sin(latitude * D),
      ];
      return [
        x,
        y * Math.cos(eps) - z * Math.sin(eps),
        y * Math.sin(eps) + z * Math.cos(eps),
      ];
    };
    const dot = (a, b) => a.reduce((sum, v, k) => sum + v * b[k], 0);
    const pole = equatorial(lambda, beta);
    const meridian = equatorial(lambda, beta - 90);
    const poleRa = Math.atan2(pole[1], pole[0]);
    const node = [-Math.sin(poleRa), Math.cos(poleRa), 0];
    const ahead = [
      pole[1] * node[2] - pole[2] * node[1],
      pole[2] * node[0] - pole[0] * node[2],
      pole[0] * node[1] - pole[1] * node[0],
    ];
    const days = 2451545 - zero;
    const faster = yorp / D;
    const turned =
      (360 * 24 * days) / hours + (faster * days * days) / 2 + phase;
    const expected =
      Math.atan2(dot(ahead, meridian), dot(node, meridian)) / D + turned;
    const [ra, dec, rate, epoch, pm] = file ?? [
      ...[poleRa, Math.asin(pole[2])].map((angle) =>
        Number((angle / D).toFixed(4))
      ),
      Number(((360 * 24) / hours + faster * days).toFixed(8)),
      2451545,
      Number((((expected % 360) + 360) % 360).toFixed(4)),
    ];
    if (epoch !== 2451545 || ![ra, dec, rate, pm, phase].every(Number.isFinite))
      throw new Error(`DAMIT : rotation de ${body} illisible`);
    const off = Math.abs(((((expected - pm) % 360) + 540) % 360) - 180);
    // La période est écrite à un demi-dernier chiffre près, et cet écart s'accumule tour après tour.
    const digits = String(hours).split('.')[1]?.length ?? 0;
    const allowed = 1.5 + Math.abs((turned / hours) * 0.5 * 10 ** -digits);
    const given = [
      Math.cos(dec * D) * Math.cos(ra * D),
      Math.cos(dec * D) * Math.sin(ra * D),
      Math.sin(dec * D),
    ];
    if (off > allowed || dot(pole, given) < Math.cos(D))
      throw new Error(
        `DAMIT : les deux fichiers de ${body} se contredisent (${off.toFixed(1)}° de méridien)`
      );
    out[body] = {
      naifId,
      system: null,
      damitModel: model,
      rotation: {
        poleRaDeg: [ra],
        poleDecDeg: [dec],
        nutPrecRa: null,
        nutPrecDec: null,
        nutPrecPm: null,
        pmDeg: pm,
        pmRateDegPerDay: rate,
        pmQuadDegPerDay2: faster / 2,
      },
      radiiKm: null,
      damitDiameterKm: calibrated ? measured('D') : null,
      damitAlbedo: measured('p V'),
    };
  }
  return out;
}

/**
 * Coefficients de rotation publiés par le noyau PCK générique de NAIF, qui est la forme lisible
 * par une machine du rapport du groupe de travail de l'UAI sur les éléments de rotation. On
 * relève les COEFFICIENTS, jamais un pôle calculé : le pôle dépend de l'instant, et c'est
 * `core/iauPole.ts` qui l'évalue, une seule fois, pour la fiche comme pour le test.
 *
 * Deux précautions que ce relevé prend, et qui ont chacune leur raison :
 *
 *   1. le code NAIF de chaque corps est confronté à la table « Body Numbers and Names » du noyau
 *      lui-même. Un code faux désigne un AUTRE corps sans rien dire, exactement comme le « ; » de
 *      trop côté Horizons faisait répondre l'astéroïde 699 Hela pour Saturne ;
 *   2. les arguments trigonométriques d'un système sont relevés LIGNE PAR LIGNE, chaque ligne
 *      étant un argument avec ses propres coefficients. Les mettre à plat obligerait à deviner
 *      leur degré, et ce degré n'est pas le même partout : ceux du système de Mars sont
 *      quadratiques, tous les autres linéaires.
 *
 * Un corps demandé dont le noyau ne publie aucun pôle est relevé avec `rotation: null`. Cette
 * absence n'est pas un trou du relevé : c'est elle que la fiche d'Hypérion, de Néréide et des
 * quatre petites lunes de Pluton cite comme raison de ne pas publier d'obliquité.
 */
const MEASURED_SPIN = JSON.parse(
  readFileSync(new URL('./measured-spin.json', import.meta.url), 'utf8')
);
async function naifRotation() {
  const response = await get(NAIF_TARGET.url);
  const text = response.text;
  // La table des codes du noyau, ISOLÉE : chercher « Nix » dans le fichier entier trouverait
  // de la prose, et la question posée ici est « ce code est-il celui de ce corps, dans la table
  // que le noyau publie ».
  const from = text.indexOf('Body Numbers and Names');
  const to = text.indexOf('Orientation Constants for the Sun and Planets');
  if (from < 0 || to <= from)
    throw new Error('noyau PCK : table des codes introuvable');
  const flat = ` ${text.slice(from, to).replace(/\s+/g, ' ')} `;
  const dated = text.match(/By:\s*(.+?)\s*\n/)?.[1];
  if (!dated) throw new Error('noyau PCK : ligne « By: » introuvable');
  const dataOf = (kernel) => {
    const blocks = [...kernel.matchAll(/\\begindata([\s\S]*?)\\begintext/g)];
    if (blocks.length === 0)
      throw new Error('noyau PCK : aucun bloc de données');
    return blocks.map((m) => m[1]).join(String.fromCharCode(10));
  };
  // `kernelUrl` : le noyau d'une MISSION, pour un corps que le noyau générique ne connaît pas (Donaldjohanson, Lucy) ou dont le modèle
  // de forme suit un autre repère (Itokawa, Šteins) : ses valeurs remplacent alors celles du noyau générique. Son titre nomme le
  // corps ; il tient lieu de la table des codes. `namedBy` : la phrase qui lie le corps à son code, quand ce n'est pas celle de NAIF.
  const missionTexts = {};
  for (const [body, target] of Object.entries(NAIF_TARGET.bodies)) {
    if (!target.kernelUrl) continue;
    const mission = (await get(target.kernelUrl)).text;
    if (
      !mission.includes(target.expect) ||
      !collapse(mission).includes(
        target.namedBy ??
          `for ${target.expect.split(' ').pop()} is ${target.id}.`
      ) ||
      !dataOf(mission).includes(`BODY${target.id}_POLE_RA`)
    )
      throw new Error(`noyau de mission : « ${target.expect} » introuvable`);
    missionTexts[body] = mission;
  }
  // D'un noyau de mission on ne prend QUE le corps visé : celui de New Horizons redéfinit aussi Pluton et Charon, dont les cartes
  // livrées suivent le noyau générique.
  const data = [
    dataOf(text),
    ...Object.entries(missionTexts).map(([body, mission]) => {
      const { id } = NAIF_TARGET.bodies[body];
      return [
        ...dataOf(mission).matchAll(
          new RegExp(`BODY${id}_[A-Z_]+\\s*=\\s*(?:\\([^)]*\\)|[^\\s(]+)`, 'g')
        ),
      ]
        .map((m) => m[0])
        .join(String.fromCharCode(10));
    }),
  ].join(String.fromCharCode(10));
  // La virgule sépare aussi, dans un noyau (celui de DART) : un vide compte pour rien.
  const numbers = (raw) =>
    raw
      .trim()
      .split(/[\s,]+/)
      .filter(Boolean)
      .map((cell) => {
        // Le noyau écrit les petits exposants à la mode Fortran : « -1.4D-12 ».
        const value = Number(cell.replace(/[dD]/, 'e'));
        if (!Number.isFinite(value))
          throw new Error(`noyau PCK : nombre illisible « ${cell} »`);
        return value;
      });
  const scalars = {};
  const angles = {};
  for (const m of data.matchAll(/(BODY\d+_[A-Z_]+)\s*=\s*\(([^)]*)\)/g)) {
    scalars[m[1]] = numbers(m[2]);
    if (m[1].endsWith('NUT_PREC_ANGLES')) {
      const rows = m[2]
        .split(String.fromCharCode(10))
        .map((line) => line.trim())
        .filter(Boolean)
        .map(numbers);
      const widths = new Set(rows.map((row) => row.length));
      if (widths.size !== 1)
        throw new Error(
          `noyau PCK : ${m[1]} mélange des arguments de degrés différents`
        );
      angles[m[1]] = rows;
    }
  }
  const systems = {};
  const bodies = {};
  for (const [body, target] of Object.entries(NAIF_TARGET.bodies)) {
    const named =
      body in missionTexts || flat.includes(` ${target.id} ${target.expect} `);
    const pole = scalars[`BODY${target.id}_POLE_RA`];
    // Un corps que le noyau ne mentionne nulle part n'a pas de nom à confronter : les quatre
    // petites lunes de Pluton en sont. Mais un nom présent sous un AUTRE code est une erreur de
    // cible, et c'est exactement ce que ce second membre attrape.
    if (!named && (pole || flat.includes(` ${target.expect} `)))
      throw new Error(
        `noyau PCK : le code ${target.id} n'est pas « ${target.expect} » dans la table du noyau`
      );
    // Les trois rayons de l'ellipsoïde publié (a, b, c en km : a vers le méridien origine, c
    // le long du pôle), ou `null` quand le noyau n'en publie pas pour ce corps. Lus comme les
    // coefficients, jamais recopiés : ils dessinent le globe (ligne 45.3).
    const radii = scalars[`BODY${target.id}_RADII`] ?? null;
    if (radii !== null && (radii.length !== 3 || radii.some((r) => !(r > 0))))
      throw new Error(`noyau PCK : rayons illisibles pour ${body}`);
    // `rotationOnly` : la raison pour laquelle ces rayons-là ne dessinent pas le corps.
    const radiiKm = target.rotationOnly ? null : radii;
    if (!pole) {
      bodies[body] = {
        naifId: target.id,
        system: target.system,
        rotation: null,
        radiiKm,
      };
      continue;
    }
    const pm = scalars[`BODY${target.id}_PM`];
    if (!pm)
      throw new Error(`noyau PCK : ${body} a un pôle mais pas de méridien`);
    // Un noyau peut dater ses constantes d'une autre époque que J2000 (Tempel 1 : le survol de Stardust) : W y est ramené.
    const epoch = data.match(
      new RegExp(`BODY${target.id}_CONSTANTS_JED_EPOCH\\s*=\\s*([\\d.]+)`)
    );
    const pmAtJ2000 = epoch
      ? (((pm[0] - pm[1] * (Number(epoch[1]) - 2451545)) % 360) + 360) % 360
      : pm[0];
    if (epoch && pm[2])
      throw new Error(`noyau PCK : ${body}, époque propre et terme en t²`);
    // Un noyau que son dégazage accélère : la dérive mesurée (`pnpm pose:spice spin`) se compte sur CE mouvement uniforme.
    const measured = MEASURED_SPIN[body];
    const spinning = measured?.uniform;
    if (
      measured &&
      (spinning.poleRaDeg !== pole[0] ||
        spinning.poleDecDeg !== scalars[`BODY${target.id}_POLE_DEC`][0] ||
        spinning.pmDeg !== pm[0] ||
        spinning.pmRateDegPerDay !== pm[1])
    )
      throw new Error(`${body} : la dérive ne part pas du modèle du noyau`);
    const nutation = (name) =>
      target.withoutNutation
        ? null
        : (scalars[`BODY${target.id}_NUT_PREC_${name}`] ?? null);
    const key = `BODY${target.system}_NUT_PREC_ANGLES`;
    if (target.system !== null && angles[key])
      systems[target.system] = angles[key];
    bodies[body] = {
      naifId: target.id,
      system: target.system,
      ...(target.kernelUrl && { kernel: target.kernelUrl.split('/').pop() }),
      rotation: {
        poleRaDeg: pole,
        poleDecDeg: scalars[`BODY${target.id}_POLE_DEC`],
        nutPrecRa: nutation('RA'),
        nutPrecDec: nutation('DEC'),
        nutPrecPm: nutation('PM'),
        pmDeg: pmAtJ2000,
        pmRateDegPerDay: pm[1],
        pmQuadDegPerDay2: pm[2] ?? 0,
        ...(measured && { pmDrift: measured.knots }),
      },
      radiiKm,
    };
  }
  Object.assign(bodies, await damitRotation());
  // Un modèle de forme du radar (Moshup) : l'axe et la période d'un article, un méridien arbitraire, que l'article ne donne pas.
  for (const [body, { naifId, article }] of Object.entries(
    NAIF_TARGET.articleSpins.bodies
  )) {
    const spin = ARTICLES[article].spinOf.find((entry) => entry.body === body);
    const pole = orbitPole({
      inclinationDeg: 90 - spin.eclipticLatitude,
      ascendingNodeDeg: spin.eclipticLongitude + 90,
    });
    bodies[body] = {
      naifId,
      system: null,
      article,
      rotation: {
        poleRaDeg: [pole.poleRaDeg],
        poleDecDeg: [pole.poleDecDeg],
        nutPrecRa: null,
        nutPrecDec: null,
        nutPrecPm: null,
        pmDeg: 0,
        pmRateDegPerDay: Number(((360 * 24) / spin.periodHours).toFixed(8)),
        pmQuadDegPerDay2: 0,
      },
      radiiKm: null,
    };
  }
  return {
    url: NAIF_TARGET.url,
    retrieved: response.retrieved,
    kernel: NAIF_TARGET.kernel,
    dated,
    systems,
    bodies,
  };
}

// ── NASA NAIF : la gravité des planètes dans l'éphéméride de leurs lunes ─────────────────────

/**
 * Le modèle de gravité écrit dans le commentaire d'un noyau SPK de satellites (`satelliteEphemerides` des cibles) : la table des GM
 * et le bloc « Additional Constants », tels que l'intégrateur du JPL les imprime. C'est le modèle qui a PRODUIT les états que nos
 * fichiers portent, d'où son emploi entre deux échantillons (`pnpm ephemeris:oblateness`).
 *
 * Un même commentaire porte plusieurs blocs : une fois par tranche de dates fusionnée, et parfois une autre solution pour d'autres
 * lunes. Le bon est celui de la planète ET de toutes nos lunes ; s'il y en a deux qui se contredisent, le relevé échoue.
 */
async function satelliteEphemerides() {
  const target = JSON.parse(
    readFileSync(new URL('./fact-source-targets.json', import.meta.url), 'utf8')
  ).satelliteEphemerides;
  const bodies = {};
  for (const [planet, { id, file, moons }] of Object.entries(target.bodies)) {
    const url = `${target.url}${file}`;
    const { text, retrieved } = await get(url);
    const models = new Map();
    for (const [, solution, block] of text.matchAll(
      /Satellite Ephemeris: (\S+)((?:(?!Satellite Ephemeris:)[\s\S])*?)Planet pole units/g
    )) {
      const { [id]: gmKm3S2, ...moonGmKm3S2 } = Object.fromEntries(
        [...block.matchAll(/^ +[A-Z]\S+ +(\d{3}) +(\d\.\d+E[+-]\d+)/gm)].map(
          (row) => [row[1], Number(row[2])]
        )
      );
      if (gmKm3S2 === undefined || moons.some((m) => !(m in moonGmKm3S2)))
        continue;
      const constant = (name) => {
        const found = block.match(
          new RegExp(`\\s${name}\\s+(-?\\d\\.\\d+E[+-]\\d+)`)
        );
        return found ? Number(found[1]) : 0;
      };
      const zonal = (degree) => constant(`J${String(id)[0]}0${degree}`);
      const model = {
        solution,
        gmKm3S2,
        radiusKm: constant('RADIUS'),
        j2: zonal(2),
        j4: zonal(4),
        moonGmKm3S2,
      };
      models.set(JSON.stringify(model), model);
    }
    const [model] = models.values();
    if (models.size !== 1 || !(model.gmKm3S2 > 0) || !(model.radiusKm > 0))
      throw new Error(
        `${file} : ${models.size} modèles de gravité pour ${planet}`
      );
    bodies[planet] = { url, retrieved, naifId: id, ...model };
  }
  return { bodies };
}

// ── NASA Science : nombre de lunes daté ──────────────────────────────────────────────────────

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
async function nasaMoonCounts() {
  const out = {};
  for (const planet of ['jupiter', 'saturn', 'uranus', 'neptune', 'mars']) {
    const url = `https://science.nasa.gov/${planet}/moons/`;
    const response = await get(url);
    const text = htmlLines(response.text).join(' ');
    const words = { two: 2 };
    // La page répète le chiffre dans ses métadonnées, qui peuvent être en retard sur le corps
    // du texte (Saturne : « 274 » dans la description, « 293 … as of August 2026 » dans la
    // page). La phrase DATÉE fait foi ; sans date, toutes les occurrences doivent concorder.
    //
    // Le qualificatif entre le nombre et « moons » est LIBRE, jusqu'à trois mots : la page
    // d'Uranus est passée de « 29 known moons » à « 29 officially recognized moons » le
    // 2026-09-22, et une alternation fermée (« known | confirmed ») a fait échouer le relevé.
    // C'est ce qu'on veut d'une page de prose : elle bouge, et l'échec le dit.
    const matches = [
      ...text.matchAll(
        /has (\d+|two) (?:[a-z]+ ){0,3}moons(?:[^.]*?as of (\w+) (\d{4}))?/gi
      ),
    ];
    const match = matches.find((m) => m[2]) ?? matches[0];
    if (!match) throw new Error(`nombre de lunes introuvable : ${url}`);
    if (!match[2] && new Set(matches.map((m) => m[1])).size > 1)
      throw new Error(`nombres de lunes contradictoires sans date : ${url}`);
    const count = words[match[1]] ?? number(match[1]);
    const month = match[2] ? MONTHS.indexOf(match[2]) + 1 : 0;
    out[planet] = {
      url,
      retrieved: response.retrieved,
      moonCount: count,
      asOf: month ? `${match[3]}-${String(month).padStart(2, '0')}` : null,
      sentence: match[0],
    };
  }
  return out;
}

// ── JPL SBDB : petits corps ──────────────────────────────────────────────────────────────────

// DONNÉE, pas du code : la liste vit dans `fact-source-targets.json`, à côté de ce
// script. Ajouter un corps au catalogue n'exige plus de toucher ce fichier.
const SBDB_TARGET = JSON.parse(
  readFileSync(new URL('./fact-source-targets.json', import.meta.url), 'utf8')
).sbdb;

async function sbdb() {
  const out = {};
  for (const [body, sstr] of Object.entries(SBDB_TARGET)) {
    const url = `https://ssd-api.jpl.nasa.gov/sbdb.api?sstr=${encodeURIComponent(sstr)}&phys-par=1&sat=1`;
    const response = await get(url);
    const json = JSON.parse(response.text);
    if (!json.object) throw new Error(`SBDB : ${sstr} introuvable`);
    const par = (name) => {
      const p = (json.phys_par ?? []).find((x) => x.name === name);
      if (!p) return null;
      return {
        value: p.value,
        sigma: p.sigma ?? null,
        ref: p.ref ?? null,
        notes: p.notes ?? null,
        // CE QUE LA BASE DIT DE SA PROPRE GRANDEUR (2026-10-03) : « body rotation period
        // (synodic) » pour `rot_per`. La fiche lit la nature d'une valeur ici, jamais dans un
        // souvenir : son libellé disait « rotation sidérale » pour quinze petits corps.
        desc: p.desc ?? null,
      };
    };
    // Sigma asymétrique SBDB (« -1/+4 ») : conservée telle quelle, la déparer mentirait.
    const numeric = (p) =>
      p && {
        ...p,
        value: number(p.value),
        sigma:
          p.sigma &&
          (Number.isFinite(Number(String(p.sigma).replace(/,/g, '')))
            ? Number(String(p.sigma).replace(/,/g, ''))
            : String(p.sigma)),
      };
    const pole = par('pole');
    out[body] = {
      url: `https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${encodeURIComponent(sstr)}`,
      retrieved: response.retrieved,
      fullname: json.object.fullname,
      diameterKm: numeric(par('diameter')),
      gmKm3s2: numeric(par('GM')),
      // La DENSITÉ, que la base publie parfois sans GM (Didymos, 2026-10-04) : avec le
      // diamètre de la même référence, elle donne une masse que la fiche refusait faute de GM.
      densityGcm3: numeric(par('density')),
      rotationHours: numeric(par('rot_per')),
      // L'ALBÉDO GÉOMÉTRIQUE (2026-10-07), que la luminosité affichée d'une surface suit.
      albedo: numeric(par('albedo')),
      // DEUX ÉCRITURES du même pôle (RA/Dec équatoriales J2000) : « 51.8/+10.8 » (Lutetia) et
      // « 78, -71 degrees » (Didymos). Découper sur « / » seul rendait `NaN` pour la seconde,
      // sans un mot. Que ce soient bien RA et Dec a été VÉRIFIÉ : le pôle écliptique publié par
      // la source citée pour Didymos (Naidu et al. 2020, λ 310°, β −84°) se convertit en RA 78,2°,
      // Dec −70,8° (2026-10-04). Une valeur qui ne donne pas deux nombres fait échouer.
      pole: pole && {
        ...pole,
        value: (() => {
          const parts = pole.value
            .replace(/degrees?/i, '')
            .split(/[/,]/)
            .map((s) => Number(s.trim()));
          if (parts.length !== 2 || !parts.every(Number.isFinite))
            throw new Error(`SBDB ${sstr} : pôle illisible « ${pole.value} »`);
          return parts;
        })(),
      },
      confirmedSatellites: (json.sat ?? []).filter((s) => s.confirmed === 'Y')
        .length,
      // TOUT ce que la base publie de physique sur ce corps, par son nom. Une douzaine de
      // fiches disent « la SBDB ne publie pas de température » ou « pas de pôle » : cette
      // liste est ce contre quoi ces phrases sont vérifiées.
      physicalParameterNames: (json.phys_par ?? []).map((x) => x.name).sort(),
    };
  }
  return out;
}

// ── Articles : les phrases citées doivent figurer dans la source ─────────────────────────────

/**
 * Chaque valeur tirée d'un article est citée MOT POUR MOT ici, puis cherchée dans le texte
 * publié (résumé arXiv, page Nature, ou tableau du PDF quand le résumé ne donne pas le
 * chiffre). `factProvenance.test.ts` relie ensuite la valeur du catalogue à cette citation :
 * la transcription du chiffre reste humaine, mais le texte qu'elle transcrit est vérifié.
 */
const ARTICLES = {
  // LE RAYON DE HARTLEY 2 (2026-12-03) : la fiche du jeu de données PDS du modèle à plaques (Farnham et Thomas,
  // 2013, d'après Thomas et al. 2013, Icarus 222) donne le rayon de la sphère de même volume, que le catalogue
  // lit désormais à la place du diamètre SBDB (Lamy et al. 2004, 1,6 km).
  'farnham-thomas-2013-hartley2': {
    url: 'https://pds.nasa.gov/ds-view/pds/viewProfile.jsp?dsid=DIF-C-HRIV%2FMRI-5-HARTLEY2-SHAPE-V1.0',
    quotes: ['Radius of eq. volume sphere: 0.58 +/- 0.018 km'],
  },
  // LES PETITS MONDES CÉLÈBRES, SECOND LOT (2026-12-30) : ce que la SBDB ne publie pas d'eux.
  'hanus-2020-interamnia': {
    arxivPdf: '1911.13049v2',
    quotes: ['estimate of its mass (3.79 ± 1.28) × 1019 kg'],
  },
  'carry-2019-daphne': {
    arxivPdf: '1901.01890v1',
    quotes: [
      'P (day) 1.137 446 ± 0.000 009',
      'M (×1018 kg) 6.10',
      'and 463.5 ± 22.8',
      '187 ± 21.5 km, we derive a diameter of 2.4',
    ],
  },
  // L'orbite de Squannit donne l'axe de Moshup, que l'article dit commun aux deux ; la seconde version imprime ses décimales dans une
  // police que l'extraction perd.
  'scheirich-2019-moshup': {
    arxivPdf: '1912.06456v1',
    quotes: [
      'pV 0.162 ± 0.034',
      'P1 (h) 2.7645 ± 0.0003',
      '(329.6, -62.3) ± (12 × 4)',
      'Porb (h) 17.45763 ± 0.00004',
      'a (km) 2.548 ± 0.015',
    ],
    albedoOf: [{ body: 'moshup', value: 0.162, quote: 'pV 0.162 ± 0.034' }],
    spinOf: [
      {
        body: 'moshup',
        eclipticLongitude: 329.6,
        eclipticLatitude: -62.3,
        periodHours: 2.7645,
      },
    ],
  },
  // LES COMÈTES CÉLÈBRES ET LES MONDES À VISITER (2026-12-31) : ce que la SBDB ne publie pas d’eux.
  'liu-2025-tsuchinshan-atlas': {
    arxiv: '2507.12756v1',
    quotes: [
      'we estimated the upper limit of the nucleus radius to be $\\sim\\!5.9\\pm0.2$ km, assuming a geometric albedo of 0.04',
    ],
  },
  'sekanina-kracht-2015-ison': {
    arxivPdf: '1404.5968v6',
    quotes: ['was 1.0 ± 0.07 km,7 which of course is still an upper limit'],
  },
  'hui-li-2018-siding-spring': {
    arxivPdf: '1807.07993',
    quotes: ['0.5 km as the nucleus size of C/2013 A1'],
  },
  'li-2016-siding-spring': {
    arxiv: '1601.03709v1',
    quotes: [
      'determined from the periodic brightness variation in the coma to be 8.00$\\pm$0.08 hours',
    ],
  },
  'okoth-2026-mcnaught': {
    arxivPdf: '2603.00389v1',
    quotes: ['rotation period of 11.8 ± 0.5 h'],
  },
  'sekanina-chodas-2012-lovejoy': {
    arxivPdf: '1205.5839v1',
    quotes: ['as large as 150-200 meters in diameter'],
  },
  'ye-2020-pons-brooks': {
    arxiv: '2007.01368v1',
    quotes: [
      'We derive a nucleus radius of $17\\pm6$ km from the nucleus photometry, though this number is likely an overestimation',
    ],
  },
  'jewitt-2018-311p': {
    arxivPdf: '1804.05897v1',
    quotes: ['circle with radius 190±30 m'],
  },
  'moskovitz-2020-duende': {
    arxivPdf: '1911.00609v1',
    quotes: [
      'ellipsoid 20 meters along its short axes and 40 meters along its major axis',
    ],
  },
  // ISO (2026-12-31) : ni le NSSDCA ni l'en-tête d'Horizons ne donnent sa date de lancement, l'ESA si.
  'esa-iso': {
    url: 'https://www.esa.int/Science_Exploration/Space_Science/ISO_overview',
    quotes: [
      'ISO was launched by an Ariane 44P launcher',
      'spaceport in Kourou, French Guiana, on 17 November 1995',
    ],
  },
  'cneos-2008-tc3': {
    url: 'https://cneos.jpl.nasa.gov/news/2008tc3.html',
    quotes: ['it was estimated to be in the range of 2-5 meters in diameter'],
  },
  'sheppard-2018-chiminigagua': {
    arxiv: '1809.02184v1',
    quotes: [
      'The geometric albedo of 2013 FY27 was found to be 0.17 -0.030+0.045',
      'giving an effective diameter of D = 765 +80-85 km',
    ],
    albedoOf: [
      {
        body: 'chiminigagua',
        value: 0.17,
        quote:
          'The geometric albedo of 2013 FY27 was found to be 0.17 -0.030+0.045',
      },
    ],
  },
  'pal-2012-dziewanna': {
    arxiv: '1204.0899v1',
    quotes: [
      'The derived diameter of Sedna and 2010 EK139 are 995 +/- 80 km and 470 +35/-10 km',
      'the respective geometric albedos are pV 0.32 +/- 0.06 and 0.25 +0.02/-0.05',
    ],
    albedoOf: [
      {
        body: 'dziewanna',
        value: 0.25,
        quote:
          'the respective geometric albedos are pV 0.32 +/- 0.06 and 0.25 +0.02/-0.05',
      },
    ],
  },
  'nssdca-shoemaker-levy-9': {
    url: 'https://nssdc.gsfc.nasa.gov/planetary/comet.html',
    quotes: ['fragments with diameters estimated at up to 2 kilometers'],
  },
  'rivkin-2025-yr4': {
    pdf: 'https://ntrs.nasa.gov/api/citations/20250003212/downloads/RNAAS_YR4_submitted_28mar25.pdf',
    quotes: [
      'observe 2024 YR4 and find a diameter of 60± 7 m',
      "2024 YR4's spin period is 19.46 minutes",
    ],
  },
  'dewit-2026-yr4': {
    arxivPdf: '2605.20498v1',
    quotes: ['a predicted miss distance of 22 900 ± 800 km'],
  },
  'nasa-neowise': {
    url: 'https://science.nasa.gov/earth/earth-observatory/on-this-day-in-2020-comet-neowise-151536/',
    quotes: ['roughly 5 kilometers (3 miles) in diameter'],
  },
  'rommel-2023-mani': {
    arxivPdf: '2308.08062v2',
    quotes: [
      "2002 MS4's geometric albedo of pV = 0.1 ± 0.025",
      'a projected area-equivalent diameter of 796 ± 24 km',
      'with an extension of 322 ± 39 km and 45.1 ± 1.5 km deep',
    ],
    albedoOf: [
      {
        body: 'mani',
        value: 0.1,
        quote: "2002 MS4's geometric albedo of pV = 0.1 ± 0.025",
      },
    ],
  },
  'dias-oliveira-2017-achlys': {
    arxivPdf: '1705.10895v1',
    quotes: [
      'the equivalent radius of the body, Req = 386 ± 6 km',
      'albedo of pV = 0.097 ± 0.009',
    ],
    albedoOf: [
      { body: 'achlys', value: 0.097, quote: 'albedo of pV = 0.097 ± 0.009' },
    ],
  },
  'santos-sanz-2022-huya': {
    arxivPdf: '2205.12882v3',
    quotes: [
      'the projected area-equivalent diameter is of 411.0 ± 7.3 km',
      'a geometric albedo of pV = 0.079 ± 0.004 for Huya',
      'Lomb-Scargle periodogram is 6.725 ± 0.006 h',
    ],
    albedoOf: [
      {
        body: 'huya',
        value: 0.079,
        quote: 'a geometric albedo of pV = 0.079 ± 0.004 for Huya',
      },
    ],
  },
  'rommel-2025-huya': {
    arxivPdf: '2501.09739v1',
    quotes: [
      'a 45.2-1.5 +1.6 44.9',
      'e 1898-21 +22 1895',
      'with a minimum diameter of D = 165 km',
      'of 406 ± 16 km and 213 ± 30 km, respectively',
      '3.46293-0.00001 +0.00001',
    ],
  },
  'vilenius-2012-chaos': {
    arxivPdf: '1204.0697v1',
    quotes: ['19521 Chaos 600+140 -130 0.050+0.030 -0.016'],
    albedoOf: [
      {
        body: 'chaos',
        value: 0.05,
        quote: '19521 Chaos 600+140 -130 0.050+0.030 -0.016',
      },
    ],
  },
  'buie-2020-leleakuhonua': {
    arxivPdf: '2011.03889v1',
    quotes: [
      'the radius is r = 110-10 +14 km corresponding to a geometric albedo pV = 0.21-0.05 +0.03',
    ],
    albedoOf: [
      {
        body: 'leleakuhonua',
        value: 0.21,
        quote:
          'the radius is r = 110-10 +14 km corresponding to a geometric albedo pV = 0.21-0.05 +0.03',
      },
    ],
  },
  'grundy-2019-gkunhomdima': {
    pdf: 'https://ntrs.nasa.gov/api/citations/20210012935/downloads/21-52.pdf',
    flow: true,
    quotes: [
      'of 632 ± 34 km, corresponding to a sphere with the volume of',
      'We find a system mass of (1.361 ± 0.033) × 1020 kg',
      'smaller, or 142 ± 8 km',
      '11.31473 ± 0.00016',
      '6035 ± 48',
    ],
  },
  // LES PETITS MONDES CÉLÈBRES ET LEURS LUNES (2026-12-29). Chariklo et Chiron ont des anneaux, vus quand ils cachent une étoile : l'axe
  // publié est celui des anneaux. Le sens de la rotation et la face montrée ne sont pas publiés.
  'morgado-2021-chariklo': {
    arxivPdf: '2107.07904v1',
    quotes: [
      'semi-axes of 143.8+1.4 -1.5, 135.2+1.4 -2.8 and 99.1+5.4 -2.7 km',
      'volume equivalent radius of 124.8+3.0 -2.3',
      'Pole orientation (RA) 151.03 ± 0.14 deg',
      'Pole orientation (Dec) +41.81 ± 0.07 deg',
      'r (km) 385.9 (0.4) 399.8 (0.6)',
      'with a mean value of 6.5 km',
      '387.081 (0.573) 6.035 (0.557) 0.300 (0.028) 1.811 (0.352)',
      'we obtain a mean value 0.117 ± 0.08 km',
      "Chariklo's rotational period is known and equals 7.004 ± 0.036 (Fornasier et al. 2014)",
      "Chariklo's geometric albedo (pV ) as 3.7% and the ring reflectivity (I/F) as 4.9% (Leiva et al. 2017)",
    ],
    albedoOf: [
      {
        body: 'chariklo',
        value: 0.037,
        quote:
          "Chariklo's geometric albedo (pV ) as 3.7% and the ring reflectivity (I/F) as 4.9% (Leiva et al. 2017)",
      },
    ],
    shapeOf: [
      {
        body: 'chariklo',
        radiiKm: [143.8, 135.2, 99.1],
        ringed: { poleRaDeg: 151.03, poleDecDeg: 41.81 },
        periodHours: 7.004,
        seenAt: '2017-07-23',
      },
    ],
    ringOf: [
      {
        body: 'chariklo',
        name: 'C1R',
        radiusKm: 385.9,
        widthKm: [6.5],
        opacity: 0.3,
      },
      {
        body: 'chariklo',
        name: 'C2R',
        radiusKm: 399.8,
        equivalentWidthKm: 0.117,
      },
    ],
  },
  'braga-ribas-2023-chiron': {
    arxivPdf: '2308.10042v1',
    quotes: [
      'a semi-axis of a = 126 ± 22 km, b = 109 ± 19 km, and c = 68 ± 13 km, implying in a volume-equivalent radius of Rvol= 98 ± 17 km',
      "to calculate Chiron's geometric albedo to be pV = 0.076 ±",
      'synodic rotation period of P = 5.917813 ± 0.000007 h',
    ],
    albedoOf: [
      {
        body: 'chiron',
        value: 0.076,
        quote: "to calculate Chiron's geometric albedo to be pV = 0.076 ±",
      },
    ],
    shapeOf: [
      {
        body: 'chiron',
        radiiKm: [126, 109, 68],
        ringed: { poleFrom: 'pereira-2025-chiron-rings' },
        periodHours: 5.917813,
        seenAt: '2019-09-08',
      },
    ],
  },
  'pereira-2025-chiron-rings': {
    arxivPdf: '2510.12388v1',
    flow: true,
    quotes: [
      'three confined rings located at average radii of 273 km, 325 km, and 438 km',
      'with a mean pole orientation of = 151 ± 4 and = 20 ± 6',
      'extends from about 200 to 800 km',
      'with a median normal optical depth N = 0.016',
      'exhibits N = 0.045-0.12 and equivalent width Ep = 0.2-0.8 km',
      'with N ranging from 0.1 (2023) to 0.35 (2011) (F. Braga-Ribas et al. 2023). Its equivalent width varies from 0.6 to 0.9 km across events',
      'from N = 0.03 (tenuous, ingress) to 0.3 (dense, egress). The radial width spans from 7 to 5',
    ],
    ringOf: [
      {
        body: 'chiron',
        name: 'Chi1R',
        radiusKm: 273,
        equivalentWidthKm: [0.2, 0.8],
        tau: [0.045, 0.12],
      },
      {
        body: 'chiron',
        name: 'Chi2R',
        radiusKm: 325,
        equivalentWidthKm: [0.6, 0.9],
        tau: [0.1, 0.35],
      },
      {
        body: 'chiron',
        name: 'Chi3R',
        radiusKm: 438,
        widthKm: [7, 5],
        tau: [0.03, 0.3],
      },
      { body: 'chiron', name: 'disc', boundsKm: [200, 800], tau: [0.016] },
    ],
    spinOf: [{ body: 'chiron', eclipticLongitude: 151, eclipticLatitude: 20 }],
  },
  // SALACIE ET ACTÉE : des jumelles qui se montrent toujours la même face. Leur orbite est à Horizons.
  'collyer-2025-salacia': {
    arxivPdf: '2509.02734v1',
    quotes: [
      '(866 ± 37 km and 290 ± 21 km, respectively)',
      'Msys = (486.1 ± 7.5) × 1018 kg',
      'period of Actaea, 5.49389 ± 0.00001 days (Table 2)',
      'Salacia and Actaea are tidally locked to the mutual orbital period in a fully synchronous configuration',
    ],
  },
  'fornasier-2013-tnos': {
    arxivPdf: '1305.0449v2',
    quotes: ['metric albedo of 4.4±0.4 %'],
    albedoOf: [
      { body: 'salacia', value: 0.044, quote: 'metric albedo of 4.4±0.4 %' },
    ],
  },
  'lellouch-2017-varuna': {
    arxivPdf: '1709.06747v1',
    quotes: ['(668+154 -86 km, Lellouch et al., 2013)'],
  },
  'fernandez-valenzuela-2019-varuna': {
    arxivPdf: '1909.04698v1',
    quotes: ['a period of 6.34358 ± 0.00005 h'],
  },
  'kilic-2026-ixion': {
    arxivPdf: '2601.09639v1',
    quotes: ['Requiv = ab = 348.39-4.43', '0.106+0.003, indicating that Ixion'],
    albedoOf: [
      {
        body: 'ixion',
        value: 0.106,
        quote: '0.106+0.003, indicating that Ixion',
      },
    ],
  },
  'souami-2020-varda': {
    arxivPdf: '2008.04818v2',
    quotes: [
      'area-equivalent radius Requiv = (370 ± 7) km and geometric albedo pv = 0.099 ± 0.002',
    ],
    albedoOf: [
      {
        body: 'varda',
        value: 0.099,
        quote:
          'area-equivalent radius Requiv = (370 ± 7) km and geometric albedo pv = 0.099 ± 0.002',
      },
    ],
  },
  'proudfoot-2026-varda': {
    arxivPdf: '2605.28636v1',
    quotes: [
      'Msys 267.5-4.8 +4.9',
      'a 4815-29 +29',
      'Porb 5.750824-0.000016 +0.000016',
      'of 1.95 (W. M.',
      '2460575.74686 2024-09-22 Keck/NIRC2 -0.12305 0.00391 -0.07866 0.00300',
    ],
  },
  'sharkey-2026-kamooalewa': {
    arxivPdf: '2606.24017v3',
    quotes: [
      'find a mean diameter of D = 18 ± 2m and best-fit visible albedo pV = 0.59-0.17 +0.25',
      'we find a period of 27.900-0.003 +0.002 minutes',
    ],
    albedoOf: [
      {
        body: 'kamooalewa',
        value: 0.59,
        quote:
          'find a mean diameter of D = 18 ± 2m and best-fit visible albedo pV = 0.59-0.17 +0.25',
      },
    ],
  },
  // TOUTATIS : le radar de la NASA a donné sa forme, que la page du modèle mesure ; Bach et al. (2019) en tirent son albédo.
  'jpl-radar-toutatis': {
    url: 'https://echo.jpl.nasa.gov/asteroids/4179_Toutatis/toutatis.html',
    quotes: [
      "The asteroid's maximum extents along the principal axes are (1.92, 2.29, 4.60)",
      'rotation about the long axis) and 7.4 days',
    ],
  },
  'bach-2019-toutatis': {
    arxiv: '1905.08576',
    quotes: [
      'has a geometric albedo $p_\\mathrm{V} = 0.185^{+0.045}_{-0.039} $',
    ],
    albedoOf: [
      {
        body: 'toutatis',
        value: 0.185,
        quote:
          'has a geometric albedo $p_\\mathrm{V} = 0.185^{+0.045}_{-0.039} $',
      },
    ],
  },
  'marchis-2021-kleopatra': {
    arxivPdf: '2108.07207v1',
    quotes: ['km and mass (2.97 ± 0.32) × 1018 kg'],
  },
  'broz-2021-kleopatra': {
    arxivPdf: '2105.09134v1',
    quotes: ['or the semimajor axes 499 and 655 km'],
  },
  'broz-2022-kleopatra': {
    arxivPdf: '2110.12702v1',
    quotes: [
      'These mean keplerian periods are different from osculating periods',
      'by a factor of approximately 1.02246',
    ],
  },
  'descamps-2011-kleopatra': {
    arxivPdf: '1011.5263v1',
    quotes: [
      'the sizes of the outer and inner satellites were estimated to 8.9±1.6 km and 6.9±1.6 km respectively',
    ],
  },
  'berthier-2014-sylvia': {
    arxivPdf: '1407.1292v1',
    quotes: [
      'MS = 1.476 ± 0.128 1019 kg from Romulus',
      'a surface-area equivalent diameter DS = 23.1 ± 0.7 km',
      'with a diameter respectively estimated to 7 km and 18 km',
      '1.356654 ± 5.9 × 10-5 3.641191 ± 1.98 × 10-4',
      '684.4 ± 109.7 1351.7 ± 151.0',
    ],
  },
  'marchis-2010-eugenia': {
    arxivPdf: '1008.2164v1',
    quotes: [
      'Petit-Prince (Diameter~7 km) and S/2004 (45) 1 (Diameter~5 km). The two moons orbit at 1165 and 610 km',
      'the mass of Eugenia (2.83E-12',
      'Mean motion 1.3322 3.5047',
    ],
  },
  'marchis-2008-binaries': {
    arxivPdf: '0804.1383v1',
    quotes: ['1095 ± 11 1180 ± 8', '3.596± 0.001 4.765 ± 0.001'],
  },
  'broz-2023-kalliope': {
    arxivPdf: '2306.04768v1',
    quotes: [
      'we confirmed the size of Linus, (28 ± 1) km',
      'The volume-equivalent diameters of (22), D1 = 151.0 km',
      '3.902028 · 10-12 3.902434 · 10-12 1',
      '6.129 · 10-3 6.129 · 10-3 day',
    ],
  },
  'pajuelo-2018-camilla': {
    arxivPdf: '1803.02722v1',
    quotes: [
      'Combining the mass of (1.12 ± 0.01) × 1019 kg',
      'P (day) 3.712 34 ± 0.000 04',
      '7.8 1.376 643.8 Orbital elements EQJ2000',
      '1247.8 ± 3.8',
      'implies a size of 12.7 ± 3.5 km for S1',
      'this magnitude difference implies a size of 4.0 ± 1.2 km',
    ],
  },
  'marchis-2014-hektor': {
    arxivPdf: '1402.7336v1',
    quotes: [
      'we estimate the moon to have a diameter of 12 ± 3 km',
      'Period (days) 623.5 0.0003 2.9651',
      'Mass (1018 kg) 1.4 Equivalent Diameter Primary (km) 7.9 26',
    ],
  },
  // LA TAILLE DES MONDES QUI ONT UN MODÈLE DE FORME (2026-12-27) : la SBDB garde souvent un diamètre d'AVANT la visite, ou d'avant
  // les grandes images. Là où l'article donne la sphère de même volume, c'est elle ; ailleurs, le rayon se lit sur le modèle
  // livré, et la citation porte ses dimensions ou son identité (`factProvenance.test.ts`, `radiusFromShapeModel`).
  'marchi-2026-donaldjohanson': {
    url: 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pubmed&id=42313964&retmode=xml',
    quotes: ['with overall dimensions 8.8 kilometers (km) by 4.4 km by 3.1 km'],
  },
  'vernazza-2020-hygiea': {
    pdf: 'https://www.eso.org/public/archives/releases/sciencepapers/eso1918/eso1918a.pdf',
    quotes: [
      'a volume equivalent radius of 217 (±7) km',
      "Our shape and our best estimate of Hygiea's mass, (8.32 ± 0.80) × 1019 kg",
      'We found a rotational pole of right ascension 319 ± 3°, declination -46 ± 3° and a rotation period of 13.82559 ± 0.00005 h',
    ],
  },
  'porter-2026-arrokoth': {
    url: 'https://arxiv.org/html/2605.30069v1',
    quotes: [
      'Diameter of a Sphere of Equal Volume: 19.896 km 17.349 km 13.845 km',
      'Rotational Period 15.4453 hours',
      'Pole inclination to heliocentric orbit 100.39',
    ],
  },
  'pds-tempel1-shape': {
    url: 'https://pds.nasa.gov/ds-view/pds/viewProfile.jsp?dsid=DIF-C-HRIV%2FITS%2FMRI-5-TEMPEL1-SHAPE-V2.0',
    quotes: ['Radius of eq. volume sphere: 2.83 +/- 0.1 km'],
  },
  'pds-wild2-shape': {
    url: 'https://pds.nasa.gov/ds-view/pds/viewProfile.jsp?dsid=SDU-C-NAVCAM-5-WILD2-SHAPE-MODEL-V2.1',
    quotes: ['This ellipsoid had the dimensions of 1.350 x 2.002x 2.607 km'],
  },
  'pds-67p-shape': {
    url: 'https://pds.nasa.gov/ds-view/pds/viewProfile.jsp?dsid=RO-C-MULTI-5-67P-SHAPE-V2.0',
    quotes: ['DSK SPC SHAP5, SPG SHAP4S, and RMOC MTP019 shape models'],
  },
  'pds-stooke-shapes': {
    url: 'https://pds.nasa.gov/ds-view/pds/viewProfile.jsp?dsid=EAR-A-5-DDR-STOOKE-SHAPE-MODELS-V2.0',
    quotes: [
      'This data set contains Philip Stooke shape models for 243 Ida, 253 Mathilde, 951 Gaspra, comet Halley',
    ],
  },
  // L'ALBÉDO DE HARTLEY 2 (2026-12-26) : la SBDB n'en publie pas, et sa carte se règle dessus depuis qu'elle en a une.
  'lisse-2009-hartley2': {
    arxiv: '0906.4733',
    quotes: ['low geometric albedo 0.028 +/- 0.009 (1 sigma)'],
    albedoOf: [
      {
        body: 'hartley-2',
        value: 0.028,
        quote: 'low geometric albedo 0.028 +/- 0.009 (1 sigma)',
      },
    ],
  },
  // Ceux de DINKINESH et de TORIFUNE, dessinés en gris uni : la SBDB n'en publie pas non plus.
  'mcfadden-2023-dinkinesh': {
    arxiv: '2309.13158',
    quotes: ['a visual geometric albedo of $0.27^{+0.25}_{-0.06}$'],
    albedoOf: [
      {
        body: 'dinkinesh',
        value: 0.27,
        quote: 'a visual geometric albedo of $0.27^{+0.25}_{-0.06}$',
      },
    ],
  },
  'fornasier-2024-torifune': {
    arxiv: '2407.13017',
    quotes: ['its albedo is 21.6$\\pm$1.6 %'],
    albedoOf: [
      {
        body: 'torifune',
        value: 0.216,
        quote: 'its albedo is 21.6$\\pm$1.6 %',
      },
    ],
  },
  // LES COULEURS DE MONDES DONT PERSONNE N'A VU LE SOL (2026-12-26) : B-V et V-R, mesurés depuis la Terre. Dans ce tableau la
  // ligne de Gonggong répète celle de Quaoar : sa couleur vient donc d'un autre article, qui cite Boehnhardt et al. 2014.
  'fernandez-valenzuela-2021-colours': {
    arxivPdf: '2011.07121v1',
    quotes: [
      'Eris 0.74 ± 0.06 0.39 ± 0.05',
      'Haumea 0.65 ± 0.04 0.34 ± 0.06',
      'Makemake 0.82 ± 0.05 0.49 ± 0.02',
      'Orcus 0.62 ± 0.08 0.38 ± 0.04',
      'Quaoar 0.94 ± 0.11 0.65 ± 0.02',
      'Sedna 1.17 ± 0.12 0.73 ± 0.12',
    ],
    colourOf: [
      {
        body: 'eris',
        bv: 0.74,
        vr: 0.39,
        quote: 'Eris 0.74 ± 0.06 0.39 ± 0.05',
      },
      {
        body: 'haumea',
        bv: 0.65,
        vr: 0.34,
        quote: 'Haumea 0.65 ± 0.04 0.34 ± 0.06',
      },
      {
        body: 'makemake',
        bv: 0.82,
        vr: 0.49,
        quote: 'Makemake 0.82 ± 0.05 0.49 ± 0.02',
      },
      {
        body: 'orcus',
        bv: 0.62,
        vr: 0.38,
        quote: 'Orcus 0.62 ± 0.08 0.38 ± 0.04',
      },
      {
        body: 'quaoar',
        bv: 0.94,
        vr: 0.65,
        quote: 'Quaoar 0.94 ± 0.11 0.65 ± 0.02',
      },
      {
        body: 'sedna',
        bv: 1.17,
        vr: 0.73,
        quote: 'Sedna 1.17 ± 0.12 0.73 ± 0.12',
      },
    ],
  },
  'kiss-2017-gonggong': {
    arxivPdf: '1703.01407v1',
    quotes: ['B-V = 1m. 38, V-R = 0m. 86'],
    colourOf: [
      {
        body: 'gonggong',
        bv: 1.38,
        vr: 0.86,
        quote: 'B-V = 1m. 38, V-R = 0m. 86',
      },
    ],
  },
  'schaefer-2000-nereid': {
    arxiv: 'astro-ph/0005050',
    quotes: ['B-V=0.71+-0.04, V-R=0.44+-0.03'],
    colourOf: [
      {
        body: 'nereid',
        bv: 0.71,
        vr: 0.44,
        quote: 'B-V=0.71+-0.04, V-R=0.44+-0.03',
      },
    ],
  },
  // La référence de ces couleurs : celle du Soleil, dont elles réfléchissent la lumière.
  'ramirez-2012-sun': {
    arxiv: '1204.0828',
    quotes: ['(B-V)=0.653+/-0.005, (U-B)=0.166+/-0.022, (V-R)=0.352+/-0.007'],
    colourOf: [
      {
        body: 'sun',
        bv: 0.653,
        vr: 0.352,
        quote: '(B-V)=0.653+/-0.005, (U-B)=0.166+/-0.022, (V-R)=0.352+/-0.007',
      },
    ],
  },
  // Celui d'ARROKOTH, pour la même raison : la SBDB n'en publie pas.
  'hofgartner-2021-arrokoth': {
    arxiv: '2003.01224',
    quotes: [
      'Arrokoth has a geometric albedo of p_V = 0.21_(-0.04)^(+0.05) at a wavelength of 550 nm',
    ],
    albedoOf: [
      {
        body: 'arrokoth',
        value: 0.21,
        quote:
          'Arrokoth has a geometric albedo of p_V = 0.21_(-0.04)^(+0.05) at a wavelength of 550 nm',
      },
    ],
  },
  // TORIFUNE (2026-12-23) : la SBDB ne publie ni diamètre ni pôle. La JAXA a mesuré la taille sur place, pendant le
  // survol du 5 juillet 2026 ; la rotation et l'obliquité viennent des courbes de lumière de Popescu et al. 2025.
  'jaxa-2026-torifune': {
    url: 'https://global.jaxa.jp/press/2026/07/20260730-1_e.html',
    quotes: [
      'Torifune is estimated to have a major axis of approximately 840 m, a minor axis of approximately 340 m, and an average diameter of 540 m.',
      'the minimum distance between the spacecraft and asteroid centre was approximately 744 m',
      'The minimum distance to the surface of Torifune was approximately 400 m.',
    ],
  },
  'popescu-2025-torifune': {
    arxiv: '2501.15644',
    quotes: [
      'rotation period $P~=~5.021516\\pm0.000106$ h',
      '$ε= 5^{\\circ} \\pm 3^{\\circ}$ which indicate a prograde rotation',
    ],
  },
  'lamy-2025-uranus': {
    url: 'https://www.nature.com/articles/s41550-025-02492-z',
    quotes: [
      'extremely precise rotation period of 17.247864 ± 0.000010 h',
    ],
  },
  'sicardy-2011-eris': {
    url: 'https://www.nature.com/articles/nature10550',
    quotes: [
      'radius 1,163 ± 6 kilometres',
      'density 2.52 ± 0.05 grams per cm3',
    ],
  },
  'szakats-2023-eris': {
    arxiv: '2211.07987',
    quotes: ['P = 15.8 d', 'the rotation of Eris is tidally locked'],
  },
  // Remplace depuis le 2026-12-26 Ragozzine et Brown 2009, dont une erreur de signe dans les positions des lunes faussait le plan
  // de leurs orbites (l'inclinaison de 126 degrés que la fiche portait en venait) : cet article la trouve et la corrige.
  'proudfoot-2024-haumea': {
    arxivPdf: '2403.12782v1',
    quotes: [
      'MP 3952.44-11.03 +11.09 3952.62-9.09 +9.33 Mass, Haumea (1018 kg)',
      "find Haumea's obliquity to be 87.1",
      'a sign error in their listed RA offsets',
      // Les deux lunes : masses, demi-grands axes, et la table dont `generate-published-orbits.mjs` tire leurs orbites.
      'MH 12.13-3.11 +3.22 6.65-1.52 +1.67',
      'MN 1.18-0.25 +0.25 1.1-0.18 +0.17 Mass, Namaka (1018 kg)',
      'aH 49371-45 +45',
      'aN 25506-36 +36',
      'created an ephemeris of the system',
      'a radius of 75 km, giving a density of 650 kg m-3',
    ],
  },
  // HI'IAKA, mesurée par une étoile elle aussi (avril 2021). Nature répond par une page de défi : le texte est lu dans PubMed
  // Central, par l'interface ouverte du NCBI. Son axe n'est pas publié ; l'article le trouve compatible avec celui d'Hauméa, que la
  // scène lui donne. La face qu'elle montre n'est pas connue : le méridien origine est arbitraire.
  'fernandez-valenzuela-2025-hiiaka': {
    url: 'https://eutils.ncbi.nlm.nih.gov/entrez/eutils/efetch.fcgi?db=pmc&id=12686452&retmode=xml',
    quotes: [
      '$$a=240\\pm 40$$',
      '$$b=180\\pm 30$$',
      '$$c=143\\pm 7$$',
      'volume-equivalent diameter of 370 ? 20 km',
      'rapid rotation (9.68 ? 0.02 hours)',
      'aspect angle of Haumea (assumed to be that of the ring)',
      '0.76\\pm 0.15',
    ],
    albedoOf: [{ body: 'hiiaka', value: 0.76, quote: '0.76\\pm 0.15' }],
    shapeOf: [
      {
        body: 'hiiaka',
        radiiKm: [240, 180, 143],
        seenAt: '2021-04-16',
        periodHours: 9.68,
        poleOf: 'ortiz-2017-haumea-shape',
      },
    ],
  },
  // Namaka n'a qu'une limite basse : un seul télescope l'a vue passer devant une étoile.
  'rommel-2025-namaka': {
    arxiv: '2503.16142',
    quotes: ["lower limit of 83 $\\pm$ 2 km on Namaka's diameter"],
  },
  'brown-2013-makemake': {
    arxiv: '1304.1041',
    quotes: [
      'measured equatorial diameter of 1434 +/- 14 km',
      'yielding an albedo of 0.81+0.01/-0.02',
    ],
    // « albedo » sans qualificatif : tiré de l'aire projetée de l'occultation et de la magnitude
    // absolue, c'est l'albédo géométrique par construction. Même solution que le diamètre cité.
    albedoOf: [
      {
        body: 'makemake',
        value: 0.81,
        quote: 'yielding an albedo of 0.81+0.01/-0.02',
      },
    ],
  },
  'kiss-2019-gonggong': {
    arxiv: '1903.05439',
    quotes: [
      'system mass of 1.75x10$^{21}$ kg',
      'a size of 1230$\\pm$50 km',
      'in late 2017 we have been able to determine the orbit',
      'the moon is small, D$_{eff}$ $<$ 100 km',
    ],
  },
  'margoti-2026-quaoar': {
    arxiv: '2607.06450',
    quotes: [
      'equivalent volumetric diameter of 1094.4 +/- 4.6 km',
      'density of 1.760 +/- 0.109 g/cm3',
      '8.8394 +/- 0.0002 hours',
      'we derive a geometric albedo of pV = 0.125 +/- 0.038',
    ],
  },
  'pal-2012-sedna': {
    arxiv: '1204.0899',
    quotes: [
      '995 +/- 80 km',
      'the respective geometric albedos are pV 0.32 +/- 0.06',
    ],
    albedoOf: [
      {
        body: 'sedna',
        value: 0.32,
        quote: 'the respective geometric albedos are pV 0.32 +/- 0.06',
      },
    ],
  },
  'kiss-2016-nereid': {
    arxiv: '1601.02395',
    quotes: ['rotation period of P=11.594(+/-)0.017 h'],
  },
  'brown-2010-orcus': {
    arxiv: '0910.4784',
    quotes: [
      'system mass of 6.32+- 0.01 X 10^20 kg',
      'a period of 9.5393 +-0.0001 days and semimajor axis of 8980+-20 km',
    ],
  },
  // ORCUS ET VANTH, ÉRIS ET DYSNOMIE, séparés par ALMA (2018, 2023) : tailles, albédos, et le rapport des masses que donne le
  // mouvement d'Orcus autour du centre commun. « 615+-6500km » est le texte que rend pdftotext pour 615 +60 −50 km.
  'brown-butler-2018': {
    arxivPdf: '1801.07221v2',
    quotes: [
      'We find that Orcus has a diameter of 910-40 +50 km and',
      'an albedo of 0.23?0.02, while Vanth has a diameter of',
      '475?75 km and an albedo of 0.08?0.02. Vanth is ap-',
    ],
    albedoOf: [
      {
        body: 'orcus',
        value: 0.23,
        quote: 'an albedo of 0.23?0.02, while Vanth has a diameter of',
      },
      {
        body: 'vanth',
        value: 0.08,
        quote: '475?75 km and an albedo of 0.08?0.02. Vanth is ap-',
      },
    ],
  },
  'brown-butler-2023': {
    arxivPdf: '2307.04848v1',
    quotes: [
      'Vanth-Orcus barycentric motion, we find a Vanth-Orcus mass ratio of 0.16?0.02',
      'mass of 6.32 ? 1020 kg',
      'Derived values 8.7 ? 0.8 ? 1019 < 1.4 ? 1020',
      'size for Dysnomia of 615+-6500km, with an albedo',
      'of 0.05?0.01. Figure 6 shows an updated ver-',
    ],
    albedoOf: [
      {
        body: 'dysnomia',
        value: 0.05,
        quote: 'of 0.05?0.01. Figure 6 shows an updated ver-',
      },
    ],
  },
  'holler-2021-dysnomia': {
    arxivPdf: '2009.13733v1',
    quotes: [
      'orbital period of 15.785899?0.000050 days',
      '37636?216 37332?94 37273?64',
    ],
  },
  'sickafoose-2019-vanth': {
    arxiv: '1810.08977',
    quotes: ['443+/-10 km to be placed on Vanth`s size', '2017 March 07'],
  },
  // La table 1 (positions observées) porte l'orbite de `generate-published-orbits.mjs` ; la largeur est citée d'un article en préparation.
  'proudfoot-2025-weywot': {
    arxivPdf: '2511.07351v1',
    quotes: [
      '13329-19 +19',
      'diameter of 165 km (E. Fern',
      'Observed Astrometric Positions of Weywot',
      'constrained by our orbit model, we placed a Gaussian',
    ],
  },
  // LA LUNE DE MAKÉMAKÉ (2026-12-26). La table de Bamberger porte l'orbite de `generate-published-orbits.mjs` ; la taille est celle
  // que l'équipe de la découverte déduit d'un albédo SUPPOSÉ.
  'bamberger-2025-mk2': {
    arxivPdf: '2509.05880v3',
    quotes: [
      'Hubble Space Telescope images taken on 13 days between April 2015 and February 2019',
      'was detected on twelve of them',
      'Table 1. Measured positions of MK2.',
      'The orientation of the orbit relative to Makemake (prograde vs. retrograde) is ambiguous.',
      'combined mass of (2.69 ± 0.20) × 1021 kg',
      'In March 2018, Parker and colleagues gave a slightly higher density of 2.1 g/cm',
    ],
  },
  'parker-2016-mk2': {
    arxivPdf: '1604.07461v1',
    quotes: [
      'Given a nominal geometric albedo of 4%,',
      'S/2015 (136472) 1 would have a diameter of 175 km',
      'fainter than Makemake. It likely evaded detection',
    ],
    albedoOf: [
      {
        body: 'mk2',
        value: 0.04,
        quote: 'Given a nominal geometric albedo of 4%,',
      },
    ],
  },
  // XIANGLIU, LA LUNE DE GONGGONG (2026-12-26). Ses positions sont dans la table 1 de Kiss et al. 2019 ; sa taille n'est
  // qu'estimée, et les deux estimations ne s'accordent pas.
  'kiss-2019-xiangliu': {
    arxivPdf: '1903.05439v1',
    quotes: [
      'Table 1: Relative astrometry (J2000) and photometry of the satellite',
      'mirrors of one another through the sky plane at the time of the 2017',
      'To distinguish which of the prograde and retrograde solutions is the correct one will require waiting for',
      'RS = 18-50 km, corresponding',
    ],
  },
  'arakawa-2021-xiangliu': {
    arxiv: '2108.08553',
    quotes: [
      'the radius of Xiangliu is not larger than 100 km',
      'the radius of Xiangliu was estimated to be close to 100 km',
    ],
  },
  'emery-2023-gonggong': {
    arxiv: '2309.15230',
    quotes: [
      "Gonggong's spectrum also shows several, but fewer and weaker, ethane features, along with stronger and cleaner H$_2$O features",
      'interpreted as the products of irradiation of methane',
    ],
  },
  // QUETA, LA LUNE D'EURYBATE (2026-12-29) : son orbite donne la masse d'Eurybate. Sa taille n'est qu'estimée, à albédo supposé.
  'brown-2021-queta': {
    arxiv: '2106.02079',
    quotes: [
      'Queta orbits Eurybates with a semimajor axis of $2350\\pm11$ km at a period of $82.46\\pm0.06$ days and an eccentricity of $0.125\\pm0.009$',
      'we derive a mass of Eurybates of $1.51\\pm0.03 \\times 10^{17}$ kg',
    ],
  },
  'noll-2020-queta': {
    arxiv: '2008.01858',
    quotes: [
      'The satellite was detected on three separate epochs, two in September 2018 and one in January 2020',
      'consistent with an effective diameter of d2 =1.2+/-0.4 km',
    ],
  },
  // DACTYLE, LA LUNE D'IDA (2026-12-29) : la NASA donne ses trois dimensions sous la photo la plus proche.
  'nasa-dactyl': {
    url: 'https://photojournal.jpl.nasa.gov/catalog/PIA00297',
    quotes: [
      'The satellite is approximately egg-shaped, measuring about 1.2 x 1.4 x 1.6 kilometers',
    ],
    shapeOf: [
      {
        body: 'dactyl',
        closeUpKm: [1.6, 1.4, 1.2],
        seenAt: '1993-08-28',
        lockedTo: 'ida',
      },
    ],
  },
  // LES PETITES LUNES DE PLUTON (2026-12-26) : leur rotation est régulière. Les fiches la disaient chaotique, une hypothèse de 2015
  // que l'article cite avant de donner les périodes mesurées par la sonde.
  'weaver-2016-pluto-moons': {
    arxivPdf: '1604.05366v1',
    quotes: [
      'perhaps suggesting that both bodies were tumbling chaotically',
      'Nix is the only one significantly so (i.e., retrograde with greater than',
      'double-lobed shape, suggesting the merger of two smaller bodies',
      'Kerberos has a dual-lobed shape that is not fit well by a single ellipsoid',
      // La table 2 : tailles, périodes et pôles. Un trait d'union invisible précède le signe de la déclinaison d'Hydre.
      '16 x 9 x 8 [RA,DEC] (deg) 20.16155 ± 3.24 ± 0.07 [196,61]',
      'Nix 50 x 35 x 33 24.85463 ± 1.829 ± 0.009 [350, 42]',
      'Kerberos 19 x 10 x 9 32.16756 ± 5.31 ± 0.10 [222,72]',
      'Hydra 65 x 45 x 25 38.20177 ± 0.4295 ± [257,',
      '-24] 0.83 ± 0.08',
      'The pole positions listed below are accurate to ±10°',
      'relative to the Pluto-Charon pole direction are 91°, 123°, 96°, and 110° for SNKH',
    ],
    // Nix et Hydre suivent depuis le 2026-12-28 le noyau de la mission : ici la déclinaison de Nix a perdu son signe (son inclinaison
    // de 123° veut -42), et le pôle d'Hydre la faisait tourner à l'envers des photos.
    spinOf: [
      { body: 'styx', poleRaDeg: 196, poleDecDeg: 61, periodDays: 3.24 },
      { body: 'kerberos', poleRaDeg: 222, poleDecDeg: 72, periodDays: 5.31 },
    ],
    // Styx n'a pas été reprise en 2021 : trop peu de pixels. Kerbéros a ses dimensions ci-dessous ; Nix et Hydre ont un modèle de forme.
    shapeOf: [
      { body: 'styx', sizeKm: [16, 9, 8], spinFrom: 'weaver-2016-pluto-moons' },
    ],
  },
  // LEURS DIMENSIONS À JOUR : celles de Porter et al. 2021 (livre), que cite cet article. Hydre y perd 13 km de long.
  'porter-2023-pluto-moons': {
    arxivPdf: '2306.08602v1',
    quotes: [
      'Nix with full length dimensions 48.4×33.8×31.4 km, Kerberos at 19×10×9 km, and Hydra with a size of 52.0×36.5×29.3 (Porter et al. 2021)',
    ],
    shapeOf: [
      {
        body: 'kerberos',
        sizeKm: [19, 10, 9],
        spinFrom: 'weaver-2016-pluto-moons',
        twoLobes: true,
      },
    ],
  },
  // LA TAILLE DE WEYWOT (2026-12-26) : cinq télescopes l'ont vue cacher une étoile le 22 juin 2023 (le jour est dans l'article de la
  // revue) ; Collyer et al. y ajoutent onze orbites de Hubble, dont l'éclat dit la forme et le verrouillage. Le pôle est celui de l'orbite.
  'fernandez-valenzuela-2026-weywot': {
    url: 'https://iopscience.iop.org/article/10.3847/2041-8213/ae6076',
    quotes: ['one was successfully observed on 2023 June 22'],
  },
  'collyer-2026-weywot': {
    arxivPdf: '2610.11988v1',
    quotes: [
      'Volumetric radius (km) req 73-5 +5',
      'Long axis (km) a 82-3 +5',
      'Intermediate axis (km) b 73-3 +5',
      'Polar axis (km) c 65-12 +8',
      '267.6-0.2 +0.2',
      '52.2-0.2 +0.2',
      'obtain pV = 0.036-0.006.',
      'synchronized with the mutual orbit period is supported',
    ],
    albedoOf: [
      { body: 'weywot', value: 0.036, quote: 'obtain pV = 0.036-0.006.' },
    ],
    shapeOf: [
      {
        body: 'weywot',
        radiiKm: [82, 73, 65],
        seenAt: '2023-06-22',
        lockedTo: 'quaoar',
        poleRaDeg: 267.6,
        poleDecDeg: 52.2,
      },
    ],
  },
  // DINKINESH ET SELAM (2026-12-26). La SBDB donne à Dinkinesh 52,67 heures : c'est le tour de sa lune, mesuré depuis la Terre avant qu'on
  // la connaisse. Lucy a vu le vrai jour de l'astéroïde, 3,74 heures, son axe, et les deux lobes de Selam.
  'levison-2024-dinkinesh': {
    arxivPdf: '2406.19337v1',
    quotes: [
      'giving a spin period of P = 3.7387 ± 0.0013 hr',
      'that its obliquity 178.7 ± 0.5',
      'Selam to be 3.11 ± 0.05 km at the time of the flyby',
      'thereby orbits Dinkinesh with a period of 52.67 hrs',
      'the 52.67 ± 0.04 hrs period found from ground- based observations',
      'must be retrograde with respect to',
      'equivalent spherical diameters of 212 ± 21 m and 234 ± 23 m for the inner and outer lobes of Selam',
      'is fit with an ellipsoid measuring 240 × 200 × 200 m. The outer lobe is measured at 280 × 220 × 210 m. Uncertainties were estimated to be 10% per axis',
      'the exact nature of the neck is uncertain',
      'If we assume that all of the components have an equal density, the component masses of Dinkinesh and Selam are MD = 4.67 × 1011 and MS = 0.28 × 1011 kg',
      // La forme de Dinkinesh : le modèle issu des photos n'est publié nulle part, la toupie ajustée dessus l'est.
      'hemisphere leads to a = 0.40, b = 0.40, c = 0.35 km, k = m = 2, and n = 1.35',
      'an estimated scale error of about 1.4%, and covers about 45% of the body',
      'We find a volume-equivalent spherical diameter of 719 ± 24 m for Dinkinesh',
    ],
    shapeOf: [
      {
        body: 'dinkinesh',
        radiiKm: [0.4, 0.4, 0.35],
        polarExponent: 1.35,
        periodHours: 3.7387,
        periodErrorHours: 0.0013,
        seenAt: '2023-11-01T16:54:42Z',
        // La direction de Lucy vue de Dinkinesh au plus près, à 431 km : trajectoire reconstruite de la mission, lue par SPICE
        // (`lcy_230815_240201_240101_dinkinesh_rec_v2.bsp`, corps 920152830, équatorial J2000).
        toProbe: { raDeg: 354.985, decDeg: -6.804 },
        // La longitude que Lucy survole alors. Aucune origine n'est publiée (`dinkinesh_v10.tpc` n'a que des valeurs d'attente), mais
        // l'UAI donne des coordonnées à cinq lieux : le bloc Totoka Saxum, retrouvé sur le relief mesuré (`pnpm pose:spice stereo
        // dinkinesh-lucy`), cale l'origine ; la crête Bella Dorsum reste un témoin (`dinkineshMap.test.ts`).
        seenLongitudeDeg: -6.2,
      },
      {
        body: 'selam',
        lobesM: [
          [240, 200, 200],
          [280, 220, 210],
        ],
        seenAt: '2023-11-01',
        lockedTo: 'dinkinesh',
      },
    ],
  },
  // QUAOAR EN ŒUF (2026-12-26). Trente-sept passages devant une étoile et les courbes de lumière, ajustés ensemble : trois demi-axes et
  // un jour de 17,7 h. Le balancement de Quaoar y donne aussi la masse de Weywot. L'angle publié est celui du GRAND axe dans la
  // lumière partie de Quaoar : les deux autres lectures (petit axe, ou sans temps de lumière) ne rendent pas la figure 4.
  'margoti-2026-quaoar-shape': {
    arxivPdf: '2610.30494v1',
    quotes: [
      'jointly modeling 37 stellar occultation events and two photometric datasets',
      'a = 620.7-2.8 +3.3 km and b = 546.5-5.6 +6.0 km, and a polar semi-axis c = 511.5-5.5 +5.3 km',
      'P = 17.6792-0.0186 +0.0214 h',
      // Les titres de la figure 2. Le tableau 3 porte « 53.1 ± 0.1 » : une coquille, la distribution y est centrée sur 55,1.
      'W0 = 5.4+1155..47',
      '0 = 259.6+00..67 550 0 = 55.1+00..11',
      '2022-08-09 06:34 UTC as our reference date',
      'equivalent radius of 557.8±4.7 km (diameter of 1115.7±',
      'bulk density of 1.663 ± 0.127 g cm-3',
      'provides an albedo of 0.111 ± 0.012',
      'the mass of its satellite, Weywot, to be (1.485 ± 0.360) × 1018 kg',
    ],
    albedoOf: [
      {
        body: 'quaoar',
        value: 0.111,
        quote: 'provides an albedo of 0.111 ± 0.012',
      },
    ],
    shapeOf: [
      {
        body: 'quaoar',
        radiiKm: [620.7, 546.5, 511.5],
        poleRaDeg: 259.6,
        poleDecDeg: 55.1,
        periodHours: 17.6792,
        periodErrorHours: 0.0214,
        phaseDeg: 5.4,
        seenAt: '2022-08-09T06:34:00Z',
        tdbMinusUtcSeconds: 69.184,
      },
    ],
  },
  // LA FORME RIVALE : un globe aplati qui tourne deux fois plus vite demande moins de résistance au sol. Rien ne tranche encore.
  'kiss-2026-quaoar': {
    arxiv: '2612.08295',
    quotes: [
      'making it the least mechanically demanding candidate for long-term preservation among the tested nonhydrostatic models',
    ],
  },
  // SES DEUX ANNEAUX, vus le même jour depuis Hawaï (2026-12-26). L'arc dense de l'anneau extérieur n'a ni longueur ni place connues.
  // Les anneaux de Neptune : leur éclat, et la place de deux arcs. Lus dans l'ordre du texte, colonne après colonne.
  'hedman-2025-neptune-rings': {
    arxivPdf: '2506.18650v2',
    flow: true,
    quotes: ['13.16±1.01', '29.99±0.82'],
  },
  'souami-2022-neptune-arcs': {
    arxivPdf: '2110.12669v2',
    flow: true,
    quotes: [
      '251.88 deg at epoch JD 2447757.0',
      '(820.11178 ± 0.00003) deg',
      '(217.43 ± 0.30) deg',
      '259.58',
      '(84 ± 18) m',
      '(76 ± 18) m',
      'the leading arcs Courage and Libert',
    ],
  },
  'pereira-2023-quaoar-rings': {
    arxivPdf: '2304.09237v2',
    quotes: [
      'The orbital radius of Q1R is refined to a value of 4, 057 ± 6 km',
      'provide a typical width of 80-100 km',
      'optical depth of 0.003 (and, thus, an equivalent width of 0.3 km)',
      'with a radius of 2, 520 ± 20 km',
      'This new ring has a typical width of 10 km and a normal optical depth of 0.004',
      '(FWHM) of 5 km and a peak normal optical depth of 0.4',
      'an arc length with a 70% chance of falling between 18',
      'Quaoar was at a geocentric distance of 41.983157 au',
    ],
    ringOf: [
      {
        body: 'quaoar',
        name: 'Q2R',
        radiusKm: 2520,
        widthKm: [10],
        tau: 0.004,
      },
      {
        body: 'quaoar',
        name: 'Q1R',
        radiusKm: 4057,
        widthKm: [80, 100],
        tau: 0.003,
      },
    ],
  },
  // Les satellites de deux cibles de missions (2026-10-04). La page de NASA Science est lue par
  // curl comme celle de Nature ; Grundy et al. donnent l'orbite dans la table 2 du PDF seule.
  // L'ATMOSPHÈRE DE TITAN (2026-10-07) : aucune fiche du NSSDCA ne publie sa pression, et son
  // albédo (0,22) est celui de sa brume, pas de la surface que porte sa texture (mosaïque Cassini
  // dans une fenêtre du méthane). `atmosphereOf` le dit à `scripts/measure-display-albedo.mjs`.
  'nasa-titan': {
    url: 'https://science.nasa.gov/saturn/moons/titan/',
    atmosphereOf: 'titan',
    quotes: [
      "Titan is Saturn's largest moon, and the only moon in our solar system known to have a substantial atmosphere.",
    ],
  },
  // LE SYSTÈME DE DIDYMOS APRÈS DART (2026-10-07) : la synthèse de l'équipe de dynamique de la
  // mission (Richardson et al. 2024, PSJ 5, 182), table 2 du PDF. Elle donne la distance des
  // centres APRÈS l'impact, et dit que la rotation de Dimorphos est « pending » et sa masse la
  // plus grande incertitude, que Hera tranchera : les raisons de la fiche la citent.
  'richardson-2024-didymos': {
    arxivPdf: '2502.14990v1',
    quotes: [
      'Mean Separation of Component Centerse [km] 1.20 ± 0.03 1.189 ± 0.017 1.152 ± 0.018',
      'Mutual Orbital Periodh [h] 11.921629 ± 0.000003 11.921493 ± 0.000016 11.3674 ± 0.0004',
      'Primary Rotation Periodj [h] 2.2600 ± 0.0001 2.2600 ± 0.0001 2.260 ± 0.001',
      'Volume-Equivalent Diameter of Primaryb [m] 780 ± 30 730 ± 17 assumed unchanged',
      'Volume-Equivalent Diameter of Secondaryc [m] 164 ± 18 150.0 ± 2.5 assumed unchanged',
      'Total Mass of Systemg [1011 kg] 5.55 ± 0.42 5.3 ± 0.2 assumed unchanged',
      'Secondary Rotation Periodk [h] 11.921629 ± 0.000003 11.92149 ± 0.00002 pending',
      'The largest uncertainty in the momentum transfer enhancement factor of the DART impact remains the mass of Dimorphos, which will be resolved by the Hera mission.',
      'may have entered a tumbling rotation state',
    ],
  },
  'grundy-2018-patroclus': {
    arxivPdf: '1903.03729v1',
    quotes: [
      'Period (days) P 4.282680 ± 0.000063',
      'Semimajor axis (km) a 688.5 ± 4.7',
      'System mass (1018 kg) Msys 1.410 ± 0.029',
      'Buie et al. (2015) estimated the b axis radii as 59 and 54 km',
      '= 234.2 ± 1.2 degrees, and',
      '= -62.11 ± 0.53 degrees is statistically consistent with the Marchis',
      'consistent with the spins of Patroclus and Menoetius being tidally synchronized to the orbital period',
    ],
  },
  // PATROCLE ET MENOETIUS EN ŒUFS (2026-12-28). Onze observateurs ont vu les deux cacher la même étoile ; avec leurs courbes de lumière,
  // l'article en tire trois axes chacun, le plus long vers l'autre, le plus court sur l'axe de l'orbite. Ce sont des DIAMÈTRES (leur volume
  // est celui d'une boule de 113 km de large). Le texte est en deux colonnes : lu dans l'ordre (`flow`), pas dans la mise en page.
  'buie-2015-patroclus': {
    url: 'https://iopscience.iop.org/article/10.1088/0004-6256/149/3/113',
    // La copie que l'auteur dépose sur son site.
    pdf: 'https://www2.boulder.swri.edu/~buie/biblio/pub099.pdf',
    flow: true,
    quotes: [
      'The geocentric mid-time of the event was 2013 October 21 06:43:02 UT',
      'the axial ratios of both objects are 1.3 : 1.21 : 1',
      'aligned such that the longest axis is aligned with the Patroclus-Menoetius line and the shortest axis is aligned with the angular momentum vector',
      'mean-ellipsoidal axes of 127×117×98 km for Patroclus and 117×108×90 km for Menoetius',
      'A volume-equivalent spherical size for Patroclus is D1 = 113 km and Menoetius is D2 = 104 km',
      'with a projected ellipse of 124.6 by 98.2 km, projected axis ratio of 1.27, and a position angle of the major axis of the ellipse of 82.',
      'with a 117.2 by 93.0 km ellipse, projected axis ratio of 1.26, and a position angle of 84.',
      'Menoetius is 664.6 km (0.247 arcsec) from Patroclus at a position angle of 265.',
    ],
    shapeOf: [
      {
        body: 'patroclus',
        diametersKm: [127, 117, 98],
        facing: 'menoetius',
        seenAt: '2013-10-21T06:43:02Z',
      },
      {
        body: 'menoetius',
        diametersKm: [117, 108, 90],
        facing: 'patroclus',
        seenAt: '2013-10-21T06:43:02Z',
      },
    ],
  },
  // LES CIBLES DE LUCY QU'AUCUNE SONDE N'A VUES (2026-12-29). Leur éclat qui varie donne une forme et un axe, à un choix près entre deux
  // axes et sans la taille ; les étoiles qu'elles ont cachées tranchent les deux. Le maillage n'est pas publié, seules ses trois
  // dimensions le sont. Le noyau de la mission (`naifRotation.bodies.eurybates`) redit Eurybate : témoin de la lecture du tableau.
  'mottola-2023-eurybates-orus': {
    url: 'https://iopscience.iop.org/article/10.3847/PSJ/acaf79',
    // La copie en accès libre du DLR, l'institut des auteurs.
    pdf: 'https://elib.dlr.de/194154/1/Mottola%20et%20al%202023_shapes%20of%20Eurybates%20and%20Orus.pdf',
    flow: true,
    quotes: [
      'T0 (JDTDB) 0 (deg) W0 (deg) W (deg day-1)',
      'Eurybates 8.7027283 ± 0.0000029 320, -60 7, -67 3, 5 150 158 2,448,765.0 65.418 229.156 992.79211 ± 0.00033',
      '77.5 71.3 61.8 1.09 1.15 69.3 ± 1.4',
      'Orus 13.486190 ± 0.000017 33, -59 54, -42 3, 5 149 154 2,455,116.0 60.854 17.413 640.65535 ± 0.00081',
      '70.7 63.0 51.4 1.12 1.23 60.5 ± 0.9',
      'Eurybates at the time of the 2021 October 20 event',
      'Orus at the time of the 2021 October 16 event',
      '0.042 ± 0.003 0.044 ± 0.003',
      '0.039 ± 0.002 0.040 ± 0.002',
    ],
    albedoOf: [
      {
        body: 'eurybates',
        value: 0.044,
        quote: '0.042 ± 0.003 0.044 ± 0.003',
      },
      { body: 'orus', value: 0.04, quote: '0.039 ± 0.002 0.040 ± 0.002' },
    ],
    shapeOf: [
      {
        body: 'eurybates',
        diametersKm: [77.5, 71.3, 61.8],
        lightCurve: { ecliptic: [320, -60], equatorial: [7, -67] },
        pmDeg: 229.156,
        pmRateDegPerDay: 992.79211,
        seenAt: '2021-10-20',
      },
      {
        body: 'orus',
        diametersKm: [70.7, 63, 51.4],
        lightCurve: { ecliptic: [33, -59], equatorial: [54, -42] },
        pmDeg: 17.413,
        pmRateDegPerDay: 640.65535,
        seenAt: '2021-10-16',
      },
    ],
  },
  'mottola-2020-leucus': {
    arxivPdf: '2009.08951v1',
    flow: true,
    quotes: [
      'the maximum dimensions for Leucus are LX = 60.8 km, LY = 39.2 km and LZ = 27.8 km',
      'The body X axis also defines the location of the prime meridian',
      '445.683 ± 0.007 208 +77 248 +58 3 13 10 2456378.0 -76.129 60.014 19.38596 ± 0.00030 0.043 ± 0.002',
      'diameter of the convex model is D = 41.0 ± 0.7 km',
      'LE20191229',
    ],
    albedoOf: [
      {
        body: 'leucus',
        value: 0.043,
        quote:
          '445.683 ± 0.007 208 +77 248 +58 3 13 10 2456378.0 -76.129 60.014 19.38596 ± 0.00030 0.043 ± 0.002',
      },
    ],
    shapeOf: [
      {
        body: 'leucus',
        diametersKm: [60.8, 39.2, 27.8],
        lightCurve: { ecliptic: [208, 77], equatorial: [248, 58] },
        pmDeg: 60.014,
        pmRateDegPerDay: 19.38596,
        seenAt: '2019-12-29',
      },
    ],
  },
  'ortiz-2017-haumea': {
    arxiv: '2006.03113',
    quotes: [
      'elliptical limb with axes 1,704 $\\pm$ 4 km x 1,138 $\\pm$ 26 km',
      'largest axis is at least 2,322 $\\pm$ 60 km',
      'a geometric albedo of 0.51 $\\pm$ 0.02',
    ],
    albedoOf: [
      {
        body: 'haumea',
        value: 0.51,
        quote: 'a geometric albedo of 0.51 $\\pm$ 0.02',
      },
    ],
  },
  // La FORME, l'axe et l'anneau d'Hauméa (2026-12-26), dans le texte complet : l'occultation du 21 janvier 2017.
  'ortiz-2017-haumea-shape': {
    arxivPdf: '2006.03113v1',
    quotes: [
      'semi-axes of the ellipsoid, a=1,161 ± 30 km, b=852 ± 4 km and c= 513 ± 16 km',
      'the pole orientation with J2000 equatorial coordinates (285.1°,-10.6°) rather than',
      "Haumea's rotation period (3.915341 ± 0.000005 h)",
      'the a-axis was turned to us during the occultation',
      'near the predicted time (~3:09 UT)',
      `14h 12m 03s.2034, = +16° 33' 58".642`,
      'the known distance of Haumea from Earth (50.4847 AU)',
      'a ring of opacity 0.5, width 70 km and radius',
      "At about 2,287 km from Haumea's center",
      "Haumea's equator should also be observed under the angle 13.8°",
      'I/F~0.09 for a 70 km wide ring',
    ],
    occultationOf: {
      body: 'haumea',
      poleRaDeg: 285.1,
      poleDecDeg: -10.6,
      periodHours: 3.915341,
      seenAt: '2017-01-21T03:09:00Z',
      tdbMinusUtcSeconds: 69.184,
      star: {
        raDeg: (14 + 12 / 60 + 3.2034 / 3600) * 15,
        decDeg: 16 + 33 / 60 + 58.642 / 3600,
      },
      distanceAu: 50.4847,
    },
    ringOf: [
      {
        body: 'haumea',
        radiusKm: 2287,
        widthKm: 70,
        apparentOpacity: 0.5,
        openingDeg: 13.8,
        ioverF: 0.09,
      },
    ],
  },
  // LA FORME, REFAITE. L'article de 2017 supposait le grand axe tourné droit vers nous ce soir-là ; sa propre courbe de lumière le
  // met 13,3 degrés avant. Dunham et al. donnent l'ellipsoïde qui rend la même ombre avec ce décalage.
  'dunham-2019-haumea': {
    arxivPdf: '1904.00522v1',
    quotes: [
      'axes of best fit a = 1050 km, b = 840 km, and c = 537 km',
      'during the occultation were = 13.3,',
      'a value of 0.06 (21.6), relative t',
    ],
    shapeOf: [
      {
        body: 'haumea',
        radiiKm: [1050, 840, 537],
        longAxisLagDeg: 13.3,
        occultation: 'ortiz-2017-haumea-shape',
      },
    ],
  },
  // Deux témoins de ce décalage. Le second part d'une courbe de lumière de 2022, indépendante de l'occultation.
  'staelen-2026-haumea': {
    arxivPdf: '2603.11787v2',
    quotes: [
      'was at a minimum, whereas a rotational phase of -13.3',
      'this phase difference',
    ],
  },
  'ortiz-2026-haumea': {
    arxivPdf: '2603.15049v2',
    quotes: [
      'will be only 25 degrees from maximum brightness',
      '2026-05-04 20:16 UTC',
      // La place de Hi'iaka ce soir-là, témoin de son orbite.
      '(RA, Dec) = (-0.03", +1.02")',
    ],
  },
  // LES ALBÉDOS QU'AUCUN RÉSUMÉ DÉJÀ CITÉ NE DONNE (2026-10-07), lus dans le texte publié.
  // Gonggong : la table 3 de Kiss et al. 2019 ; les quatre solutions qui donnent la taille déjà
  // citée (1 230 km, satellite dans l'équateur) publient toutes pV = 0,14 ± 0,01.
  'kiss-2019-gonggong-table3': {
    arxivPdf: '1903.05439v1',
    quotes: ['3a 306.0 26.4 51 44.8 pg/s 1224±55 0.14±0.01'],
    albedoOf: [
      {
        body: 'gonggong',
        value: 0.14,
        quote: '3a 306.0 26.4 51 44.8 pg/s 1224±55 0.14±0.01',
      },
    ],
  },
  // Éris : la page de Nature (Sicardy et al. 2011, déjà citée) rend la valeur en formule, absente
  // du texte servi. Santos-Sanz et al. 2012 la recopient en la créditant à Sicardy et al.
  'santos-sanz-2012-eris': {
    arxivPdf: '1202.1481v1',
    quotes: ['D = 2326 ± 12 km, pV = 96+9 -4 % (Sicardy et al. 2011)'],
    albedoOf: [
      {
        body: 'eris',
        value: 0.96,
        quote: 'D = 2326 ± 12 km, pV = 96+9 -4 % (Sicardy et al. 2011)',
      },
    ],
  },
  // Itokawa : la taille mesurée IN SITU par Hayabusa et la magnitude de Bernardi et al. 2009.
  'muller-2014-itokawa': {
    arxivPdf: '1404.5842v1',
    quotes: ['we assign a geometric albedo of 0.29±0.02 for'],
    albedoOf: [
      {
        body: 'itokawa',
        value: 0.29,
        quote: 'we assign a geometric albedo of 0.29±0.02 for',
      },
    ],
  },
  // 67P : OSIRIS à 649 nm, pas en bande V ; la seule mesure du noyau résolu par Rosetta.
  'fornasier-2015-67p': {
    arxiv: '1505.06888',
    quotes: ['The geometric albedo of the comet is 6.5$\\pm$0.2\\% at 649 nm'],
    albedoOf: [
      {
        body: 'churyumov-gerasimenko',
        value: 0.065,
        quote: 'The geometric albedo of the comet is 6.5$\\pm$0.2\\% at 649 nm',
      },
    ],
  },
};

/**
 * Normalisation de recherche : espaces fusionnés, et toute suite de caractères non ASCII
 * ramenée à `?`. Le « ± » arrive en UTF-8 d'une page web, en Latin-1 ou en caractère de
 * remplacement de pdftotext selon la plateforme : c'est le chiffre qui est vérifié, pas son
 * encodage.
 */
const collapse = (s) => s.replace(/\s+/g, ' ').replace(/[^\x20-\x7E]+/g, '?');

async function articleText({ url, arxiv, arxivPdf, pdf: pdfUrl, flow }) {
  if (arxiv) {
    const response = await get(
      `https://export.arxiv.org/api/query?id_list=${arxiv}&max_results=1`
    );
    const summary = response.text.match(/<summary>([\s\S]*?)<\/summary>/)?.[1];
    if (!summary) throw new Error(`résumé arXiv introuvable : ${arxiv}`);
    return {
      text: decode(summary.replace(/&lt;/g, '<').replace(/&gt;/g, '>')),
      retrieved: response.retrieved,
    };
  }
  if (arxivPdf || pdfUrl) {
    // Le tableau n'existe que dans le PDF : extraction par pdftotext (poppler), dont le texte
    // est mis en cache comme les autres réponses. Hors ligne, seul le cache sert.
    const { execFileSync } = await import('node:child_process');
    const address = pdfUrl ?? `https://arxiv.org/pdf/${arxivPdf}`;
    const source = `${address}#pdftotext${flow ? '-flow' : ''}`;
    const key = cacheKey(source);
    const path = `${CACHE_DIR}/${key}.txt`;
    if (!existsSync(path)) {
      if (OFFLINE) throw new Error(`absent du cache (--offline) : ${source}`);
      // Le site du SwRI n'envoie pas son certificat intermédiaire : Node refuse, curl le complète par le magasin du système et vérifie.
      const pdf = flow
        ? execFileSync('curl', ['-sSfL', address], {
            maxBuffer: 64 * 1024 * 1024,
          })
        : Buffer.from(await (await fetch(address)).arrayBuffer());
      if (pdf.subarray(0, 5).toString() !== '%PDF-')
        throw new Error(`pas un PDF : ${address}`);
      const pdfPath = `${CACHE_DIR}/${key}.pdf`;
      writeFileSync(pdfPath, pdf);
      writeFileSync(
        path,
        execFileSync(
          'pdftotext',
          [...(flow ? [] : ['-layout']), pdfPath, '-'],
          {
            encoding: 'latin1',
          }
        )
      );
      stampNow(path);
    }
    return { text: readFileSync(path, 'latin1'), retrieved: stampOf(path) };
  }
  // Page d'éditeur : le résumé est dans le HTML servi. Nature répond au `fetch` de Node par
  // une page de défi JavaScript (« Client Challenge ») mais sert l'article à curl : le texte
  // est donc lu par curl, et le script ÉCHOUE plutôt que d'accepter la page de défi.
  const path = `${CACHE_DIR}/${cacheKey(url)}.txt`;
  if (!existsSync(path)) {
    if (OFFLINE) throw new Error(`absent du cache (--offline) : ${url}`);
    const { execFileSync } = await import('node:child_process');
    writeFileSync(
      path,
      execFileSync('curl', ['-sSL', '-A', 'Mozilla/5.0', url], {
        encoding: 'utf8',
        maxBuffer: 16 * 1024 * 1024,
      })
    );
    stampNow(path);
  }
  const html = readFileSync(path, 'utf8');
  if (html.includes('<title>Client Challenge</title>'))
    throw new Error(`page de défi au lieu de l'article : ${url}`);
  return {
    // Une balise commence par une lettre, `/` ou `!` : un `<` suivi d'autre chose est du TEXTE (« obtained at <1600 km »
    // sur la fiche PDS de Hartley 2 effaçait tout ce qui suivait jusqu'au `>` suivant, tableau compris).
    text: decode(html.replace(/<\/?[A-Za-z!][^>]*>/g, ' ')),
    retrieved: stampOf(path),
  };
}

/**
 * L'albédo qu'un article publie pour un corps (2026-10-07), lu par
 * `scripts/measure-display-albedo.mjs`. Sa citation doit être l'une des citations VÉRIFIÉES de
 * l'article, et contenir le nombre déclaré, tel quel ou en pour cent : la transcription reste
 * humaine, mais elle ne peut pas citer une phrase qui ne le dit pas.
 */
function albedoOf(id, article) {
  return article.albedoOf.map(({ body, value, quote }) => {
    if (!article.quotes.includes(quote))
      throw new Error(
        `${id} : la citation d'albédo de ${body} n'est pas vérifiée`
      );
    const percent = String(Math.round(value * 1e6) / 1e4);
    if (!quote.includes(String(value)) && !quote.includes(percent))
      throw new Error(
        `${id} : ${value} absent de la citation d'albédo de ${body}`
      );
    return { body, value, quote };
  });
}

/** Les deux indices de couleur qu'un article publie pour un corps : même règle, chaque décimale doit être dans la citation. */
function colourOf(id, article) {
  return article.colourOf.map(({ body, bv, vr, quote }) => {
    if (!article.quotes.includes(quote))
      throw new Error(
        `${id} : la citation de couleur de ${body} n'est pas vérifiée`
      );
    // « 1m. 38 » : l'unité s'intercale entre l'entier et ses décimales.
    const digits = quote.replace(/m\. ?/g, '.');
    for (const value of [bv, vr])
      if (!digits.includes(value.toFixed(2)) && !digits.includes(String(value)))
        throw new Error(
          `${id} : ${value} absent de la citation de couleur de ${body}`
        );
    return { body, bv, vr, quote };
  });
}

/**
 * La forme, l'occultation et l'anneau qu'un article publie : chaque nombre recopié doit se lire dans l'une de ses citations
 * vérifiées (les milliers y portent une virgule). L'angle du méridien, lui, se calcule (`lib/occultation-rotation.mjs`).
 */
function measuredShape(id, article) {
  /** Le compagnon vu de `body`, lu dans le fichier livré de celui des deux qui est le satellite. */
  const companionSeenFrom = (body, companion) => {
    const folder = 'public/assets/ephemerides';
    const { bodies } = JSON.parse(
      readFileSync(`${folder}/manifest.json`, 'utf8')
    );
    const moon = bodies[companion]?.center === body ? companion : body;
    const { file, startJdTdb, stepDays, sampleCount } = bodies[moon];
    const values = new Float64Array(
      new Uint8Array(readFileSync(`${folder}/${file}`)).buffer
    );
    const sign = moon === companion ? 1 : -1;
    const at = (k) => [...values.subarray(k, k + 3)].map((x) => sign * x);
    const { orbitPeriodDays } = JSON.parse(
      readFileSync(`src/registry/entities/${moon}.json`, 'utf8')
    ).facts;
    return {
      startJdTdb,
      stepDays,
      periodDays: orbitPeriodDays.value,
      samples: Array.from({ length: sampleCount }, (_, k) => ({
        r: at(6 * k),
        v: at(6 * k + 3),
      })),
    };
  };
  const digits = article.quotes.join(' | ').replace(/(\d), ?(\d{3})/g, '$1$2');
  const cited = (value) => {
    if (!digits.includes(String(value)))
      throw new Error(`${id} : ${value} absent des citations`);
  };
  const out = {};
  if (article.occultationOf) {
    const { poleRaDeg, poleDecDeg, periodHours, distanceAu } =
      article.occultationOf;
    [poleRaDeg, poleDecDeg, periodHours, distanceAu].forEach(cited);
    out.occultationOf = article.occultationOf;
  }
  if (article.ringOf) {
    for (const { body: _body, name: _name, ...ring } of article.ringOf)
      Object.values(ring).flat().forEach(cited);
    out.ringOf = article.ringOf;
  }
  for (const { body: _body, ...spin } of article.spinOf ?? [])
    Object.values(spin).forEach(cited);
  if (article.shapeOf)
    out.shapeOf = article.shapeOf.map(
      ({ body, radiiKm, longAxisLagDeg, occultation: source, ...rest }) => {
        if (rest.sizeKm) {
          // Vue par une sonde : trois dimensions, un axe, et un méridien arbitraire (la période ne dit plus quelle face est là).
          rest.sizeKm.forEach(cited);
          const spin = ARTICLES[rest.spinFrom].spinOf.find(
            (entry) => entry.body === body
          );
          return {
            body,
            radiiKm: rest.sizeKm.map((size) => size / 2),
            imaged: true,
            ...(rest.twoLobes ? { twoLobes: true } : {}),
            occultation: { seenAt: '2015-07-14' },
            rotation: {
              poleRaDeg: [spin.poleRaDeg],
              poleDecDeg: [spin.poleDecDeg],
              pmDeg: 0,
              pmRateDegPerDay: Number((360 / spin.periodDays).toFixed(8)),
              pmQuadDegPerDay2: 0,
            },
          };
        }
        if (rest.lobesM) {
          // Deux lobes qui se touchent, chacun par ses trois dimensions en mètres ; l'axe est celui de l'orbite, l'article la dit liée.
          rest.lobesM.flat().forEach(cited);
          const { elements } = JSON.parse(
            readFileSync('src/config/publishedOrbits.json', 'utf8')
          ).fixed[body];
          const km = (size) => Number((size / 2000).toFixed(4));
          const [near, far] = rest.lobesM;
          return {
            body,
            radiiKm: near.map((size, axis) =>
              km(axis === 0 ? size + far[0] : Math.max(size, far[axis]))
            ),
            lobesKm: rest.lobesM.map((lobe) => lobe.map(km)),
            lockedTo: rest.lockedTo,
            occultation: { seenAt: rest.seenAt },
            rotation: rotationLockedTo(orbitPole(elements), elements),
          };
        }
        if (rest.closeUpKm) {
          // Photographiée de près : trois dimensions, grand axe vers le corps central, axe de rotation supposé celui de l'orbite. La photo
          // la plus proche le permet sans le prouver (docs/ARCHITECTURE.md, « Dactyle »).
          rest.closeUpKm.forEach(cited);
          const { elements } = JSON.parse(
            readFileSync('src/config/publishedOrbits.json', 'utf8')
          ).fixed[body];
          return {
            body,
            radiiKm: rest.closeUpKm.map((size) => size / 2),
            closeUp: true,
            lockedTo: rest.lockedTo,
            occultation: { seenAt: rest.seenAt },
            rotation: rotationFacingAtEpoch(orbitPole(elements), elements),
          };
        }
        if (rest.lightCurve) {
          // Le tableau donne W0 et sa vitesse dans la convention de l'UAI ; l'axe, lui, n'y est qu'au degré : il est refait depuis ses
          // coordonnées écliptiques, d'où l'article l'a tiré, et doit retomber sur les équatoriales imprimées.
          const { diametersKm, lightCurve, pmDeg, pmRateDegPerDay } = rest;
          const { ecliptic, equatorial } = lightCurve;
          [
            ...diametersKm,
            ...ecliptic,
            ...equatorial,
            pmDeg,
            pmRateDegPerDay,
          ].forEach(cited);
          const pole = orbitPole({
            inclinationDeg: 90 - ecliptic[1],
            ascendingNodeDeg: ecliptic[0] + 90,
          });
          if (
            Math.abs(pole.poleRaDeg - equatorial[0]) > 0.6 ||
            Math.abs(pole.poleDecDeg - equatorial[1]) > 0.6
          )
            throw new Error(`${body} : les deux écritures du pôle diffèrent`);
          return {
            body,
            radiiKm: diametersKm.map((size) => size / 2),
            lightCurve: true,
            occultation: { seenAt: rest.seenAt },
            rotation: {
              poleRaDeg: [pole.poleRaDeg],
              poleDecDeg: [pole.poleDecDeg],
              pmDeg,
              pmRateDegPerDay,
              pmQuadDegPerDay2: 0,
            },
          };
        }
        if (rest.facing) {
          // Deux corps qui se font face : l'orbite est le fichier livré, l'un vu de l'autre.
          rest.diametersKm.forEach(cited);
          const { rotation, spreadDeg } = rotationFacingCompanion(
            companionSeenFrom(body, rest.facing)
          );
          if (spreadDeg > 5)
            throw new Error(`${body} : ${spreadDeg}° d'écart au face-à-face`);
          return {
            body,
            radiiKm: rest.diametersKm.map((size) => size / 2),
            lockedTo: rest.facing,
            occultation: { seenAt: rest.seenAt },
            rotation,
          };
        }
        radiiKm.forEach(cited);
        if (rest.polarExponent) {
          // Une toupie, photographiée d'un seul côté : axe opposé à celui de l'orbite, phase lue au plus près de Lucy.
          const {
            polarExponent,
            periodHours,
            periodErrorHours,
            seenAt,
            toProbe,
            seenLongitudeDeg,
          } = rest;
          [polarExponent, periodHours, periodErrorHours].forEach(cited);
          const { iDeg, omDeg } = JSON.parse(
            readFileSync(`src/registry/entities/${body}.json`, 'utf8')
          ).elements;
          return {
            body,
            radiiKm,
            polarExponent,
            periodErrorHours,
            occultation: { seenAt },
            rotation: rotationSeenByProbe({
              orbit: { inclinationDeg: iDeg, ascendingNodeDeg: omDeg },
              periodHours,
              seenAt,
              toProbe,
              seenLongitudeDeg,
            }),
          };
        }
        if (rest.lockedTo) {
          [rest.poleRaDeg, rest.poleDecDeg].forEach(cited);
          const { elements } = JSON.parse(
            readFileSync('src/config/publishedOrbits.json', 'utf8')
          ).fixed[body];
          return {
            body,
            radiiKm,
            lockedTo: rest.lockedTo,
            occultation: { seenAt: rest.seenAt },
            rotation: rotationLockedTo(rest, elements),
          };
        }
        if (rest.poleOf) {
          // Ni pôle ni phase publiés : l'axe du corps central, et un méridien arbitraire, déclaré comme tel.
          cited(rest.periodHours);
          const { poleRaDeg, poleDecDeg } = ARTICLES[rest.poleOf].occultationOf;
          return {
            body,
            radiiKm,
            assumedPoleOf: rest.poleOf,
            occultation: { seenAt: rest.seenAt },
            rotation: {
              poleRaDeg: [poleRaDeg],
              poleDecDeg: [poleDecDeg],
              pmDeg: 0,
              pmRateDegPerDay: Number(
                ((360 * 24) / rest.periodHours).toFixed(8)
              ),
              pmQuadDegPerDay2: 0,
            },
          };
        }
        if (rest.ringed) {
          // L'axe est celui de ses anneaux. Ni le sens de la rotation ni la face montrée ne sont publiés : un méridien arbitraire.
          cited(rest.periodHours);
          const { poleFrom, ...printed } = rest.ringed;
          Object.values(printed).forEach(cited);
          const spin =
            poleFrom &&
            ARTICLES[poleFrom].spinOf.find((entry) => entry.body === body);
          const pole = spin
            ? orbitPole({
                inclinationDeg: 90 - spin.eclipticLatitude,
                ascendingNodeDeg: spin.eclipticLongitude + 90,
              })
            : printed;
          return {
            body,
            radiiKm,
            ringed: true,
            occultation: { seenAt: rest.seenAt },
            rotation: {
              poleRaDeg: [pole.poleRaDeg],
              poleDecDeg: [pole.poleDecDeg],
              pmDeg: 0,
              pmRateDegPerDay: Number(
                ((360 * 24) / rest.periodHours).toFixed(8)
              ),
              pmQuadDegPerDay2: 0,
            },
          };
        }
        if (rest.phaseDeg !== undefined) {
          const { periodErrorHours, seenAt, ...phase } = rest;
          [
            phase.poleRaDeg,
            phase.poleDecDeg,
            phase.periodHours,
            periodErrorHours,
            phase.phaseDeg,
          ].forEach(cited);
          return {
            body,
            radiiKm,
            periodErrorHours,
            occultation: { seenAt },
            rotation: rotationFromPhase({
              ...phase,
              seenAt,
            }),
          };
        }
        cited(longAxisLagDeg);
        const { body: seen, ...occultation } = ARTICLES[source].occultationOf;
        if (seen !== body) throw new Error(`${id} : occultation de ${seen}`);
        return {
          body,
          radiiKm,
          longAxisLagDeg,
          occultation: { source, ...occultation },
          rotation: rotationFromOccultation({ ...occultation, longAxisLagDeg }),
        };
      }
    );
  return out;
}

async function articles() {
  const out = {};
  for (const [id, article] of Object.entries(ARTICLES)) {
    const response = await articleText(article);
    const text = collapse(response.text);
    for (const quote of article.quotes)
      if (!text.includes(collapse(quote)))
        throw new Error(
          `${id} : citation introuvable dans la source : « ${quote} »`
        );
    out[id] = {
      url:
        article.url ??
        article.pdf ??
        `https://arxiv.org/abs/${(article.arxiv ?? article.arxivPdf).replace(/v\d+$/, '')}`,
      retrieved: response.retrieved,
      verifiedQuotes: article.quotes,
      ...(article.atmosphereOf ? { atmosphereOf: article.atmosphereOf } : {}),
      ...(article.albedoOf ? { albedoOf: albedoOf(id, article) } : {}),
      ...(article.colourOf ? { colourOf: colourOf(id, article) } : {}),
      ...measuredShape(id, article),
    };
  }
  return out;
}

// ── NASA NSSDCA : les DÉFINITIONS des fiches, citées mot pour mot ───────────────────────────

/**
 * Ce qu'une grandeur des fiches du NSSDCA VEUT DIRE se lit dans leurs notes, une page à part
 * (2026-10-12). Une précision affichée sous une valeur (`detail.…`) qui en dérive y est citée ici
 * mot pour mot, puis cherchée dans le texte servi : `factQuantity.test.ts` relie la précision à
 * cette citation, comme un fait d'article à la sienne. La première : la température moyenne de
 * Mercure et de la Lune, moyenne de deux hémisphères qu'aucune région ne connaît.
 */
const NSSDCA_NOTES_URL =
  'https://nssdc.gsfc.nasa.gov/planetary/factsheet/planetfact_notes.html';
const NSSDCA_DEFINITIONS = {
  hemisphereAverage: {
    url: NSSDCA_NOTES_URL,
    quotes: [
      'For Mercury and the Moon, for example, this is an average over the sunlit (very hot) and dark (very cold) hemispheres and so is not representative of any given region on the planet',
    ],
  },
};

async function nssdcaDefinitions() {
  const out = {};
  for (const [id, definition] of Object.entries(NSSDCA_DEFINITIONS)) {
    const response = await get(definition.url);
    const text = collapse(decode(response.text.replace(/<[^>]*>/g, ' ')));
    for (const quote of definition.quotes)
      if (!text.includes(collapse(quote)))
        throw new Error(
          `${id} : citation introuvable dans les notes du NSSDCA : « ${quote} »`
        );
    out[id] = {
      url: definition.url,
      retrieved: response.retrieved,
      verifiedQuotes: definition.quotes,
    };
  }
  return out;
}

// ── NASA NSSDCA Master Catalog : sondes ──────────────────────────────────────────────────────

/**
 * Fiche d'une sonde au Master Catalog, repérée par son identifiant NSSDCA/COSPAR. Le nom de la
 * page est CONFRONTÉ au nom attendu, comme `fetchBody()` confronte `Target body name:` côté
 * Horizons : un identifiant faux ne renvoie pas d'erreur, il renvoie une AUTRE mission.
 *
 * Le bloc « Facts in Brief » porte un champ `Mass` dont le sens VARIE d'une fiche à l'autre : à
 * masse au lancement pour OSIRIS-REx (1528 contre « Launch mass including propellant is 1529 kg »
 * dans le corps de la page), masse sèche pour New Horizons (385 contre 465 kg au lancement), et
 * pour BepiColombo la masse sèche du seul module de propulsion (365 kg, que le corps de la page
 * attribue au SEPM quand la pile au lancement pesait 1229 kg pour le MPO). Les phrases du corps
 * de page qui parlent de « launch mass » sont donc relevées À CÔTÉ de la valeur : c'est sur elles
 * que se décide, fiche par fiche, si la valeur se publie et sous quel libellé.
 */
const NSSDCA_MASTER_TARGET = JSON.parse(
  readFileSync(new URL('./fact-source-targets.json', import.meta.url), 'utf8')
).nssdcaMasterCatalog;

const NSSDCA_MASTER_BASE =
  'https://nssdc.gsfc.nasa.gov/nmc/spacecraft/display.action?id=';

/** Libellés du bloc « Facts in Brief » : liste FERMÉE, elle borne chaque valeur. */
const FACTS_IN_BRIEF_LABELS = [
  'Launch Date',
  'Launch Vehicle',
  'Launch Site',
  'Mass',
  'Nominal Power',
];

async function nssdcaMasterCatalog() {
  const out = {};
  for (const [body, target] of Object.entries(NSSDCA_MASTER_TARGET))
    out[body] = await entry('nssdcaMasterCatalog', body, () =>
      spacecraftSheet(target)
    );
  return out;
}

/** UNE fiche de sonde, lue à sa source. Appelée par `entry`, qui sait la reprendre. */
async function spacecraftSheet(target) {
  const url = `${NSSDCA_MASTER_BASE}${target.id}`;
  const response = await get(url);
  const flat = decode(
    response.text.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ')
  );
  const head = flat.indexOf('NSSDCA/COSPAR ID');
  if (head < 0) throw new Error(`page NSSDCA sans identifiant : ${url}`);
  // Le nom est le dernier segment avant l'identifiant, après la date du jour servie par le site.
  const name = flat
    .slice(0, head)
    .trim()
    .replace(/^.*\d{4}\s+/, '')
    .trim();
  if (name !== target.expect)
    throw new Error(
      `NSSDCA ${target.id} : « ${name} » au lieu de « ${target.expect} »`
    );
  const id = flat.slice(head).match(/NSSDCA\/COSPAR ID:\s*(\S+)/)?.[1];
  if (id !== target.id)
    throw new Error(`NSSDCA : la page ${url} annonce l'identifiant ${id}`);
  const facts = flat.match(
    /Facts in Brief\s+(.*?)\s+(?:Funding Agenc|Discipline)/
  )?.[1];
  if (!facts) throw new Error(`bloc « Facts in Brief » introuvable : ${url}`);
  // Un champ court jusqu'au libellé SUIVANT, et ce libellé se prend dans une liste fermée :
  // les valeurs sont du texte libre contenant des majuscules (« Cape Canaveral, United
  // States »), donc « un mot capitalisé suivi d'un deux-points » arrêtait le site au premier
  // mot — relevé « Cape Canaveral, » pour les huit fiches américaines.
  const NEXT = `(?=\\s+(?:${FACTS_IN_BRIEF_LABELS.join('|')}):|$)`;
  const field = (label, pattern) => {
    const match = facts.match(new RegExp(`${label}:\\s*(${pattern})${NEXT}`));
    return match ? match[1].trim() : null;
  };
  const mass = field('Mass', '[\\d.]+ kg');
  // `noMass` : la page n'en publie pas (Artemis I), et le dire vaut mieux que l'oublier.
  if (!mass !== Boolean(target.noMass))
    throw new Error(`masse introuvable dans « Facts in Brief » : ${url}`);
  const launchDate = field('Launch Date', '\\d{4}-\\d{2}-\\d{2}');
  if (!launchDate) throw new Error(`date de lancement introuvable : ${url}`);
  const power = field('Nominal Power', '[\\d.]+ W');
  return {
    url,
    retrieved: response.retrieved,
    cosparId: target.id,
    name,
    launchDate,
    launchVehicle: field('Launch Vehicle', '.+?'),
    launchSite: field('Launch Site', '.+?'),
    massKg: mass ? number(mass.replace(' kg', '')) : null,
    nominalPowerW: power ? number(power.replace(' W', '')) : null,
    // Ce que le corps de la page dit d'une masse au lancement, quand il en dit quelque chose.
    launchMassMentions: [
      ...flat
        .slice(0, flat.indexOf('Facts in Brief'))
        .matchAll(/[^.]*launch mass[^.]*\./gi),
    ].map((m) => m[0].trim()),
  };
}

// ── JPL SBDB : objets interstellaires ────────────────────────────────────────────────────────

/**
 * Les trois interstellaires ne passent pas par `sbdb()` : ce qui les décrit n'est pas un
 * diamètre ni un GM, mais leur ORBITE (excentricité franchement supérieure à 1, périhélie) et
 * l'arc d'observation qui l'a contrainte. `full-prec=1` est indispensable : sans lui l'API
 * arrondit e à 1,2 pour ʻOumuamua, ce qui ne se compare plus aux éléments du registre.
 */
const SBDB_INTERSTELLAR_TARGET = JSON.parse(
  readFileSync(new URL('./fact-source-targets.json', import.meta.url), 'utf8')
).sbdbInterstellar;

async function sbdbInterstellar() {
  const out = {};
  for (const [body, target] of Object.entries(SBDB_INTERSTELLAR_TARGET)) {
    const api = `https://ssd-api.jpl.nasa.gov/sbdb.api?sstr=${encodeURIComponent(target.sstr)}&phys-par=1&full-prec=1`;
    const response = await get(api);
    const json = JSON.parse(response.text);
    if (!json.object) throw new Error(`SBDB : ${target.sstr} introuvable`);
    if (json.object.fullname !== target.expect)
      throw new Error(
        `SBDB ${target.sstr} : « ${json.object.fullname} » au lieu de « ${target.expect} »`
      );
    // SOLUTION ÉPINGLÉE. La SBDB ne sert que sa solution COURANTE, et elle peut la remplacer par
    // une solution temporaire d'un autre arc (3I/ATLAS, 2026-10-21 : 117 observations contre 782,
    // éléments à plusieurs sigma). On ne reprend alors PAS la neuve, on garde l'entrée précédente
    // avec sa vraie date de lecture et on écrit ce que la source sert à présent. Une solution neuve
    // qui n'est PAS déclarée temporaire n'est jamais épinglée : c'est une décision, le relevé échoue.
    if (target.pinSolution) {
      const live = json.orbit ?? {};
      if (String(live.soln_date ?? '').startsWith(target.pinSolution)) {
        // La solution épinglée est de nouveau servie : lecture normale.
      } else {
        const kept = PREVIOUS.sbdbInterstellar?.[body];
        if (!/temporary/i.test(live.comment ?? ''))
          throw new Error(
            `SBDB ${target.sstr} : solution du ${live.soln_date} au lieu de ${target.pinSolution}, et non déclarée temporaire : à adopter ou à épingler en connaissance de cause`
          );
        if (!kept || !String(kept.solutionDate).startsWith(target.pinSolution))
          throw new Error(
            `SBDB ${target.sstr} : aucune entrée du ${target.pinSolution} à reprendre dans le relevé précédent`
          );
        console.warn(
          `solution épinglée : sbdbInterstellar.${body} reste au ${target.pinSolution} (la SBDB sert « ${live.comment} », ${live.n_obs_used} observations)`
        );
        out[body] = {
          ...kept,
          pinned: {
            reason: target.pinReason,
            liveSeen: {
              retrieved: response.retrieved,
              comment: live.comment,
              solutionDate: live.soln_date ?? null,
              firstObservation: live.first_obs ?? null,
              observationsUsed: live.n_obs_used ?? null,
            },
          },
        };
        continue;
      }
    }
    const element = (name) => {
      const el = (json.orbit?.elements ?? []).find((e) => e.name === name);
      if (!el) throw new Error(`SBDB ${target.sstr} : élément ${name} absent`);
      return {
        value: number(el.value),
        sigma: el.sigma ? number(el.sigma) : null,
      };
    };
    const phys = (name) => {
      const p = (json.phys_par ?? []).find((x) => x.name === name);
      return p
        ? { value: number(p.value), sigma: p.sigma ? number(p.sigma) : null }
        : null;
    };
    out[body] = {
      url: `https://ssd.jpl.nasa.gov/tools/sbdb_lookup.html#/?sstr=${encodeURIComponent(target.sstr)}`,
      retrieved: response.retrieved,
      fullname: json.object.fullname,
      orbitClass: json.object.orbit_class?.name ?? null,
      eccentricity: element('e'),
      perihelionAU: element('q'),
      inclinationDeg: element('i'),
      absoluteMagnitude: phys('H'),
      // Une comète ne porte pas H mais M1, la magnitude TOTALE (noyau et chevelure) de la loi
      // de brillance cométaire : une autre grandeur, relevée pour que la raison de ne pas
      // afficher de magnitude absolue soit confrontée à ce que la source publie vraiment.
      cometTotalMagnitude: phys('M1'),
      firstObservation: json.orbit?.first_obs ?? null,
      lastObservation: json.orbit?.last_obs ?? null,
      observationsUsed: json.orbit?.n_obs_used ?? null,
      solutionDate: json.orbit?.soln_date ?? null,
    };
    if (!out[body].firstObservation)
      throw new Error(
        `SBDB ${target.sstr} : date de première observation absente`
      );
  }
  return out;
}

// ── JPL Horizons : en-tête d'une sonde que le Master Catalog ne sert pas ────────────────────

/**
 * L'EN-TÊTE DE L'OBJET d'une sonde dans Horizons (2026-10-09, sondes de l'ESA). Le Master
 * Catalog du NSSDCA ne sert aucune des trois : Solar Orbiter (2020-010A) et JUICE (2023-053A)
 * rendent la page d'erreur générique de la ligne 23.2, Hera (2024-180A) « ORA-01403: no data
 * found », avec Juno pour témoin lisible. Horizons publie leur lancement en PROSE, dans le texte
 * que son équipe tient à jour (« Revised: Sep 30, 2026 »).
 *
 * On relève donc le TEXTE, et rien n'en est extrait ici : chaque fait de la fiche cite une
 * phrase qui doit s'y trouver mot pour mot et contenir sa valeur, ce que
 * `config/factProvenance.test.ts` vérifie. La première ligne porte le nom et la commande, et
 * elle est CONFRONTÉE au nom attendu : un identifiant NAIF faux rendrait un autre objet.
 */
const HORIZONS_OBJECT_TARGET = JSON.parse(
  readFileSync(new URL('./fact-source-targets.json', import.meta.url), 'utf8')
).horizonsObjectData;

async function horizonsObjectData() {
  const out = {};
  for (const [body, target] of Object.entries(HORIZONS_OBJECT_TARGET)) {
    if (body.startsWith('$')) continue;
    out[body] = await entry('horizonsObjectData', body, async () => {
      const url = `https://ssd.jpl.nasa.gov/api/horizons.api?format=text&COMMAND='${target.command}'&OBJ_DATA=YES&MAKE_EPHEM=NO`;
      const response = await get(url);
      // Le bloc de l'objet est encadré par deux lignes d'astérisques.
      const block = response.text.split(/^\*{20,}\s*$/m)[1];
      if (!block)
        throw new Error(`Horizons ${target.command} : bloc objet introuvable`);
      const first = block.trim().split('\n')[0];
      if (!first.includes(target.expect) || !first.includes(target.command))
        throw new Error(
          `Horizons ${target.command} : « ${first.trim()} » ne nomme pas « ${target.expect} »`
        );
      return {
        url,
        retrieved: response.retrieved,
        command: target.command,
        name: target.expect,
        text: block.replace(/\s+/g, ' ').trim(),
      };
    });
  }
  return out;
}

const READERS = {
  nssdca,
  nssdcaSatellites,
  jplSatellites,
  naifRotation,
  satelliteEphemerides,
  nasaScienceBodies,
  nasaMoonCounts,
  sbdb,
  sbdbInterstellar,
  nssdcaMasterCatalog,
  horizonsObjectData,
  articles,
  nssdcaDefinitions,
};
/**
 * `--sections a,b` : ne relit que celles-ci, et garde les autres telles qu'elles sont, dates comprises. Ajouter une lune ne doit pas
 * dépendre d'une fiche de sonde que le NSSDCA refuse ce jour-là (Cassini, 2026-12-29).
 */
const chosen = process.argv.includes('--sections')
  ? process.argv[process.argv.indexOf('--sections') + 1].split(',')
  : Object.keys(READERS);
for (const name of chosen)
  if (!READERS[name]) throw new Error(`section inconnue : ${name}`);
const sections = {};
for (const [name, read] of Object.entries(READERS))
  sections[name] = chosen.includes(name) ? await read() : PREVIOUS[name];

/**
 * UNE DATE PAR SECTION, ET ELLE EST DÉRIVÉE DES RÉPONSES, jamais de l'exécution. Une section
 * lue en deux fois porte les deux jours, et `articles` en est un cas RÉEL : six résumés arXiv,
 * la page Nature et le PDF d'Haumea lus le 2026-09-20, les deux articles ajoutés au lot 23 lus le
 * 2026-09-28. Une date unique pour dix sources était le mensonge de ce relevé ; une date unique
 * par section en serait un plus petit.
 *
 * Rien n'est écrit deux fois : ce tableau se DÉDUIT des sections, et `factSourceDates.test.ts`
 * le redéduit pour vérifier qu'il n'a pas dérivé. C'est aussi pourquoi le cas particulier hors
 * ligne a disparu : la date vient désormais du cache, donc une régénération sans réseau rend
 * exactement le même fichier, ce que le rattrapage d'avant ne faisait que simuler.
 */
const snapshot = assertEveryUrlDated({
  generatedBy: 'scripts/snapshot-fact-sources.mjs',
  retrieved: Object.fromEntries(
    Object.entries(sections).map(([name, section]) => [
      name,
      sectionDates(section),
    ])
  ),
  ...sections,
});
writeFileSync(OUT, `${JSON.stringify(snapshot, null, 2)}\n`);
console.log(`écrit ${OUT}`);
