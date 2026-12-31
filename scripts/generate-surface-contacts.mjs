#!/usr/bin/env node
/* global console, process */
/**
 * LES CONTACTS D'UNE SONDE AVEC UN CORPS, MESURÉS SUR LA TRAJECTOIRE (pages `/contacts/`,
 * lot 49, pas 3, 2026-10-15).
 *
 * CE QUI EST MESURÉ. Trois signatures, lues dans la trajectoire que sert Horizons et nulle part
 * ailleurs :
 *   - LE REPOS (petit corps) : la distance au centre CESSE DE VARIER. La trajectoire porte alors
 *     la sonde avec la surface qui tourne : vitesse radiale nulle à 2 mm/s près, pendant au moins
 *     trois secondes. Mesuré avant d'écrire une ligne : Rosetta sur 67P (2,0254 km du centre à
 *     10:39:34 UT le 2016-09-30, puis la distance ne bouge plus jusqu'à la fin de la trajectoire)
 *     et OSIRIS-REx sur Bennu (0,22425 km le 2020-10-20 de 21:50:11 à 21:50:17, puis la sonde
 *     repart). Le premier est une fin (`rest`), le second un contact bref (`touch`) ;
 *   - LE NIVEAU DE 1 BAR (planète géante, sans surface solide) : la sonde passe sous
 *     l'ellipsoïde de référence, rayons du noyau PCK de l'UAI et latitude planétocentrique au
 *     pôle de l'UAI à la date (`entry`). PIÈGE mesuré : Horizons PROLONGE l'arc de Cassini à
 *     travers Saturne jusqu'à 23 000 km du centre ; le minimum de distance n'est donc pas
 *     l'événement, le passage du niveau l'est ;
 *   - L'IMPACT (`impact`, 2026-12-24) : la sonde s'approche à plusieurs km/s, et une seconde plus
 *     tard elle est immobile sous le plus grand rayon du corps. Mesuré : DART sur Dimorphos,
 *     1,209 km du centre à 6,14478 km/s à 23:14:24 UT le 2022-09-26, puis 82 m et 1 cm/s à 23:14:25 ;
 *   - LE SOL D'UNE PLANÈTE ROCHEUSE (`ground`, 2026-12-24) : la sonde passe sous l'ellipsoïde de
 *     référence à pleine vitesse, et Horizons PROLONGE l'arc sous la surface puis tour après tour.
 *     MESSENGER sur Mercure : la trajectoire servie a été livrée le 2015-04-02, sa fin est donc une
 *     PRÉVISION, et l'écart avec l'impact que la mission a établi ensuite (`published`) est publié.
 *
 * LES TÉMOINS, d'une autre nature que le critère :
 *   - au repos, la vitesse de la sonde est celle d'un point de la surface : elle ne dépasse pas
 *     ω·r, ω étant la période de rotation de la FICHE du corps (`rotationSpeedKmS` publié) ;
 *   - au niveau de 1 bar, la vitesse relative à la planète en rotation (période et pôle du PCK)
 *     est petite devant la vitesse maximale atteinte juste avant (`peak`) : la trajectoire a
 *     RALENTI dans l'atmosphère, ce n'est pas une chute libre qui traverse une sphère. Quand elle ne
 *     ralentit pas (Galileo dans Jupiter), `peak` vaut `null` et la page dit que l'arc ignore
 *     l'atmosphère : l'instant reste celui du niveau, la vitesse n'est plus un témoin ;
 *   - à l'impact, le corps frappé CHANGE d'orbite : le saut de vitesse lu dans la trajectoire de
 *     Dimorphos (`impulses` du manifeste) tombe dans la même seconde (tenu par le test des pages).
 *
 * DÉTECTION, pour chaque rencontre du plan `src/config/flybyEncounters.json` (un départ, plus
 * proche à moins d'une heure du début, n'est pas examiné) : seules celles dont la distance la
 * plus proche du plan passe sous deux fois le plus grand rayon du corps sont lues (rayon du PCK,
 * sinon rayon du catalogue fois l'élongation mesurée du modèle de forme). Une rencontre que le
 * plan déclare non résolue est écartée avec sa raison (`unresolved`, Hayabusa2 à Ryugu).
 *
 * Écrit `src/seo/surfaceContacts.json`. `--offline` (cache `.cache/surface-contacts/`), `--check`.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sameIgnoringReadDates } from './drift-compare.mjs';
import {
  horizonsRelative,
  norm,
  OutsideCoverage,
} from './horizons-relative.mjs';
import { REGISTRY_CONFIG } from './lib/registry-config.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = join(ROOT, '.cache', 'surface-contacts');
const OUT = join(ROOT, 'src/seo/surfaceContacts.json');
const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;
/** Vitesse radiale tenue pour nulle : 2 mm/s (OSIRIS-REx posée : 0,8 à 1,1 mm/s). */
const REST_KMS = 2e-6;
/** Un repos dure au moins trois secondes : un demi-tour de manœuvre en passe moins d'une. */
const REST_SECONDS = 3;

/**
 * Les impacts, DÉCLARÉS : la lune d'un petit corps n'est pas dans le plan des rencontres (qui suit
 * les planètes et les petits corps), et le fichier de la sonde s'arrête sur l'événement cherché.
 */
const IMPACTS = [{ probe: 'dart', body: 'dimorphos' }];

/** Les chutes sur une planète rocheuse, DÉCLARÉES avec l'impact que la mission a publié après coup. */
const GROUND = [
  {
    probe: 'messenger',
    body: 'mercury',
    published: {
      at: '2015-04-30T19:26:01Z',
      latitudeDeg: 54.4398,
      longitudeDeg: 210.1205,
      name: 'NASA Photojournal PIA19497',
      url: 'https://science.nasa.gov/photojournal/best-determination-of-messengers-impact-location/',
      asOf: '2026-12-24',
    },
  },
];

/**
 * Atterrissages dont Horizons sert une PRÉVISION, lu dans son en-tête le 2026-12-30. Perseverance : fichier `edl-landed.v0.1`, page révisée le
 * jour de l'atterrissage et disant encore « in flight ». Il pose le rover à 18,57° N, 77,68° E, une quinzaine de kilomètres à côté du site
 * atteint, et deux minutes trop tôt. Curiosity et InSight, eux, ont la reconstitution d'après l'atterrissage.
 */
const FORECAST_LANDINGS = new Set(['perseverance/mars']);

const argv = process.argv.slice(2);
const OFFLINE = argv.includes('--offline');
const CHECK = argv.includes('--check');

const plan = JSON.parse(
  readFileSync(join(ROOT, 'src/config/flybyEncounters.json'), 'utf8')
);
const { targets, centers } = JSON.parse(
  readFileSync(join(ROOT, 'scripts/validation-targets.json'), 'utf8')
);
const snapshot = JSON.parse(
  readFileSync(join(ROOT, 'src/config/factSources.snapshot.json'), 'utf8')
);
const fiche = (id) =>
  JSON.parse(
    readFileSync(join(ROOT, `src/registry/entities/${id}.json`), 'utf8')
  );

// ─────────────────────────── le catalogue, le pôle ───────────────────────────

const { createServer } = await import('vite');
const loader = await createServer({
  configFile: REGISTRY_CONFIG,
  logLevel: 'error',
  appType: 'custom',
  optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  resolve: { alias: { '@': join(ROOT, 'src') } },
  root: ROOT,
});
const { CELESTIAL_CONFIG } = await loader.ssrLoadModule(
  '/src/config/bodies.ts'
);
const { flattenBodies } = await loader.ssrLoadModule('/src/config/catalog.ts');
const {
  spinAngularMomentum,
  equatorialToEcliptic,
  centuriesFromJ2000,
  iauPoleDeg,
  iauMeridianDeg,
} = await loader.ssrLoadModule('/src/core/iauPole.ts');
const { northPoleEquatorial, primeMeridianEquatorial } =
  await loader.ssrLoadModule('/src/core/bodyRotation.ts');
const { jdTdbFromDate } = await loader.ssrLoadModule('/src/core/timeScale.ts');
await loader.close();
const catalogue = new Map(flattenBodies(CELESTIAL_CONFIG));
const naif = snapshot.naifRotation;

/** Planète géante : la fiche du NSSDCA ne publie de sa pression « de surface » qu'une borne. */
const isGiant = (id) =>
  snapshot.nssdca.bodies[id]?.surfacePressure?.lowerBound === true;

/** Le plus grand rayon du corps, en km : PCK, sinon catalogue fois l'élongation du modèle. */
function largestRadiusKm(id) {
  const radii = naif.bodies[id]?.radiiKm;
  if (radii) return Math.max(...radii);
  const radius = catalogue.get(id)?.realData?.radiusKm;
  if (!(radius > 0)) return null;
  // Le modèle vit dans `elements` pour un petit corps, dans `config` pour une lune (Dimorphos).
  const { elements, config } = fiche(id);
  return (
    radius * (elements?.model?.extentRatio ?? config?.model?.extentRatio ?? 1)
  );
}

/** Période de rotation de la fiche, en heures (`null` si elle n'en publie pas). */
const rotationHours = (id) => {
  const value = fiche(id).facts?.rotationPeriod?.value;
  // Une planète porte sa période dans ses éléments (`$rotationHours`), un petit corps dans son fait.
  const hours = value ?? fiche(id).config?.rotationSpeed?.$rotationHours;
  return typeof hours === 'number' ? Math.abs(hours) : null;
};

const { relative } = horizonsRelative({
  cacheDir: CACHE_DIR,
  offline: OFFLINE,
  targets,
  centers,
  fallbackToDifference: true,
});

const dot = (a, b) => a.reduce((sum, x, i) => sum + x * b[i], 0);
const cross = (a, b) => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
const radialSpeed = (row) => dot(row.p, row.v) / norm(row.p);
const iso = (ms) => new Date(ms).toISOString().replace('.000Z', 'Z');
const round = (x, digits) => Math.round(x * 10 ** digits) / 10 ** digits;

/** Lecture tolérante à la fin de couverture : la fenêtre se raccourcit par pas d'une heure. */
async function readUntilCovered(probe, body, fromMs, toMs, step) {
  for (let end = toMs; end > fromMs; end -= HOUR) {
    try {
      return await relative(probe, body, fromMs, end, step);
    } catch (error) {
      if (!(error instanceof OutsideCoverage)) throw error;
    }
  }
  throw new Error(`${probe} / ${body} : rien de servi après ${iso(fromMs)}`);
}

/** Lecture à la seconde entre deux instants (Horizons : pas « N » = N intervalles). */
const seconds = (probe, body, fromMs, toMs) =>
  relative(
    probe,
    body,
    fromMs,
    toMs,
    String(Math.round((toMs - fromMs) / 1000))
  );

/** Premier indice d'une suite d'au moins `REST_SECONDS` échantillons immobiles, ou −1. */
function firstRest(rows) {
  for (let i = 0; i + REST_SECONDS <= rows.length; i++)
    if (
      rows
        .slice(i, i + REST_SECONDS)
        .every((r) => Math.abs(radialSpeed(r)) < REST_KMS)
    )
      return i;
  return -1;
}

/**
 * Latitude et longitude EST (planétocentriques) d'une position, par le modèle de rotation du corps ; `{}` sans modèle publié. Le méridien
 * se compte en TDB : l'oublier décale de 1,2° sur Éros. TÉMOINS : les atterrisseurs de Mars, dont la position publiée vient d'une photo (`landingSites.test.ts`).
 */
function placeOf(body, row) {
  const known = naif.bodies[body];
  if (!known?.rotation) return {};
  const t = (jdTdbFromDate(new Date(row.at)) - 2_451_545) / 36_525;
  const angles = naif.systems[known.system] ?? [];
  // Le relevé écrit `null` là où le noyau ne publie pas de terme.
  const model = Object.fromEntries(
    Object.entries(known.rotation).filter(([, value]) => value !== null)
  );
  const { raDeg, decDeg } = iauPoleDeg(model, angles, t);
  const axis = ({ x, y, z }) => equatorialToEcliptic([x, y, z]);
  const z = axis(northPoleEquatorial(raDeg, decDeg));
  const x = axis(
    primeMeridianEquatorial(
      raDeg,
      decDeg,
      iauMeridianDeg(model, angles, t * 36_525)
    )
  );
  const degrees = (radians) => (radians * 180) / Math.PI;
  const longitude = degrees(Math.atan2(dot(row.p, cross(z, x)), dot(row.p, x)));
  return {
    latitudeDeg: round(degrees(Math.asin(dot(row.p, z) / norm(row.p))), 2),
    longitudeEastDeg: round((longitude + 360) % 360, 2),
  };
}

// ─────────────────────────── le repos sur un petit corps ───────────────────────────

async function restOn(probe, body, enc, largest) {
  const fromMs = Date.parse(enc.from);
  // Un atterrissage : la rencontre du plan peut se fermer AVANT le sol (Curiosity, trois minutes), son segment va jusqu'à la fin du fichier.
  const toMs =
    enc.segment?.kind === 'flyby'
      ? Math.max(
          Date.parse(enc.to),
          Date.parse(`${enc.segment.to.replace(' ', 'T')}:00Z`) - 2 * MINUTE
        )
      : Date.parse(enc.to);
  const closest = Date.parse(enc.closestAt);
  // La minute : deux jours avant le plus proche du plan, plus tôt si la sonde y est déjà posée
  // (au repos, le « plus proche » du plan tombe n'importe où dans la pose).
  let start = Math.max(fromMs, closest - 2 * DAY);
  const end = Math.min(toMs, closest + 2 * HOUR);
  let minutes = await relative(probe, body, start, end, '1m');
  while (start > fromMs && Math.abs(radialSpeed(minutes.rows[0])) < REST_KMS) {
    start = Math.max(fromMs, start - 2 * DAY);
    minutes = await relative(probe, body, start, end, '1m');
  }
  const rows = minutes.rows;
  const candidates = new Set();
  const firstStill = rows.findIndex(
    (r, i) =>
      i + 1 < rows.length &&
      Math.abs(radialSpeed(r)) < REST_KMS &&
      Math.abs(radialSpeed(rows[i + 1])) < REST_KMS
  );
  if (firstStill >= 0) candidates.add(rows[firstStill].at);
  candidates.add(rows.reduce((a, r) => (norm(r.p) < norm(a.p) ? r : a)).at);
  for (const at of [...candidates].sort((a, b) => a - b)) {
    const table = await seconds(probe, body, at - 90_000, at + 90_000);
    const k = firstRest(table.rows);
    if (k < 0) continue;
    const contact = table.rows[k];
    if (norm(contact.p) > largest) continue;
    // Jusqu'où le repos dure : à la seconde dans la table, puis à la minute jusqu'à la fin de
    // la rencontre si la table s'achève encore au repos.
    let last = k;
    while (
      last + 1 < table.rows.length &&
      Math.abs(radialSpeed(table.rows[last + 1])) < REST_KMS
    )
      last++;
    let kind = 'touch';
    let leftAt = table.rows[last].at;
    if (last === table.rows.length - 1) {
      const after = await relative(probe, body, contact.at, toMs, '10m');
      const moving = after.rows.find(
        (r) => Math.abs(radialSpeed(r)) >= REST_KMS
      );
      if (moving)
        throw new Error(
          `${probe} / ${body} : un repos de plus de 90 s qui s'achève avant la fin (${iso(moving.at)}), forme non traitée`
        );
      kind = 'rest';
      leftAt = null;
    }
    const hours = rotationHours(body);
    const distanceKm = norm(contact.p);
    return {
      probe,
      body,
      kind,
      at: iso(contact.at),
      sceneAt: iso(contact.at),
      restSeconds: leftAt === null ? null : (leftAt - contact.at) / 1000,
      distanceKm: round(distanceKm, 5),
      ...placeOf(body, contact),
      speedKmS: round(norm(contact.v), 8),
      rotationSpeedKmS:
        hours === null
          ? null
          : round((2 * Math.PI * distanceKm) / (hours * 3600), 8),
      solution: table.solution ?? null,
      measuredFrom: table.measuredFrom,
      retrieved: [minutes.retrieved, table.retrieved].sort().at(-1),
    };
  }
  return null;
}

// ─────────────────────────── l'ellipsoïde de référence d'une planète ───────────────────────────

/** Altitude, latitude et vitesse relative à la planète en rotation, par le modèle de l'UAI (noyau PCK). */
function geometryAbove(body) {
  const [a, , c] = naif.bodies[body].radiiKm;
  const rotation = naif.bodies[body].rotation;
  const angles = naif.systems[naif.bodies[body].system] ?? [];
  return (row) => {
    const t = centuriesFromJ2000(new Date(row.at));
    const spin = equatorialToEcliptic(spinAngularMomentum(rotation, angles, t));
    const r = norm(row.p);
    const sinLat = dot(row.p, spin) / r;
    const cosLat = Math.sqrt(1 - sinLat * sinLat);
    const surface = 1 / Math.hypot(cosLat / a, sinLat / c);
    const omega = (Math.abs(rotation.pmRateDegPerDay) * Math.PI) / 180 / 86_400;
    const carried = cross(
      spin.map((x) => x * omega),
      row.p
    );
    return {
      altitudeKm: r - surface,
      latitudeDeg: (Math.asin(sinLat) * 180) / Math.PI,
      relativeKmS: norm(row.v.map((x, i) => x - carried[i])),
    };
  };
}

// ─────────────────────────── le niveau de 1 bar d'une géante ───────────────────────────

async function entryInto(probe, body, enc) {
  const geometry = geometryAbove(body);
  const closest = Date.parse(enc.closestAt);
  const minutes = await readUntilCovered(
    probe,
    body,
    closest - 3 * HOUR,
    closest + HOUR,
    '1m'
  );
  const k = minutes.rows.findIndex((row) => geometry(row).altitudeKm <= 0);
  if (k <= 0) return null;
  const table = await seconds(
    probe,
    body,
    minutes.rows[k - 1].at,
    minutes.rows[k].at
  );
  const s = table.rows.findIndex((row) => geometry(row).altitudeKm <= 0);
  const crossing = table.rows[s];
  const at = geometry(crossing);
  const before = minutes.rows.slice(0, k);
  // À moins d'un rayon de la surface seulement : loin de la planète, le repère tournant donne à toute sonde une grande
  // vitesse (Galileo, 63,5 km/s à 322 000 km de Jupiter), qui ne dit rien d'un freinage.
  const radius = norm(crossing.p);
  const peak = before
    .filter((row) => geometry(row).altitudeKm < radius)
    .reduce((best, row) =>
      geometry(row).relativeKmS > geometry(best).relativeKmS ? row : best
    );
  return {
    probe,
    body,
    kind: 'entry',
    at: iso(crossing.at),
    // La sonde n'est plus dessinée sous le niveau : la scène s'ouvre une minute avant.
    sceneAt: iso(crossing.at - MINUTE),
    distanceKm: round(norm(crossing.p), 3),
    latitudeDeg: round(at.latitudeDeg, 3),
    relativeSpeedKmS: round(at.relativeKmS, 5),
    // Encore en train d'accélérer à la dernière minute : l'arc servi n'a pas d'atmosphère.
    peak:
      peak === before.at(-1)
        ? null
        : {
            at: iso(peak.at),
            relativeSpeedKmS: round(geometry(peak).relativeKmS, 5),
            altitudeKm: round(geometry(peak).altitudeKm, 1),
          },
    solution: table.solution ?? null,
    measuredFrom: table.measuredFrom,
    retrieved: [minutes.retrieved, table.retrieved].sort().at(-1),
  };
}

// ─────────────────────────── l'impact ───────────────────────────

/** Fin du fichier livré d'une sonde, à la seconde ronde qui la précède (TDB lu comme UT : une minute de plus). */
const manifest = JSON.parse(
  readFileSync(join(ROOT, 'public/assets/ephemerides/manifest.json'), 'utf8')
).bodies;

function fileEndMs(probe) {
  const { startJdTdb, stepDays, sampleCount } = manifest[probe];
  return (
    Math.round(
      (startJdTdb + stepDays * (sampleCount - 1) - 2_440_587.5) * 86_400
    ) * 1000
  );
}

async function impactOn(probe, body, largest) {
  const endMs = fileEndMs(probe);
  const table = await seconds(probe, body, endMs - 5 * MINUTE, endMs + MINUTE);
  const k = firstRest(table.rows);
  if (k <= 0) throw new Error(`${probe} / ${body} : aucun arrêt lisible`);
  const [before, after] = [table.rows[k - 1], table.rows[k]];
  if (norm(after.p) > largest)
    throw new Error(
      `${probe} / ${body} : arrêt à ${norm(after.p)} km du centre, hors du corps (${largest} km) le ${iso(after.at)}`
    );
  // Un arrêt en moins d'une seconde depuis plus de 100 m/s n'est pas une pose.
  if (norm(before.v) < 0.1)
    throw new Error(`${probe} / ${body} : approche trop lente pour un impact`);
  return {
    probe,
    body,
    kind: 'impact',
    // La dernière seconde de l'approche : l'arrêt tombe entre elle et la suivante.
    at: iso(before.at),
    sceneAt: iso(before.at - MINUTE),
    distanceKm: round(norm(after.p), 5),
    speedKmS: round(norm(before.v), 5),
    solution: table.solution ?? null,
    measuredFrom: table.measuredFrom,
    retrieved: table.retrieved,
  };
}

// ─────────────────────────── le sol d'une planète rocheuse ───────────────────────────

const MONTHS = 'JanFebMarAprMayJunJulAugSepOctNovDec';

/** Le jour où la trajectoire servie a été LIVRÉE, lu dans l'en-tête d'Horizons (relevé des faits). */
function providedOn(probe) {
  const text = snapshot.horizonsObjectData[probe]?.text ?? '';
  const found =
    /Trajectory provided by [^.]*? on ([A-Z][a-z]{2}) (\d{2}), (\d{4})/.exec(
      text
    );
  if (!found)
    throw new Error(
      `${probe} : date de livraison absente de l'en-tête Horizons`
    );
  const month = MONTHS.indexOf(found[1]) / 3 + 1;
  return `${found[3]}-${String(month).padStart(2, '0')}-${found[2]}`;
}

async function groundOn({ probe, body, published }) {
  const geometry = geometryAbove(body);
  const endMs = fileEndMs(probe);
  const table = await seconds(probe, body, endMs - 5 * MINUTE, endMs + MINUTE);
  const k = table.rows.findIndex((row) => geometry(row).altitudeKm <= 0);
  if (k <= 0) throw new Error(`${probe} / ${body} : aucun passage sous le sol`);
  const crossing = table.rows[k];
  const at = geometry(crossing);
  return {
    probe,
    body,
    kind: 'ground',
    at: iso(crossing.at),
    // La sonde n'est plus dessinée sous le sol : la scène s'ouvre une minute avant.
    sceneAt: iso(crossing.at - MINUTE),
    distanceKm: round(norm(crossing.p), 3),
    latitudeDeg: round(at.latitudeDeg, 3),
    speedKmS: round(at.relativeKmS, 5),
    predictedOn: providedOn(probe),
    published,
    solution: table.solution ?? null,
    measuredFrom: table.measuredFrom,
    retrieved: table.retrieved,
  };
}

// ─────────────────────────── la mesure ───────────────────────────

const contacts = [];
const excluded = [];
for (const enc of plan.encounters) {
  const { probe, planet: body } = enc;
  if (Date.parse(enc.closestAt) - Date.parse(enc.from) < HOUR) continue;
  if (enc.unresolved) {
    if (!excluded.some((e) => e.probe === probe && e.body === body))
      excluded.push({ probe, body, reason: 'unresolved' });
    continue;
  }
  if (FORECAST_LANDINGS.has(`${probe}/${body}`)) {
    excluded.push({ probe, body, reason: 'forecast' });
    continue;
  }
  const largest = largestRadiusKm(body);
  if (largest === null) throw new Error(`aucun rayon pour ${body}`);
  if (enc.closestKm > 2 * largest) continue;
  const found = isGiant(body)
    ? await entryInto(probe, body, enc)
    : await restOn(probe, body, enc, largest);
  if (found) contacts.push(found);
}

for (const { probe, body } of IMPACTS)
  contacts.push(await impactOn(probe, body, largestRadiusKm(body)));
for (const fall of GROUND) contacts.push(await groundOn(fall));

contacts.sort((a, b) => a.at.localeCompare(b.at));
excluded.sort((a, b) =>
  `${a.probe}/${a.body}`.localeCompare(`${b.probe}/${b.body}`)
);
const output = `${JSON.stringify(
  {
    $comment:
      'Écrit par `pnpm contacts:generate` (scripts/generate-surface-contacts.mjs), jamais à la main. Contacts d’une sonde avec un corps lus sur la trajectoire servie par Horizons, à la seconde : `rest`, la distance au centre cesse de varier jusqu’à la fin de la trajectoire ; `touch`, elle cesse de varier quelques secondes puis la sonde repart ; `entry`, la sonde passe sous le niveau de 1 bar d’une planète géante (ellipsoïde du noyau PCK, pôle de l’UAI) ; `impact`, la sonde passe en une seconde de sa vitesse d’approche (`speedKmS`) à l’immobilité sur le corps (`distanceKm`) ; `ground`, la sonde passe à pleine vitesse sous l’ellipsoïde de référence d’une planète rocheuse, sur une trajectoire livrée AVANT l’événement (`predictedOn`), en regard de l’impact publié ensuite (`published`). `latitudeDeg` et `longitudeEastDeg` d’un repos : le lieu, planétocentrique, par le modèle de rotation du corps. Témoins : `rotationSpeedKmS`, vitesse d’un point de la surface à cette distance par la période de la fiche ; `peak`, la plus grande vitesse relative à la planète en rotation avant le passage, `null` quand l’arc servi ne ralentit pas dans l’atmosphère. `excluded` : unresolved, trajectoire servie non résolue près du corps ; forecast, Horizons y sert une prévision d’avant l’atterrissage.',
    source:
      'NASA/JPL Horizons, CENTER 500@<corps> (différence de deux vecteurs héliocentriques quand le corps n’est pas un centre), ECLIPTIC J2000, VEC_CORR NONE, UT ; rayons et pôles du noyau PCK de l’UAI (relevé des faits) ; périodes de rotation des fiches de Galaxy',
    contacts,
    excluded,
  },
  null,
  2
)}\n`;

if (CHECK) {
  const shipped = existsSync(OUT) ? readFileSync(OUT, 'utf8') : '';
  if (!sameIgnoringReadDates(shipped, output)) {
    console.error(`${OUT} a dérivé : relancer pnpm contacts:generate`);
    process.exit(1);
  }
  console.log(`${contacts.length} contacts, à jour`);
} else {
  writeFileSync(OUT, output);
  for (const c of contacts)
    console.log(
      `${c.at}  ${c.kind}  ${c.probe} / ${c.body}  ${c.distanceKm} km  ${c.kind === 'impact' ? `${c.speedKmS} km/s à l'approche` : c.kind === 'ground' ? `${c.speedKmS} km/s à ${c.latitudeDeg}°, publié ${c.published.at}` : c.kind === 'entry' ? `${c.relativeSpeedKmS} km/s relatif, ${c.peak ? `pic ${c.peak.relativeSpeedKmS} à ${c.peak.at}` : 'sans freinage'}` : `${c.speedKmS} km/s ≤ ${c.rotationSpeedKmS} ; repos ${c.restSeconds ?? '∞'} s`}`
    );
  for (const e of excluded)
    console.log(`écarté  ${e.probe} / ${e.body}  ${e.reason}`);
}
