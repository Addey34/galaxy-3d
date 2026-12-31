#!/usr/bin/env node
/* global console, process, fetch, setTimeout, URLSearchParams */
/**
 * L'ÉCART DES SONDES PENDANT LEURS RENCONTRES PLANÉTAIRES (ligne 45.10, 2026-10-11).
 *
 * POURQUOI CET OUTIL EXISTE. `pnpm ephemeris:validate` tire 48 dates par sonde sur toute sa
 * couverture, et aucune ne tombe sur un survol, qui dure quelques heures : il annonçait 0,1 à
 * 19 km pour des sondes que l'application plaçait à 59 000 km de leur vraie position au survol
 * de la Terre (JUICE, 2024-08-20). Une validation à dates fixes ne voit pas un événement
 * rapide. Celui-ci mesure là où l'interpolation casse, c'est-à-dire dans la sphère d'influence
 * d'une planète, où la trajectoire tourne en quelques heures autour d'elle.
 *
 * TROIS TEMPS, sans aucune date saisie :
 *   1. DÉTECTION. La trajectoire VRAIE de chaque sonde (Horizons, pas de 6 h, toute la
 *      couverture du binaire livré) est confrontée à chaque planète ; une RENCONTRE est un
 *      intervalle passé dans sa sphère d'influence de Laplace, a·(m/M☉)^(2/5), masses et
 *      distances lues au catalogue. Un PETIT CORPS (2026-10-11 au soir) se rencontre dans sa
 *      sphère de Hill, et sa phase se planifie autrement : sonde MOINS corps dessiné, ancres
 *      autour des manœuvres, segments de DÉTAIL là où elles se suivent à quelques heures
 *      (cf. `planAroundManoeuvres` et `docs/ARCHITECTURE.md` § « Les phases autour des petits
 *      corps »). Détecter sur la vérité et non sur l'interpolation livrée,
 *      c'est ne pas manquer une rencontre que l'application rate justement.
 *   2. MESURE. Sur chaque rencontre élargie d'un jour de part et d'autre, Horizons au pas de
 *      10 min (60 min au-delà de 20 jours, c'est-à-dire les années de Juno et de Cassini en
 *      orbite) contre la position que le service de PRODUCTION sert (`getHeliocentricAU`, qui
 *      compose un segment quand il y en a un). L'écart se rapporte à la distance VRAIE de la
 *      sonde à la planète, parce que c'est ce qui se voit : 10 000 km d'écart ne se voient
 *      pas à 2 millions de km de Jupiter, ils mettent la sonde de l'autre côté de la Terre.
 *   3. TÉMOIN. Aux NŒUDS du binaire livré, l'écart doit être nul (au plancher de l'arrondi) :
 *      un écart non nul y dénoncerait un défaut de MESURE (repère, centre, échelle de temps),
 *      pas d'interpolation. C'est ce témoin qui a démasqué la première mesure de la ligne
 *      45.10, fausse d'une unité astronomique (repère de scène contre écliptique).
 *
 * Écrit `src/config/flybyEncounters.json` (`--write`) : la liste des rencontres, ce qui a été
 * mesuré sur chacune, et des vecteurs de référence que `src/config/flybyAccuracy.test.ts`
 * confronte au service réel dans `pnpm verify`, sans réseau. Le générateur
 * (`pnpm ephemeris:generate`) y LIT les rencontres pour lesquelles il écrit un segment.
 *
 * Réponses Horizons en cache dans `.cache/flyby-accuracy/` ; `--offline` refuse le réseau.
 * `--only <sonde,…>` limite la mesure. Avec `--write`, les rencontres des AUTRES sondes sont reprises du
 * relevé en place, à condition que leur fichier n'ait pas changé depuis (`files` du relevé, sinon refus) :
 * ajouter une sonde ne remesure plus les vingt autres (7 s au lieu de dix minutes). Témoin, le relevé
 * complet du 2026-12-24 : mêmes 102 rencontres, même plan. Seule différence, il ajoute aux sondes dont les
 * segments sont livrés depuis leur dernier relevé le vecteur de contrôle du pire écart servi. Quand c'est le
 * fichier d'un CORPS rencontré qui change, nommer les sondes qui l'approchent.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GeoMoon } from 'astronomy-engine';
import { REGISTRY_CONFIG } from './lib/registry-config.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const CACHE_DIR = join(ROOT, '.cache', 'flyby-accuracy');
const OUT = join(ROOT, 'src/config/flybyEncounters.json');
const API = 'https://ssd.jpl.nasa.gov/api/horizons.api';
const KM_PER_AU = 149_597_870.7;
const MS_PER_DAY = 86_400_000;
const UNIX_EPOCH_JD = 2440587.5;
/** Masse du Soleil (kg), pour la sphère d'influence de Laplace : seul RAPPORT de masses. */
const SUN_MASS_KG = 1.98847e30;

/** Pas de la détection : un survol passe au moins une demi-journée dans la sphère. */
const DETECT_STEP_MINUTES = 360;
/** Pas de la mesure, et au-delà de quelle durée de rencontre on passe au pas long. */
const FINE_STEP_MINUTES = 10;
const LONG_STEP_MINUTES = 30;
const LONG_ENCOUNTER_DAYS = 20;
/**
 * Pas candidats d'un segment, du plus grossier au plus fin. Le générateur n'accepte qu'un
 * entier de minutes (`stepSize`), ce que sont tous ceux-ci.
 */
const SEGMENT_STEPS_MINUTES = [720, 360, 240, 180, 120, 60, 30, 20, 10];
/**
 * Au-delà, l'intervalle à couvrir n'est plus un survol mais une phase EN ORBITE (Juno autour
 * de Jupiter, Cassini autour de Saturne : des années, des périapses toutes les quelques
 * semaines). Son segment se planifie de même, mais ses pas candidats s'arrêtent à 3 h : en
 * dessous il coûterait des mégaoctets, et le terme J2 de la propagation (pas 2, 2026-10-11)
 * est ce qui le rend possible.
 */
const ORBITAL_PHASE_DAYS = 60;
const ORBITAL_STEPS_MINUTES = [720, 360, 240, 180];
/** Vecteurs de référence gardés par rencontre pour la garde hors ligne. */
const MAX_REFERENCES = 12;
/** Périapses gardés au plus par phase EN ORBITE (cf. le choix des références). */
const MAX_ORBIT_PERIAPSES = 1000;
/** Marge de chaque côté d'une rencontre, en jours. */
const MARGIN_DAYS = 1;
/** Horizons plafonne une réponse vers 90 000 lignes ; on reste loin dessous. */
const MAX_ROWS = 40_000;
/**
 * La borne : écart sous 1 % de la distance vraie à la planète, à chaque instant mesuré. À
 * 1 %, une sonde à 13 000 km du centre de la Terre est placée à 130 km près, soit moins
 * qu'un pixel pour un globe qui remplit l'écran.
 */
const MAX_SHARE = 0.01;
/**
 * Ce que le pas d'un segment doit tenir, en SIMULATION : la moitié de la borne. La marge couvre
 * ce que le relevé ne voit pas (les instants entre ses échantillons de 10 min, une solution
 * d'Horizons raffinée depuis), et c'est ce chiffre que les pages publient.
 */
const SEGMENT_SHARE = MAX_SHARE / 2;

const argv = process.argv.slice(2);
const option = (flag) => {
  const i = argv.indexOf(flag);
  return i === -1 ? null : argv[i + 1];
};
const ONLY = option('--only')?.split(',').filter(Boolean) ?? null;
const OFFLINE = argv.includes('--offline');
const WRITE = argv.includes('--write');

const manifest = JSON.parse(
  readFileSync(join(ROOT, 'public/assets/ephemerides/manifest.json'), 'utf8')
);
const order = JSON.parse(
  readFileSync(join(ROOT, 'src/registry/spacecraft/order.json'), 'utf8')
).order;
const { targets, centers } = JSON.parse(
  readFileSync(join(ROOT, 'scripts/validation-targets.json'), 'utf8')
);

/** Le relevé en place, dont `--write --only` reprend les autres sondes ; `null` pour un relevé complet. */
const carried = WRITE && ONLY ? JSON.parse(readFileSync(OUT, 'utf8')) : null;
if (carried)
  for (const probe of order)
    if (
      !ONLY.includes(probe) &&
      carried.files[probe] !== manifest.bodies[probe]?.file
    )
      throw new Error(
        `--write --only : le relevé en place ne couvre pas le fichier actuel de ${probe}, à nommer aussi`
      );

// ─────────────────────────── Horizons, avec cache disque ───────────────────────────

let apiCalls = 0;
let cacheHits = 0;

const isoOfJd = (jd) =>
  new Date((jd - UNIX_EPOCH_JD) * MS_PER_DAY)
    .toISOString()
    .slice(0, 16)
    .replace('T', ' ');

async function horizonsText(params, label) {
  const url = `${API}?${new URLSearchParams({ format: 'text', ...params })}`;
  const key = createHash('sha256').update(url).digest('hex').slice(0, 32);
  const file = join(CACHE_DIR, `${key}.txt`);
  if (existsSync(file)) {
    cacheHits++;
    return readFileSync(file, 'utf8');
  }
  if (OFFLINE)
    throw new Error(`--offline : réponse absente du cache (${label})`);
  let text = '';
  let answered = false;
  for (let attempt = 0; !answered && attempt < 5; attempt++) {
    if (attempt > 0)
      await new Promise((r) => setTimeout(r, 1000 * 2 ** attempt));
    const response = await fetch(url).catch(() => null);
    text = (await response?.text().catch(() => '')) ?? '';
    // Une fin de couverture est une réponse, pas une panne : inutile d'insister.
    answered =
      Boolean(response?.ok) &&
      (text.includes('$$SOE') || text.includes('No ephemeris for target'));
  }
  // Une page d'erreur ne se garde pas : relue au passage suivant, elle arrêterait la mesure pour toujours (Wind, 2026-12-30).
  if (!answered)
    throw new Error(
      `Horizons ne répond pas (${label}) : ${text.slice(0, 300)}`
    );
  apiCalls++;
  mkdirSync(CACHE_DIR, { recursive: true });
  writeFileSync(file, text);
  return text;
}

/** Vecteurs héliocentriques en km, écliptique J2000, dates UT (comme l'application). */
async function truth(
  command,
  expect,
  startJd,
  stopJd,
  stepMinutes,
  timeList,
  centerId = '10'
) {
  const params = {
    COMMAND: `'${command}'`,
    OBJ_DATA: 'NO',
    MAKE_EPHEM: 'YES',
    EPHEM_TYPE: 'VECTORS',
    CENTER: `'500@${centerId}'`,
    REF_PLANE: 'ECLIPTIC',
    REF_SYSTEM: 'ICRF',
    OUT_UNITS: 'KM-S',
    VEC_TABLE: '1',
    VEC_CORR: 'NONE',
    CSV_FORMAT: 'YES',
    TIME_DIGITS: 'FRACSEC',
  };
  if (timeList) {
    // Les nœuds du binaire sont datés en TDB : on les demande en TDB, sans conversion.
    Object.assign(params, {
      TIME_TYPE: 'TDB',
      TLIST: timeList.map((jd) => jd.toFixed(9)).join(' '),
      TLIST_TYPE: 'JD',
    });
  } else {
    Object.assign(params, {
      TIME_TYPE: 'UT',
      START_TIME: `'${isoOfJd(startJd)}'`,
      STOP_TIME: `'${isoOfJd(stopJd)}'`,
      STEP_SIZE: `'${stepMinutes} m'`,
    });
  }
  const text = await horizonsText(params, `${command} ${isoOfJd(startJd)}`);
  // La couverture qu'Horizons sert AUJOURD'HUI peut être plus courte que celle du binaire
  // livré (Juno : fichier jusqu'au 2028-09-29, Horizons jusqu'au 2028-09-02 le 2026-10-11).
  const bound =
    /No ephemeris for target "[^"]*" (after|prior to) A\.D\. (\d{4})-([A-Z]{3})-(\d{2}) (\d{2}):(\d{2})/.exec(
      text
    );
  if (bound) {
    const [, side, y, mon, d, h, mi] = bound;
    const month = 'JANFEBMARAPRMAYJUNJULAUGSEPOCTNOVDEC'.indexOf(mon) / 3;
    const ms = Date.UTC(Number(y), month, Number(d), Number(h), Number(mi));
    throw Object.assign(
      new Error(
        `couverture Horizons ${side} ${isoOfJd(ms / MS_PER_DAY + UNIX_EPOCH_JD)}`
      ),
      {
        coverage: { side, jd: ms / MS_PER_DAY + UNIX_EPOCH_JD },
      }
    );
  }
  // Horizons sert ses refus en HTTP 200 : le nom rendu se vérifie, comme au générateur.
  const name = /Target body name:\s*([^{\n]+)/.exec(text)?.[1]?.trim() ?? '';
  if (!name.toLowerCase().includes(expect.toLowerCase()))
    throw new Error(
      `cible « ${command} » résolue en « ${name || 'rien'} », attendu « ${expect} »`
    );
  const soe = text.indexOf('$$SOE');
  const eoe = text.indexOf('$$EOE');
  if (soe < 0 || eoe <= soe)
    throw new Error(
      `bloc d'éphéméride absent pour « ${command} » (${isoOfJd(startJd)})`
    );
  return text
    .slice(soe + 5, eoe)
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => l.split(',').map((s) => s.trim()))
    .map((c) => ({
      jd: Number(c[0]),
      km: [Number(c[2]), Number(c[3]), Number(c[4])],
    }));
}

/** La même chose, découpée en tranches que Horizons accepte, raccords non dupliqués. */
/** Fins de couverture rencontrées, par commande Horizons : publiées dans le relevé. */
const coverageClips = {};

async function truthChunked(
  command,
  expect,
  startJd,
  stopJd,
  stepMinutes,
  centerId = '10'
) {
  const span = (MAX_ROWS * stepMinutes) / 1440;
  const rows = [];
  for (let from = startJd; from < stopJd; from += span) {
    let to = Math.min(stopJd, from + span);
    let part;
    try {
      part = await truth(
        command,
        expect,
        from,
        to,
        stepMinutes,
        null,
        centerId
      );
    } catch (error) {
      if (error.coverage?.side !== 'after') throw error;
      // On s'arrête une minute avant la fin servie, et on le DIT.
      to = error.coverage.jd - 1 / 1440;
      coverageClips[command] = isoOfJd(error.coverage.jd);
      if (to <= from) break;
      part = await truth(
        command,
        expect,
        from,
        to,
        stepMinutes,
        null,
        centerId
      );
      stopJd = to;
    }
    rows.push(
      ...(rows.length ? part.filter((r) => r.jd > rows.at(-1).jd + 1e-9) : part)
    );
  }
  return rows;
}

// ─────────────────────────── le service de PRODUCTION ───────────────────────────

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
const load = (p) => loader.ssrLoadModule(p);
const { CELESTIAL_CONFIG } = await load('/src/config/bodies.ts');
const { flattenBodies } = await load('/src/config/catalog.ts');
const { eclipticToScene, equatorialToScene } = await load(
  '/src/core/frames.ts'
);
const { jdTdbFromDate } = await load('/src/core/timeScale.ts');
const { horizonsServiceFromDisk } = await load(
  '/src/core/horizonsTestFixture.ts'
);
const { bodyDynamics } = await load('/src/config/gravity.ts');
const { oblatenessOf } = await load('/src/core/HorizonsEphemerisService.ts');
const { twoBodyResiduals, detectImpulses, decimateAroundImpulses } = await load(
  '/src/core/impulseDetection.ts'
);
const { SMALL_BODY_KINDS } = await load('/src/types.ts');
const { hillRadiusAU } = await load('/src/core/satellitePhases.ts');
const { MU_SUN_AU3_PER_DAY2 } = await load('/src/core/twoBodyPropagation.ts');

const catalogue = new Map(flattenBodies(CELESTIAL_CONFIG));
const service = horizonsServiceFromDisk();

/**
 * Les corps rencontrés, dérivés du catalogue et non listés. Une PLANÈTE se rencontre dans sa
 * sphère d'influence de Laplace. Un PETIT CORPS héliocentrique doté d'une masse, dans sa sphère
 * de Hill à sa distance du moment : celle de Laplace d'une comète fait quelques dizaines de km
 * (67P : 62 km, quand Rosetta l'a suivie de 10 à 1 500 km), et c'est le critère des phases
 * `satelliteOf` (`core/satellitePhases.ts`), qui le rencontre donc au même endroit.
 */
const planets = [...catalogue]
  .filter(
    ([, cfg]) =>
      cfg.kind === 'planet' ||
      (SMALL_BODY_KINDS.has(cfg.kind) &&
        cfg.frame !== 'parentRelative' &&
        cfg.realData?.massKg > 0)
  )
  .map(([name, cfg]) => {
    const radiusKm = cfg.realData.radiusKm;
    if (cfg.kind === 'planet') {
      const soiAU =
        cfg.realData.distanceAU *
        Math.pow(cfg.realData.massKg / SUN_MASS_KG, 0.4);
      return { name, radiusKm, sphereAU: () => soiAU };
    }
    const mu = (MU_SUN_AU3_PER_DAY2 * cfg.realData.massKg) / SUN_MASS_KG;
    return {
      name,
      radiusKm,
      sphereAU: (position) => hillRadiusAU(position.length(), mu),
    };
  });
/**
 * La LUNE (LRO, Danuri, GRAIL, 2026-12-29) : une sonde qui y tourne est aussi dans la sphère de la Terre, dix-neuf ans durant pour LRO.
 * Un instant passé dans la sphère de la Lune ne compte donc pas pour la Terre ; un simple passage (Artemis II, moins de deux jours) ne
 * coupe pas la rencontre terrestre, et le segment lunaire y est lu en premier (`_segmentAt`).
 */
const LUNAR_SPHERE_AU =
  catalogue.get('moon').realData.distanceAU *
  Math.pow(
    catalogue.get('moon').realData.massKg /
      catalogue.get('earth').realData.massKg,
    0.4
  );
/**
 * Les engins dont l'orbite autour de la Lune déborde de sa sphère à chaque tour : CAPSTONE (halo presque rectiligne, 73 000 km au plus loin, un
 * tour par semaine) et THEMIS-B et C (points de Lagrange L1 et L2 en 2010-2011, 84 000 km). La sphère nue coupait la première en 209 morceaux.
 * Élargie de 30 %, elle contient la boucle entière, et la phase est d'un seul tenant (mesuré le 2026-12-30).
 */
const WIDE_LUNAR_ORBITS = new Set(['capstone', 'themis-b', 'themis-c']);
const lunarReach = (probe) => (WIDE_LUNAR_ORBITS.has(probe) ? 1.3 : 1);
planets.push({
  name: 'moon',
  radiusKm: catalogue.get('moon').realData.radiusKm,
  sphereAU: () => LUNAR_SPHERE_AU,
});

/**
 * Distance minimale (UA) entre deux échantillons, le mouvement relatif pris RECTILIGNE : un
 * survol de petit corps traverse sa sphère de Hill en quelques minutes (Rosetta à Šteins,
 * 8,6 km/s), que le pas de détection de 6 h enjamberait.
 */
function closestBetween(a, b) {
  const d = b.clone().sub(a);
  const t = Math.min(1, Math.max(0, -a.dot(d) / (d.lengthSq() || 1)));
  return { distance: a.clone().addScaledVector(d, t).length(), t };
}

// Toutes les dates demandées tombent sur une minute entière : on rend la seconde exacte que
// les 9 décimales du JD arrondissent (« 00:13:59.999 »).
const dateOfUtJd = (jd) =>
  new Date(Math.round(((jd - UNIX_EPOCH_JD) * MS_PER_DAY) / 1000) * 1000);
const sceneOfKm = ([x, y, z]) =>
  eclipticToScene(x / KM_PER_AU, y / KM_PER_AU, z / KM_PER_AU);

/** Une `Date` dont le JD TDB vaut `jdTdb`, par l'échelle de temps de l'application. */
function dateOfTdbJd(jdTdb) {
  let date = dateOfUtJd(jdTdb);
  for (let i = 0; i < 4; i++)
    date = new Date(
      date.getTime() - (jdTdbFromDate(date) - jdTdb) * MS_PER_DAY
    );
  return date;
}

// ─────────────────────────────────── la mesure ───────────────────────────────────

const encounters = [];
const probes = ONLY ?? order;

for (const probe of probes) {
  const entry = manifest.bodies[probe];
  const target = targets[probe];
  if (!entry) throw new Error(`« ${probe} » n'a pas de binaire au manifeste`);
  if (!target)
    throw new Error(`« ${probe} » absent de scripts/validation-targets.json`);
  const startJd = entry.startJdTdb;
  const stopJd = entry.startJdTdb + (entry.sampleCount - 1) * entry.stepDays;

  // 1. Détection sur la vérité.
  const coarse = await truthChunked(
    target.command,
    target.expect,
    startJd + 0.01,
    stopJd - 0.01,
    DETECT_STEP_MINUTES
  );
  for (const planet of planets) {
    let open = null;
    let last = null;
    // Le passage le plus rapide de la rencontre, rapporté à sa distance : il fixe le pas de
    // la mesure (cf. `measureStepMinutes`).
    let fastest = Infinity;
    const close = () => {
      if (open === null) return;
      encounters.push({
        probe,
        planet: planet.name,
        fromJd: Math.max(startJd + 0.01, open - MARGIN_DAYS),
        toJd: Math.min(stopJd - 0.01, last + MARGIN_DAYS),
        crossingMinutes: fastest,
      });
      open = null;
      fastest = Infinity;
    };
    let previous = null;
    for (const row of coarse) {
      const p = service.getCentreAU(planet.name, dateOfUtJd(row.jd));
      if (!p) {
        previous = null;
        continue;
      }
      const rel = sceneOfKm(row.km).sub(p);
      // Le passage se juge sur le SEGMENT qui joint deux échantillons, pas sur ses bouts.
      const pass = previous
        ? closestBetween(previous.rel, rel)
        : { distance: rel.length(), t: 1 };
      const sphere =
        planet.sphereAU(p) * (planet.name === 'moon' ? lunarReach(probe) : 1);
      // Un échantillon DANS la sphère date la rencontre lui-même ; un passage vu seulement
      // entre deux échantillons, par l'instant du plus près sur leur segment.
      const jd =
        rel.length() < sphere || !previous
          ? row.jd
          : previous.jd + pass.t * (row.jd - previous.jd);
      const lunar =
        planet.name === 'earth' &&
        sceneOfKm(row.km).distanceTo(
          service.getCentreAU('moon', dateOfUtJd(row.jd))
        ) <
          LUNAR_SPHERE_AU * lunarReach(probe);
      if (pass.distance < sphere && !lunar) {
        // Deux passages séparés de moins de deux marges se mesurent ensemble.
        if (open !== null && jd - last > 2 * MARGIN_DAYS) close();
        if (open === null) open = jd;
        last = jd;
        if (previous) {
          const speed =
            rel.distanceTo(previous.rel) / ((row.jd - previous.jd) * 1440);
          fastest = Math.min(fastest, pass.distance / speed);
        }
      }
      previous = { rel, jd: row.jd };
    }
    close();
  }
}
encounters.sort(
  (a, b) => a.probe.localeCompare(b.probe) || a.fromJd - b.fromJd
);

/** Les segments déjà livrés hors survols (BepiColombo autour de Mercure) : une rencontre qu'ils couvrent n'en reçoit pas d'autre. */
const shippedSegments = Object.entries(manifest.bodies).filter(
  ([name, e]) =>
    e.segmentOf !== undefined && !name.startsWith(`${e.segmentOf}--`)
);
const gridEnd = (e) => e.startJdTdb + (e.sampleCount - 1) * e.stepDays;

/** Le nom du segment d'une rencontre : sonde, planète, jour du passage au plus près. */
const segmentName = (enc, closestIso) =>
  `${enc.probe}--${enc.planet}-${closestIso.slice(0, 10)}`;

/**
 * Un instant au format qu'Horizons et le générateur lisent, et sa lecture. Les secondes ne sont
 * écrites que quand il y en a : seul DART en porte, dont la grille est calée sur l'impact.
 */
const isoOfMs = (ms) => {
  const iso = new Date(ms).toISOString().replace('T', ' ');
  return iso.slice(17, 19) === '00' ? iso.slice(0, 16) : iso.slice(0, 19);
};
const msOfIso = (iso) =>
  Date.parse(`${iso.replace(' ', 'T')}${iso.length === 16 ? ':00' : ''}Z`);

/** Une date UT arrondie à l'heure, au format qu'Horizons et le générateur lisent. */
const hourIso = (jd, round) => {
  // Un JD ne tient pas une heure exacte en binaire : sans la tolérance, 22:00 sortait 21:59.
  const hours = Math.round((jd - UNIX_EPOCH_JD) * 24 * 1e6) / 1e6;
  return new Date(round(hours) * 3_600_000)
    .toISOString()
    .slice(0, 16)
    .replace('T', ' ');
};

/**
 * Les états que le GÉNÉRATEUR demandera pour ce segment, par la même requête que son
 * `buildUrl` (temps TDB par défaut, UA et UA/jour, table 2) : la simulation porte donc sur le
 * fichier qui sera livré, nœud pour nœud, et non sur une approximation.
 */
/**
 * Les états d'un segment relatif à `centerId`, EN TRANCHES quand la durée dépasse ce qu'une
 * réponse d'Horizons porte (`MAX_ROWS`) : le tirage au pas de 10 min d'une phase en orbite de
 * Mars Express couvre 29 ans (2026-10-11). Une durée courte part en une seule requête, la même
 * qu'avant, donc les réponses déjà en cache le restent.
 */
async function segmentStatesAt(
  command,
  expect,
  centerId,
  startIso,
  stopIso,
  stepMinutes
) {
  const isoJd = (iso) =>
    iso.startsWith('JD ')
      ? Number(iso.slice(3))
      : msOfIso(iso) / MS_PER_DAY + UNIX_EPOCH_JD;
  const stepDays = stepMinutes / 1440;
  const rowsWanted = (isoJd(stopIso) - isoJd(startIso)) / stepDays;
  if (rowsWanted <= MAX_ROWS)
    return segmentStatesOnce(
      command,
      expect,
      centerId,
      startIso,
      stopIso,
      stepMinutes
    );
  const first = await segmentStatesOnce(
    command,
    expect,
    centerId,
    startIso,
    `JD ${(isoJd(startIso) + MAX_ROWS * stepDays).toFixed(9)}`,
    stepMinutes
  );
  const parts = [first.samples];
  let count = first.samples.length / 6;
  // Les tranches suivantes partent du dernier nœud lu, en TDB : la grille ne glisse pas.
  for (let guard = 0; guard < 1000; guard++) {
    const fromJd = first.startJdTdb + (count - 1) * stepDays;
    const toJd = Math.min(fromJd + MAX_ROWS * stepDays, isoJd(stopIso));
    if (toJd - fromJd < stepDays / 2) break;
    const part = await segmentStatesOnce(
      command,
      expect,
      centerId,
      `JD ${fromJd.toFixed(9)}`,
      `JD ${toJd.toFixed(9)}`,
      stepMinutes
    );
    if (Math.abs(part.startJdTdb - fromJd) > 1e-6)
      throw new Error(
        `segment ${command} : tranche partie de JD ${part.startJdTdb}, attendu ${fromJd}`
      );
    parts.push(part.samples.subarray(6));
    count += part.samples.length / 6 - 1;
    if (part.samples.length / 6 < 2) break;
  }
  const samples = new Float64Array(count * 6);
  let at = 0;
  for (const chunk of parts) {
    samples.set(chunk, at);
    at += chunk.length;
  }
  return { startJdTdb: first.startJdTdb, stepDays, samples };
}

async function segmentStatesOnce(
  command,
  expect,
  centerId,
  startIso,
  stopIso,
  stepMinutes
) {
  const text = await horizonsText(
    {
      COMMAND: `'${command}'`,
      OBJ_DATA: 'NO',
      MAKE_EPHEM: 'YES',
      EPHEM_TYPE: 'VECTORS',
      CENTER: `500@${centerId}`,
      START_TIME: `'${startIso}'`,
      STOP_TIME: `'${stopIso}'`,
      STEP_SIZE: `'${stepMinutes} m'`,
      REF_PLANE: 'ECLIPTIC',
      REF_SYSTEM: 'ICRF',
      OUT_UNITS: 'AU-D',
      VEC_TABLE: '2',
      VEC_CORR: 'NONE',
      CSV_FORMAT: 'YES',
      TIME_DIGITS: 'FRACSEC',
      CAL_TYPE: 'GREGORIAN',
    },
    `${command} segment ${startIso} ${stepMinutes} min`
  );
  const name = /Target body name:\s*([^{\n]+)/.exec(text)?.[1]?.trim() ?? '';
  if (!name.toLowerCase().includes(expect.toLowerCase()))
    throw new Error(
      `segment : cible « ${command} » résolue en « ${name || 'rien'} »`
    );
  const soe = text.indexOf('$$SOE');
  const eoe = text.indexOf('$$EOE');
  if (soe < 0 || eoe <= soe)
    throw new Error(`segment : bloc absent (${command} ${startIso})`);
  const rows = text
    .slice(soe + 5, eoe)
    .trim()
    .split(/\r?\n/)
    .map((l) => l.split(',').map((f) => f.trim()));
  const samples = new Float64Array(rows.length * 6);
  rows.forEach((c, i) => {
    for (let k = 0; k < 6; k++) samples[i * 6 + k] = Number(c[2 + k]);
  });
  return {
    startJdTdb: Number(rows[0][0]),
    stepDays: stepMinutes / 1440,
    samples,
  };
}

/**
 * Les états d'un segment relatif à `center` : un identifiant Horizons, ou `{ minus }` pour un
 * PETIT CORPS, dont le segment est la sonde MOINS le corps dessiné, tous deux servis depuis le
 * Soleil par la même requête que le générateur (cf. `bodyCommand`). Les deux grilles sont
 * identiques, ce qui se vérifie.
 */
async function segmentStates(
  command,
  expect,
  center,
  startIso,
  stopIso,
  stepMinutes
) {
  if (typeof center === 'string')
    return segmentStatesAt(
      command,
      expect,
      center,
      startIso,
      stopIso,
      stepMinutes
    );
  const [probe, body] = await Promise.all([
    segmentStatesAt(command, expect, '10', startIso, stopIso, stepMinutes),
    segmentStatesAt(
      center.minus.command,
      center.minus.expect,
      '10',
      startIso,
      stopIso,
      stepMinutes
    ),
  ]);
  if (
    probe.samples.length !== body.samples.length ||
    Math.abs(probe.startJdTdb - body.startJdTdb) > 1e-9
  )
    throw new Error(
      `segment : grilles différentes pour ${command} et ${center.minus.command}`
    );
  const samples = probe.samples.map((v, i) => v - body.samples[i]);
  return { ...probe, samples };
}

/**
 * D'où se compte la distance à la planète. La Terre dessinée est au barycentre Terre-Lune, 4 700 km à côté de son centre ; la Lune est à
 * sa vraie place, et l'engin que porte un segment LUNAIRE aussi. Compter la distance depuis la Terre dessinée lui prêtait cet écart voulu :
 * TESS et Artemis 1 « ne tenaient » plus dès que leur segment lunaire était livré (2026-12-30). Sous un tel segment, on remonte de la Lune
 * dessinée au vrai centre de la Terre, comme `flybyAccuracy.test.ts`.
 */
function originAU(enc, date) {
  if (
    enc.planet !== 'earth' ||
    service._segmentAt(enc.probe, date)?.manifest.center !== 'moon'
  )
    return service.getCentreAU(enc.planet, date);
  const { x, y, z } = GeoMoon(date);
  return service.getCentreAU('moon', date).sub(equatorialToScene(x, y, z));
}

/** Écart relatif à la planète dessinée, sur les échantillons vrais d'une rencontre. */
function measure(enc, samples, position) {
  let worst = { share: 0, errKm: 0, jd: samples[0].jd };
  for (const sample of samples) {
    const date = dateOfUtJd(sample.jd);
    const planetPos = originAU(enc, date);
    const served = position(date);
    if (!planetPos || !served)
      return { share: Infinity, errKm: Infinity, jd: sample.jd };
    const errKm = served.sub(planetPos).distanceTo(sample.rel) * KM_PER_AU;
    const share = errKm / sample.rKm;
    if (share > worst.share) worst = { share, errKm, jd: sample.jd };
  }
  return worst;
}

const dynamicsByBody = bodyDynamics();

/** Au-delà, on ne cherche pas de poussées : ce n'est plus une mise en orbite, c'est le pas. */
const MAX_IMPULSES = 4;
/** Pas du tirage fin où une poussée se lit. */
const IMPULSE_PROBE_MINUTES = 10;

/**
 * LES POUSSÉES D'UN SEGMENT SIMULÉ, cherchées là seulement où il déborde. Chaque groupe
 * d'intervalles fautifs est relu au pas de 10 min ; l'état de chaque ligne est propagé jusqu'à
 * la suivante sous la MÊME dynamique que le service (gravité et J2), et la poussée est le
 * barycentre des résidus de l'épisode le plus fort (au-dessus du quart de son pic). Mesuré sur
 * Juno le 2026-10-11 : 35 à 49 km par intervalle de 10 min pendant la mise en orbite, 0,2 km au
 * 95ᵉ centile ailleurs, 7,7 km au plus au ras de Jupiter (les harmoniques au-delà de J2).
 */
async function findImpulses(enc, samples, segment, centerId, dynamics) {
  const m = segment.manifest;
  const intervals = new Set();
  for (const sample of samples) {
    const date = dateOfUtJd(sample.jd);
    const planetPos = originAU(enc, date);
    const p = service.getHeliocentricAU(enc.probe, date);
    if (!planetPos || !p) continue;
    if (
      p.sub(planetPos).distanceTo(sample.rel) * KM_PER_AU <=
      SEGMENT_SHARE * sample.rKm
    )
      continue;
    const interval = Math.floor(
      (jdTdbFromDate(date) - m.startJdTdb) / m.stepDays
    );
    // Hors du segment, c'est un autre fichier qui sert la sonde : rien à y chercher (Artemis 1, une demande aux dates inversées).
    if (interval >= 0 && interval < m.sampleCount - 1) intervals.add(interval);
  }
  // Intervalles contigus regroupés : une poussée déborde souvent sur ses deux voisins.
  const sorted = [...intervals].sort((a, b) => a - b);
  const groups = [];
  for (const k of sorted) {
    if (groups.length && k - groups.at(-1).at(-1) <= 1) groups.at(-1).push(k);
    else groups.push([k]);
  }
  if (groups.length === 0 || groups.length > MAX_IMPULSES) return [];
  const target = targets[enc.probe];
  const found = [];
  for (const group of groups) {
    // Jamais au-delà du dernier échantillon du segment : il peut tomber au ras de la fin de la
    // trajectoire servie (Cassini, plongée du 2017-09-15), et Horizons n'a rien après.
    const fromJd = m.startJdTdb + Math.max(0, group[0] - 1) * m.stepDays;
    const toJd =
      m.startJdTdb + Math.min(group.at(-1) + 2, m.sampleCount - 1) * m.stepDays;
    const fine = await segmentStates(
      target.command,
      target.expect,
      centerId,
      `JD ${fromJd.toFixed(6)}`,
      `JD ${toJd.toFixed(6)}`,
      IMPULSE_PROBE_MINUTES
    );
    const rows = [];
    for (let i = 0; i < fine.samples.length / 6; i++)
      rows.push({
        jd: fine.startJdTdb + (i * IMPULSE_PROBE_MINUTES) / 1440,
        state: Array.from(fine.samples.subarray(i * 6, i * 6 + 6)),
      });
    const residuals = twoBodyResiduals(rows, dynamics.mu, dynamics.oblateness);
    let peak = 0;
    for (let k = 1; k < residuals.length; k++)
      if (residuals[k] > residuals[peak]) peak = k;
    let a = peak;
    let b = peak;
    while (a > 0 && residuals[a - 1] > residuals[peak] / 4) a--;
    while (b + 1 < residuals.length && residuals[b + 1] > residuals[peak] / 4)
      b++;
    let weight = 0;
    let moment = 0;
    for (let k = a; k <= b; k++) {
      weight += residuals[k];
      moment += (residuals[k] * (rows[k].jd + rows[k + 1].jd)) / 2;
    }
    let jd = moment / weight;
    // Jamais SUR une ancre : le service propage d'un côté ou de l'autre de l'instant.
    const u = (jd - m.startJdTdb) / m.stepDays;
    if (Math.abs(u - Math.round(u)) < 1e-4) jd += 1 / 1440;
    found.push(Number(jd.toFixed(6)));
    console.log(
      `  poussée de ${enc.probe} vers JD ${jd.toFixed(4)} (${dateOfUtJd(jd).toISOString().slice(0, 16)} TDB) : ` +
        `pic ${residuals[peak].toFixed(1)} km sur ${IMPULSE_PROBE_MINUTES} min, épisode de ${(b - a + 1) * IMPULSE_PROBE_MINUTES} min`
    );
  }
  return found;
}
/**
 * La commande Horizons du fichier qui DESSINE un petit corps sur la fenêtre d'une rencontre :
 * sa solution `primary` quand le manifeste en publie une qui la couvre (67P sur la mission
 * Rosetta), sa cible sinon. Une fenêtre à cheval sur les deux est refusée plutôt que mêlée.
 */
function bodyCommand(enc) {
  const entry = manifest.bodies[enc.planet];
  const declared = targets[enc.planet] ?? {};
  const primary = entry.primary;
  if (primary && enc.fromJd < primary.toJdTdb && enc.toJd > primary.fromJdTdb) {
    if (enc.fromJd < primary.fromJdTdb || enc.toJd > primary.toJdTdb)
      throw new Error(
        `${enc.probe} / ${enc.planet} : la rencontre chevauche la fin de la solution ${primary.target}`
      );
    return {
      command: primary.target,
      expect: declared.primaryExpect ?? primary.target,
    };
  }
  return { command: entry.target, expect: declared.expect ?? enc.planet };
}

/** Pas du tirage où se lisent les manœuvres autour d'un petit corps. */
const MANOEUVRE_PROBE_MINUTES = 10;
/**
 * Seuil d'une manœuvre sur 10 min. MESURÉ le 2026-10-11 sur les phases d'OSIRIS-REx et de
 * Rosetta : fond de 2 à 7 cm au 99ᵉ centile (30 cm sur la fin de mission de Rosetta), poussées de 1 m à 3 km. Le seuil tombe entre les
 * deux ordres de grandeur, et un fond dont le 99ᵉ centile s'en approche (au-delà du tiers)
 * est REFUSÉ plutôt que découpé au hasard. Le maximum ne sert pas de critère : il est fait de
 * petites poussées sous le seuil, que la simulation juge.
 */
const MANOEUVRE_THRESHOLD_KM = 0.001;

/**
 * Seuil d'une manœuvre sur 10 min autour d'une PLANÈTE. MESURÉ le 2026-10-11 sous la dynamique
 * du service (gravité et J2 de Mars) : fond de 0,15 km en médiane, 0,50 km au 99ᵉ centile et
 * 0,58 km au plus pour ExoMars TGO à 400 km d'altitude (les harmoniques au-delà de J2), 2 m en
 * médiane et 0,44 km au plus pour Mars Express. Le seuil laisse le fond sous son tiers ; une
 * poussée plus faible se lit mal, mais elle écarte la sonde de moins que la borne sur un pas.
 */
const PLANET_MANOEUVRE_THRESHOLD_KM = 2;
/** Et sur 1 min, dans un détail : le dixième, pour la même raison qu'autour d'un petit corps. */
const PLANET_DETAIL_THRESHOLD_KM = 0.2;
/**
 * Les pas candidats d'une telle phase. Mesuré sur deux semaines calmes (2026-10-11) : Mars
 * Express tient la moitié de la borne dès 6 h (0,07 %), ExoMars TGO à 3 h (0,28 %, 0,47 % à 4 h).
 */
const PLANET_ORBIT_STEPS_MINUTES = [720, 360, 240, 180, 120, 60];

/** Les pas candidats d'un segment de petit corps : multiples du tirage, du plus grossier au plus fin. */
const SMALL_BODY_STEPS_MINUTES = [720, 360, 240, 180, 120, 60, 30, 20, 10];

/**
 * LES DÉTAILS LIVRÉS d'une phase sont écartés du service pendant qu'on la replanifie. Le service
 * prend le segment le plus FIN qui couvre une date : laissés en place, ils masquaient les
 * défauts du pas grossier simulé, qui « tenait » alors seul, et un `--write` rejoué après leur
 * livraison les retirait du plan (OSIRIS-REx et Rosetta, constaté le 2026-10-11). Le plan ne
 * doit pas dépendre de l'état qu'il produit.
 */
async function planAroundManoeuvres(args) {
  const prefix = `${args.name}-`;
  const shipped = [...service.bodies].filter(([key]) => key.startsWith(prefix));
  for (const [key] of shipped) service.bodies.delete(key);
  try {
    return await planPhase(args);
  } finally {
    for (const [key, value] of shipped) enlist(key, value);
  }
}

async function planPhase({
  fileEndJd,
  enc,
  name,
  target,
  segmentCenter,
  startIso,
  stopOnGrid,
  dynamics,
  samples,
  // Autour d'une PLANÈTE (Mars Express, ExoMars TGO, 2026-10-11) : seuil en km, pas candidats
  // et seuil des détails propres, et l'aplatissement dans la détection (`dynamics.oblateness`).
  thresholdKm = MANOEUVRE_THRESHOLD_KM,
  steps = SMALL_BODY_STEPS_MINUTES,
  detailThresholdKm = DETAIL_THRESHOLD_KM,
}) {
  // Le tirage s'arrête sur la grille du pas le plus GROSSIER, dont tous les candidats sont
  // des diviseurs : chaque décimation finit alors sur le même nœud, celui que le générateur
  // demandera (`stopIso`), quel que soit le pas retenu.
  const stopIso = stopOnGrid(steps[0]);
  const fine = await segmentStates(
    target.command,
    target.expect,
    segmentCenter,
    startIso,
    stopIso,
    MANOEUVRE_PROBE_MINUTES
  );
  const rows = [];
  for (let i = 0; i < fine.samples.length / 6; i++)
    rows.push({
      jd: fine.startJdTdb + (i * MANOEUVRE_PROBE_MINUTES) / 1440,
      state: Array.from(fine.samples.subarray(i * 6, i * 6 + 6)),
    });
  const found = detectImpulses(
    rows,
    dynamics.mu,
    thresholdKm,
    dynamics.oblateness
  );
  const background =
    `fond ${(found.backgroundMedianKm * 1000).toFixed(2)} m en médiane, ` +
    `${(found.backgroundP99Km * 1000).toFixed(2)} m au 99e centile, ${(found.backgroundMaxKm * 1000).toFixed(2)} m au plus`;
  console.log(
    `  ${name} : ${found.impulses.length} manœuvres au seuil de ${thresholdKm * 1000} m sur ${MANOEUVRE_PROBE_MINUTES} min ; ${background}`
  );
  // Un fond trop près du seuil ne se découpe pas au hasard : la phase se planifie alors SANS
  // poussée déclarée, au pas uniforme, et ce qui ne tient pas le dit (Hayabusa2 à Ryugu).
  const readable = found.backgroundP99Km <= thresholdKm / 3;
  if (!readable)
    console.log(
      `  ${name} : manœuvres illisibles (${background}), planifiée sans poussée`
    );
  // Jamais SUR une ancre : décalé d'une minute, comme une poussée trouvée sur une planète.
  const impulses = (readable ? found.impulses : []).map((jd) => {
    const u = (jd - rows[0].jd) / (MANOEUVRE_PROBE_MINUTES / 1440);
    return Number(
      (Math.abs(u - Math.round(u)) < 1e-3 ? jd + 1 / 1440 : jd).toFixed(6)
    );
  });
  /**
   * La phase au pas `stepMinutes`, ancres décimées autour des manœuvres, INSCRITE dans le
   * service (à retirer par `release`) ; `null` quand deux manœuvres tombent dans un intervalle.
   */
  const simulateCoarse = (stepMinutes) => {
    const every = stepMinutes / MANOEUVRE_PROBE_MINUTES;
    // Un intervalle qui porte PLUSIEURS manœuvres ne déclare aucune d'elles : le service ne
    // propage que d'un côté d'un seul saut. La simulation l'y voit fautif, et c'est l'une des
    // grappes qu'un segment de détail couvre ensuite.
    const kept = impulsesAlone(rows, every, impulses);
    const anchors = decimateAroundImpulses(rows, every, kept);
    if (anchors.length < 3) return null;
    const samplesOut = new Float64Array(anchors.length * 6);
    anchors.forEach((row, i) => samplesOut.set(row.state, i * 6));
    enlist(name, {
      manifest: {
        file: 'simulation',
        target: target.command,
        center: enc.planet,
        startJdTdb: anchors[0].jd,
        stepDays: stepMinutes / 1440,
        sampleCount: anchors.length,
        segmentOf: enc.probe,
        ...(kept.length ? { impulses: kept } : {}),
      },
      samples: samplesOut,
      dynamics,
    });
    return {
      served: (d) => service.getHeliocentricAU(enc.probe, d),
      release: () => service.bodies.delete(name),
      plan: {
        name,
        kind: 'orbit',
        from: startIso,
        to: stopIso,
        stepMinutes,
        bytes: anchors.length * 48,
        ...(kept.length ? { impulses: kept } : {}),
        ...(segmentCenter.minus ? { relativeTo: segmentCenter.minus } : {}),
      },
    };
  };
  let best = null;
  let plainPlan = null;
  for (const stepMinutes of steps) {
    const coarse = simulateCoarse(stepMinutes);
    if (!coarse) continue;
    const simulated = measure(enc, samples, coarse.served);
    coarse.release();
    console.log(
      `  ${name} au pas de ${stepMinutes} min : pire ${simulated.errKm.toFixed(3)} km ` +
        `(${(simulated.share * 100).toFixed(2)} %) le ${dateOfUtJd(simulated.jd).toISOString().slice(0, 16)}`
    );
    if (!best || simulated.share < best.share)
      best = { stepMinutes, ...simulated };
    // Le pas le plus grossier qui tient SEUL est un candidat ; un plan à détails plus léger
    // peut encore le battre (Rosetta au début de 2015 : de nombreux tours, peu de grappes).
    if (simulated.share <= SEGMENT_SHARE) {
      plainPlan = {
        bytes: coarse.plan.bytes,
        plan: {
          ...coarse.plan,
          simulatedKm: simulated.errKm,
          simulatedShare: simulated.share,
        },
      };
      break;
    }
  }
  // DÉTAILS : aucun pas ne tient partout. Les instants fautifs sont-ils regroupés en quelques
  // heures (une suite de manœuvres rapprochées, le prélèvement) ? Alors la phase garde un pas
  // grossier, et chaque grappe reçoit un segment court au pas de quelques minutes, qui
  // l'emporte sur la phase (`_segmentAt`). Vérifié contre une vérité tirée à la minute dans
  // chaque fenêtre : la mesure ordinaire d'une longue phase, au pas de 30 min, n'y verrait rien.
  // Tous les pas grossiers sont essayés, et le plan le moins LOURD, détails compris, gagne.
  // Si rien ne tient la MOITIÉ de la borne, la borne seule est acceptée pour les détails, et le
  // plan le DIT (`withoutMargin`) : au contact du prélèvement d’OSIRIS-REx (2020-10-20), une
  // ancre par minute laisse encore 2,1 m, soit 0,92 % de la distance.
  let detailTarget = SEGMENT_SHARE;
  let cheapest = plainPlan;
  const searchDetails = async () => {
    for (const stepMinutes of steps) {
      const coarse = simulateCoarse(stepMinutes);
      if (!coarse) continue;
      const failing = samples.filter(
        (x) => shareAt(enc, x, coarse.served) > SEGMENT_SHARE
      );
      const clusters = [];
      for (const x of failing) {
        const last = clusters.at(-1);
        if (last && x.jd - last.to <= DETAIL_GAP_DAYS) last.to = x.jd;
        else clusters.push({ from: x.jd, to: x.jd });
      }
      if (
        clusters.length === 0 ||
        clusters.length > MAX_DETAILS ||
        clusters.some((c) => c.to - c.from > DETAIL_MAX_DAYS) ||
        (cheapest && coarse.plan.bytes >= cheapest.bytes)
      ) {
        coarse.release();
        continue;
      }
      const details = [];
      let held = true;
      for (const cluster of clusters) {
        const chosen = await planDetail(cluster, coarse.served);
        if (!chosen) {
          held = false;
          break;
        }
        details.push(chosen);
      }
      const whole = held ? measure(enc, samples, coarse.served) : null;
      for (const d of details) service.bodies.delete(d.name);
      coarse.release();
      console.log(
        `  ${name} au pas de ${stepMinutes} min et ${clusters.length} détail(s) : ` +
          (held
            ? `pire ${(whole.share * 100).toFixed(3)} %, ${coarse.plan.bytes + details.reduce((a, d) => a + d.bytes, 0)} o`
            : 'un détail ne tient pas')
      );
      if (!held || whole.share > detailTarget) continue;
      const bytes =
        coarse.plan.bytes + details.reduce((a, d) => a + d.bytes, 0);
      if (!cheapest || bytes < cheapest.bytes)
        cheapest = {
          bytes,
          plan: {
            ...coarse.plan,
            simulatedKm: whole.errKm,
            simulatedShare: whole.share,
            details,
            bytes,
          },
        };
    }
  };
  await searchDetails();
  if (!cheapest) {
    detailTarget = MAX_SHARE;
    detailCache.clear();
    await searchDetails();
    if (cheapest) cheapest.plan.withoutMargin = true;
  }
  if (cheapest) return { plan: cheapest.plan };
  // Ce qui casse, MESURÉ dans la trajectoire servie : son plus grand résidu sur 10 min. À
  // l'arrivée de Hayabusa2 à Ryugu, Horizons fait sauter la sonde de 31,5 à 15,3 km du corps
  // entre 00:00 et 00:10 UT (2018-06-27), vitesse nulle ensuite : une discontinuité de la
  // source, que nulle interpolation ne suit.
  const residuals = twoBodyResiduals(rows, dynamics.mu, dynamics.oblateness);
  let jump = 0;
  for (let k = 1; k < residuals.length; k++)
    if (residuals[k] > residuals[jump]) jump = k;
  const jumpText = `plus grand résidu de la trajectoire servie : ${residuals[jump].toFixed(1)} km en ${MANOEUVRE_PROBE_MINUTES} min le ${dateOfUtJd(rows[jump].jd).toISOString().slice(0, 16)} TDB`;
  return {
    unresolved: {
      ...(best
        ? {
            bestShare: Number(best.share.toFixed(4)),
            bestKm: Number(best.errKm.toFixed(3)),
            bestStepMinutes: best.stepMinutes,
          }
        : {}),
      readable,
      largestResidualKm: Number(residuals[jump].toFixed(1)),
      largestResidualAt: dateOfUtJd(rows[jump].jd).toISOString(),
    },
    note: best
      ? `aucun pas ne tient la borne : au mieux ${(best.share * 100).toFixed(2)} % (${best.errKm.toFixed(3)} km) au pas de ${best.stepMinutes} min, le ${dateOfUtJd(best.jd).toISOString().slice(0, 16)} ; ${readable ? '' : `manœuvres illisibles (${background}) ; `}${jumpText}`
      : `aucun pas ne sépare les manœuvres ; ${jumpText}`,
  };

  /**
   * Le segment de DÉTAIL d'une grappe, INSCRIT dans le service s'il tient (à retirer par
   * l'appelant), `null` sinon. Même méthode que la phase, une échelle plus bas : tirage à la
   * minute, manœuvres lues dedans (le contact du prélèvement est une poussée de quelques
   * secondes), puis le pas le plus grossier qui les sépare et tient la borne.
   *
   * Un détail que la FIN DU FICHIER coupe est d'abord cherché sur sa grille ordinaire, puis sur
   * celle qui aboutit à cette fin : sa dernière ancre tombait jusqu'à dix minutes avant, et ces
   * minutes-là retombaient sur le fichier au pas d'un jour (NEAR posée sur Éros, dont un point
   * de la surface file à 1,6 m/s : 1,2 km, soit 19 % de sa distance ; 2026-12-24).
   */
  async function planDetail(cluster, served) {
    const wantedJd = cluster.from - DETAIL_MARGIN_DAYS;
    const free = await planDetailFrom(
      cluster,
      served,
      minuteIso(wantedJd, Math.floor)
    );
    if (free || cluster.to + DETAIL_MARGIN_DAYS < fileEndJd) return free;
    const span = DETAIL_STEPS_MINUTES[0] / 1440;
    const aligned = fileEndJd - Math.ceil((fileEndJd - wantedJd) / span) * span;
    return planDetailFrom(cluster, served, minuteIso(aligned, Math.round));
  }

  async function planDetailFrom(cluster, served, fromIso) {
    // La fin tombe sur la grille du plus grand pas candidat, que tous les autres divisent.
    const span = DETAIL_STEPS_MINUTES[0] / 1440;
    // Et jamais au-delà du fichier de la sonde : rien n'y sert plus de position (Rosetta, dont
    // le fichier s'arrête trois jours après l'impact).
    const startJd = jdOfMinuteIso(fromIso);
    let n = Math.ceil((cluster.to + DETAIL_MARGIN_DAYS - startJd) / span);
    while (n > 1 && startJd + n * span > fileEndJd + 1e-6) n--;
    const toJd = startJd + n * span;
    const toIso = minuteIso(toJd, Math.round);
    const detailName = `${name}-${fromIso.slice(0, 10)}-${fromIso.slice(11, 13)}h${fromIso.slice(14, 16)}`;
    const cached = detailCache.get(detailName + toIso);
    if (cached === null) return null;
    // La vérité se lit en UT et les ancres en TDB : sa dernière minute tombe 64 à 69 s après la
    // dernière ancre, donc hors du fichier quand le détail finit avec lui.
    const dense = (
      await relativeTruth(
        target,
        segmentCenter,
        jdOfMinuteIso(fromIso),
        jdOfMinuteIso(toIso)
      )
    ).filter((row) => jdTdbFromDate(dateOfUtJd(row.jd)) <= fileEndJd);
    const probe = await segmentStates(
      target.command,
      target.expect,
      segmentCenter,
      fromIso,
      toIso,
      DETAIL_PROBE_MINUTES
    );
    const fineRows = [];
    for (let i = 0; i < probe.samples.length / 6; i++)
      fineRows.push({
        jd: probe.startJdTdb + (i * DETAIL_PROBE_MINUTES) / 1440,
        state: Array.from(probe.samples.subarray(i * 6, i * 6 + 6)),
      });
    const found = detectImpulses(
      fineRows,
      dynamics.mu,
      detailThresholdKm,
      dynamics.oblateness
    );
    // Un fond trop près du seuil ne se découpe pas : le détail se tire alors sans poussée.
    const readable = found.backgroundP99Km <= detailThresholdKm / 3;
    // À cette échelle, CHAQUE minute qui dépasse le seuil porte sa poussée, en son milieu, et
    // non une seule par épisode : à l'arrivée de Hayabusa2 à Ryugu (2018-06-26), deux heures de
    // poussée continue et de raccords de trajectoire réduites à deux instants laissaient 18 km.
    // Propagée d'un seul côté, chaque minute reste exacte à ses deux bouts.
    const residuals = twoBodyResiduals(
      fineRows,
      dynamics.mu,
      dynamics.oblateness
    );
    /**
     * Où tombe le saut dans sa minute : au milieu (une vraie poussée), sinon au tout début. Le JPL raccorde ses fichiers à une minute ronde de
     * TDB, et la vérité, tirée en UT, se lit 7 à 9 s plus tard : compté au milieu, le raccord de Mars Orbiter Mission du 2014-09-27 à 01:41 TDB
     * laissait ses 120 km d'écart à cette seule lecture (2026-12-30).
     */
    for (const place of [0.5, 0.05]) {
      const jumps = readable
        ? residuals.flatMap((km, k) =>
            km > detailThresholdKm
              ? [
                  Number(
                    (
                      fineRows[k].jd +
                      place * (fineRows[k + 1].jd - fineRows[k].jd)
                    ).toFixed(8)
                  ),
                ]
              : []
          )
        : [];
      if (place !== 0.5 && jumps.length === 0) break;
      for (const detailMinutes of DETAIL_STEPS_MINUTES) {
        const every = detailMinutes / DETAIL_PROBE_MINUTES;
        const alone = impulsesAlone(fineRows, every, jumps);
        // Une sonde POSÉE suit la rotation du corps, pas une orbite : chaque minute y dépasse le
        // seuil, et 3 200 « poussées » entreraient au manifeste, que tout le monde télécharge. Le
        // pas seul doit alors tenir.
        const kept = alone.length > MAX_DETAIL_IMPULSES ? [] : alone;
        const anchors = decimateAroundImpulses(fineRows, every, kept);
        if (anchors.length < 3) continue;
        const out = new Float64Array(anchors.length * 6);
        anchors.forEach((row, i) => out.set(row.state, i * 6));
        enlist(detailName, {
          manifest: {
            file: 'simulation',
            target: target.command,
            center: enc.planet,
            startJdTdb: anchors[0].jd,
            stepDays: detailMinutes / 1440,
            sampleCount: anchors.length,
            segmentOf: enc.probe,
            detail: true,
            ...(kept.length ? { impulses: kept } : {}),
          },
          samples: out,
          dynamics,
        });
        const local = measure(enc, dense, served);
        console.log(
          `    détail ${detailName} au pas de ${detailMinutes} min, ${kept.length} poussée(s) ` +
            `(fond ${(found.backgroundP99Km * 1e6).toFixed(1)} mm au 99e centile) : ` +
            `pire ${(local.errKm * 1000).toFixed(1)} m (${(local.share * 100).toFixed(2)} %) le ${dateOfUtJd(local.jd).toISOString().slice(0, 16)}`
        );
        if (local.share <= detailTarget)
          return {
            name: detailName,
            from: fromIso,
            to: toIso,
            stepMinutes: detailMinutes,
            bytes: anchors.length * 48,
            ...(kept.length ? { impulses: kept } : {}),
          };
        service.bodies.delete(detailName);
      }
    }
    detailCache.set(detailName + toIso, null);
    return null;
  }
}

/**
 * Inscrit un segment simulé. Le service indexe ses segments et ne refait son index que quand leur
 * NOMBRE change : un segment remplacé par un autre (une fenêtre refusée puis recalée) n'était
 * jamais lu, et la mesure jugeait le fichier au pas d'un jour à sa place (2026-12-24).
 */
function enlist(name, body) {
  service.bodies.set(name, body);
  service._segmentIndex = null;
}

/** Les détails qui ne tiennent à aucun pas, pour ne pas les rejouer d'un pas grossier à l'autre. */
const detailCache = new Map();

/** Les manœuvres seules dans leur intervalle de `every` lignes, à l'intérieur de la grille. */
function impulsesAlone(rows, every, impulses) {
  const last = Math.floor((rows.length - 1) / every) * every;
  const start = rows[0].jd;
  const end = rows[last].jd;
  const span = rows[every].jd - start;
  const count = new Map();
  const inside = impulses.filter((jd) => jd > start && jd < end);
  for (const jd of inside) {
    const k = Math.floor((jd - start) / span);
    count.set(k, (count.get(k) ?? 0) + 1);
  }
  return inside.filter(
    (jd) => count.get(Math.floor((jd - start) / span)) === 1
  );
}

/** Segments de DÉTAIL : pas candidats, marge, écart qui coupe deux grappes, durée maximale. */
const DETAIL_STEPS_MINUTES = [10, 5, 2, 1];
const DETAIL_MARGIN_DAYS = 1 / 24;
const DETAIL_GAP_DAYS = 0.25;
const DETAIL_MAX_DAYS = 3;
const MAX_DETAILS = 30;
/** Au-delà, ce ne sont plus des manœuvres (ExoMars TGO à son arrivée : 141). */
const MAX_DETAIL_IMPULSES = 200;
/** Pas de la vérité tirée dans la fenêtre d'un détail, et du tirage où s'y lisent les poussées. */
const DETAIL_TRUTH_MINUTES = 1;
const DETAIL_PROBE_MINUTES = 1;
/**
 * Seuil d'une poussée sur 1 min : celui de 10 min divisé par dix, puisqu'un saut de vitesse
 * écarte la trajectoire LINÉAIREMENT avec le temps (1 m en 10 min, c'est 1,7 mm/s).
 */
const DETAIL_THRESHOLD_KM = 0.0001;

/** L'écart relatif d'un échantillon de vérité à ce que `position` sert. */
function shareAt(enc, sample, position) {
  const date = dateOfUtJd(sample.jd);
  const body = originAU(enc, date);
  const served = position(date);
  if (!body || !served) return Infinity;
  return (served.sub(body).distanceTo(sample.rel) * KM_PER_AU) / sample.rKm;
}

/** Une date UT arrondie à la minute, au format qu'Horizons et le générateur lisent. */
const minuteIso = (jd, round) =>
  new Date(round(Math.round((jd - UNIX_EPOCH_JD) * 1440 * 1e6) / 1e6) * 60_000)
    .toISOString()
    .slice(0, 16)
    .replace('T', ' ');
const jdOfMinuteIso = (iso) =>
  Date.parse(`${iso.replace(' ', 'T')}:00Z`) / MS_PER_DAY + UNIX_EPOCH_JD;

/** La vérité sonde MOINS corps dessiné, à la minute, sur une fenêtre courte. */
async function relativeTruth(target, center, fromJd, toJd) {
  // Autour d'une PLANÈTE, la vérité est servie depuis son centre, comme celle de la rencontre.
  if (typeof center === 'string')
    return (
      await truthChunked(
        target.command,
        target.expect,
        fromJd,
        toJd,
        DETAIL_TRUTH_MINUTES,
        center
      )
    ).map((row) => {
      const rel = sceneOfKm(row.km);
      return { jd: row.jd, rel, rKm: rel.length() * KM_PER_AU };
    });
  const drawn = center.minus;
  const probeRows = await truthChunked(
    target.command,
    target.expect,
    fromJd,
    toJd,
    DETAIL_TRUTH_MINUTES
  );
  const bodyRows = await truthChunked(
    drawn.command,
    drawn.expect,
    fromJd,
    toJd,
    DETAIL_TRUTH_MINUTES
  );
  return probeRows.map((row, i) => {
    const rel = sceneOfKm(row.km.map((v, k) => v - bodyRows[i].km[k]));
    return { jd: row.jd, rel, rKm: rel.length() * KM_PER_AU };
  });
}

const segments = [];

// La Lune d'abord : sa fenêtre se resserre à sa sphère en la mesurant, et les séjours terrestres en ont besoin (`lunarWindows`).
const isLunar = (enc) => enc.planet === 'moon';
for (const enc of [
  ...encounters.filter(isLunar),
  ...encounters.filter((enc) => !isLunar(enc)),
]) {
  const target = targets[enc.probe];
  const planet = planets.find((p) => p.name === enc.planet);
  const long = enc.toJd - enc.fromJd > LONG_ENCOUNTER_DAYS + 2 * MARGIN_DAYS;
  // Un petit corps ne dévie presque pas la sonde : le passage estimé en ligne droite est juste,
  // et un survol rapide se mesure au quart du temps qu'il met à parcourir sa distance au plus
  // près (Rosetta à Lutetia, 3 170 km à 15 km/s : un pas d'une minute). Une planète courbe la
  // trajectoire, l'estimation n'y vaut rien, et le pas de 10 min y est mesuré suffisant.
  const smallBody = SMALL_BODY_KINDS.has(catalogue.get(enc.planet).kind);
  const step =
    smallBody && !long
      ? Math.max(
          1,
          Math.min(FINE_STEP_MINUTES, Math.floor(enc.crossingMinutes / 4))
        )
      : long
        ? LONG_STEP_MINUTES
        : FINE_STEP_MINUTES;
  // La vérité RELATIVE à la planète (son centre), comparée à ce que la scène sert relativement
  // à la planète qu'elle DESSINE. C'est ce qui se voit, et c'est la seule comparaison juste pour
  // la Terre, dessinée au barycentre Terre-Lune (4 700 km du centre) comme toute sa famille :
  // la Lune y est placée par son vecteur géocentrique, et une sonde doit l'être de même.
  const center = centers[enc.planet];
  let rows;
  let referenceKm = null;
  if (smallBody) {
    // Un PETIT CORPS n'est un centre d'Horizons que s'il a un noyau de mission (Bennu, 67P,
    // Šteins, Arrokoth ; ni Ryugu ni Lutetia, mesuré le 2026-10-11). La vérité est donc la
    // sonde MOINS le corps tels que le fichier DESSINÉ le place, même solution comprise (la
    // `primary` de 67P sur la mission) : c'est la paire que la scène montre.
    const drawn = bodyCommand(enc);
    const probeRows = await truthChunked(
      target.command,
      target.expect,
      enc.fromJd,
      enc.toJd,
      step
    );
    const bodyRows = await truthChunked(
      drawn.command,
      drawn.expect,
      enc.fromJd,
      enc.toJd,
      step
    );
    if (bodyRows.length !== probeRows.length)
      throw new Error(
        `${enc.probe} / ${enc.planet} : ${probeRows.length} lignes de sonde, ${bodyRows.length} de corps`
      );
    rows = probeRows.map((row, i) => ({
      jd: row.jd,
      km: row.km.map((v, k) => v - bodyRows[i].km[k]),
    }));
    // TÉMOIN DE RÉFÉRENCE, quand le corps est un centre : le vecteur que la MISSION sert
    // directement contre la paire dessinée. Leur désaccord n'est pas une erreur
    // d'interpolation, c'est la distance entre deux solutions du même corps, et il est publié.
    // Horizons peut ne pas servir la sonde relativement au corps (Hera et Didymos en 2026 :
    // « Insufficient ephemeris data ») : le témoin manque alors, et on le dit.
    const direct = center
      ? await truthChunked(
          target.command,
          target.expect,
          enc.fromJd,
          enc.toJd,
          step,
          center.id
        ).catch(() => null)
      : null;
    if (direct) {
      referenceKm = 0;
      for (let i = 0; i < Math.min(direct.length, rows.length); i++)
        referenceKm = Math.max(
          referenceKm,
          Math.hypot(...direct[i].km.map((v, k) => v - rows[i].km[k]))
        );
    }
  } else {
    if (!center)
      throw new Error(
        `identifiant Horizons de « ${enc.planet} » absent de validation-targets.json`
      );
    rows = await truthChunked(
      target.command,
      target.expect,
      enc.fromJd,
      enc.toJd,
      step,
      center.id
    );
    // Autour de la LUNE, la rencontre s'arrête à sa sphère, à dix minutes près : son segment l'emporte sur celui de la Terre, et une marge
    // d'un jour lui confiait le passage au plus près de la TERRE, qu'il ne tient qu'à 0,5 % de la distance à la Lune (Lucy le 2022-10-16 :
    // 1 725 km d'écart à 6 791 km du centre de la Terre).
    if (enc.planet === 'moon') {
      const inside = rows.filter(
        (row) => Math.hypot(...row.km) < LUNAR_SPHERE_AU * KM_PER_AU
      );
      if (inside.length > 0) {
        const [from, to] = [inside[0].jd, inside.at(-1).jd];
        rows = rows.filter((row) => row.jd >= from && row.jd <= to);
        enc.fromJd = from;
        enc.toJd = to;
      }
    }
  }
  const samples = rows.map((row) => {
    const rel = sceneOfKm(row.km);
    return { jd: row.jd, km: row.km, rel, rKm: rel.length() * KM_PER_AU };
  });
  const closest = samples.reduce((a, b) => (b.rKm < a.rKm ? b : a));
  const closestIso = dateOfUtJd(closest.jd).toISOString();

  // Ce que la scène sert AUJOURD'HUI (segments livrés compris), et ce que le seul fichier
  // héliocentrique servirait : c'est lui qui dit OÙ un segment est nécessaire, et il ne change
  // pas quand un segment est ajouté, donc le plan ne dépend pas de l'état qu'il produit.
  const served = measure(enc, samples, (d) =>
    service.getHeliocentricAU(enc.probe, d)
  );
  const helio = service.bodies.get(enc.probe);
  const baseline = (d) => service._samplePosition(helio, d);
  // PRÈS DE LA LUNE, un segment TERRESTRE de la même sonde peut recouvrir le bord du passage : il la pose sur la Terre dessinée au
  // barycentre, environ 4 700 km à côté, alors que la Lune est à sa vraie place (EQUULEUS, SLIM, Wind : 8 à 13 % d'écart, 2026-12-30).
  // Un passage lunaire qui touche un séjour terrestre reçoit donc un segment sur TOUTE sa fenêtre, et le séjour terrestre ne compte pas ces
  // heures. Les deux se lisent dans la détection, jamais dans les segments livrés : sinon le plan oscille d'une passe à l'autre.
  // Un segment DÉBORDE de sa rencontre, d'une marge de 6 h puis d'un pas au plus : CAPSTONE entrait dans la sphère de la Lune 2 h 30 après la
  // fin de sa rencontre terrestre, sous un segment terrestre qui durait encore 12 h (9 % d'écart).
  const reach = 0.25 + Math.max(...SEGMENT_STEPS_MINUTES) / 1440;
  const touching = (planet) =>
    encounters.filter(
      (o) =>
        o.probe === enc.probe &&
        o.planet === planet &&
        o.fromJd - reach < enc.toJd &&
        o.toJd + reach > enc.fromJd
    );
  const underEarth = enc.planet === 'moon' && touching('earth').length > 0;
  const lunarWindows = enc.planet === 'earth' ? touching('moon') : [];
  const failing = samples.filter((sample) => {
    if (underEarth) return true;
    if (lunarWindows.some((w) => sample.jd >= w.fromJd && sample.jd <= w.toJd))
      return false;
    const date = dateOfUtJd(sample.jd);
    // La Terre DESSINÉE, et non `originAU`, qui regarde les segments lunaires livrés.
    const planetPos = service.getCentreAU(enc.planet, date);
    const p = baseline(date);
    if (!planetPos || !p) return false;
    return (
      p.sub(planetPos).distanceTo(sample.rel) * KM_PER_AU >
      SEGMENT_SHARE * sample.rKm
    );
  });

  // 3. Témoin aux nœuds du binaire héliocentrique (deux nœuds de la rencontre).
  const entry = manifest.bodies[enc.probe];
  const k = Math.ceil((enc.fromJd - entry.startJdTdb) / entry.stepDays);
  const first = Math.min(k, entry.sampleCount - 2);
  const nodes = [first, first + 1].map(
    (i) => entry.startJdTdb + i * entry.stepDays
  );
  const witness = await truth(
    target.command,
    target.expect,
    nodes[0],
    nodes[0],
    0,
    nodes
  );
  let witnessKm = 0;
  for (const row of witness)
    witnessKm = Math.max(
      witnessKm,
      baseline(dateOfTdbJd(row.jd)).distanceTo(sceneOfKm(row.km)) * KM_PER_AU
    );
  if (witnessKm > 1)
    throw new Error(
      `${enc.probe} / ${enc.planet} : témoin aux nœuds à ${witnessKm.toFixed(3)} km, ` +
        'la MESURE est fausse (repère, centre ou échelle de temps), pas l’interpolation'
    );

  // 2 bis. Le segment : sur l'intervalle où le fichier héliocentrique échoue, élargi de 6 h et
  // arrondi à l'heure, le pas le plus GROSSIER dont la simulation tient la moitié de la borne.
  let plan = null;
  let note = '';
  if (failing.length > 0) {
    const spare = enc.planet === 'moon' ? 1 / 24 : 0.25;
    const needFrom = failing[0].jd - spare;
    const needTo = failing.at(-1).jd + spare;
    const covering = shippedSegments.find(
      ([, e]) =>
        e.segmentOf === enc.probe &&
        e.startJdTdb < needTo &&
        gridEnd(e) > needFrom
    );
    if (covering) {
      note = `couverte par le segment livré ${covering[0]}`;
    } else {
      const orbital = needTo - needFrom > ORBITAL_PHASE_DAYS;
      // Le début s'arrondit à l'heure SUIVANTE, jamais avant le fichier ; quand cet arrondi
      // laisserait dehors plus de deux minutes hors borne (DART, dont le fichier commence à
      // 23:15:33), le segment commence avec le fichier, à la seconde.
      const roundedStart = hourIso(
        Math.max(needFrom, entry.startJdTdb),
        Math.ceil
      );
      const startIso =
        msOfIso(roundedStart) / MS_PER_DAY + UNIX_EPOCH_JD >
        failing[0].jd + 2 / 1440
          ? isoOfMs(
              Math.round((entry.startJdTdb - UNIX_EPOCH_JD) * 86_400) * 1000
            )
          : roundedStart;
      // La fin se pose sur la GRILLE du segment, arrondie vers le haut : arrondie à l'heure
      // seulement, le dernier nœud tombait jusqu'à un pas AVANT la fin voulue, et ces heures
      // retombaient sur le fichier héliocentrique (Juno le 2028-08-28 : 21 000 km au pas de 12 h).
      // Les deux chaînes sont lues par Horizons dans la même échelle, donc leur écart en est un.
      const lastJd = Math.min(needTo, gridEnd(entry));
      const startMs = msOfIso(startIso);
      const stopOnGrid = (stepMinutes) => {
        const step = stepMinutes * 60_000;
        const wanted = (lastJd - UNIX_EPOCH_JD) * MS_PER_DAY;
        // Une demi-seconde de tolérance : un jour julien arrondi mettait 09:50 une fraction de milliseconde après la fin (Stardust).
        const limit = (gridEnd(entry) - UNIX_EPOCH_JD) * MS_PER_DAY + 500;
        let n = Math.ceil((wanted - startMs) / step);
        while (n > 0 && startMs + n * step > limit) n--;
        return isoOfMs(startMs + n * step);
      };
      // Le segment d'un petit corps se lit sur la paire dessinée (cf. `segmentStates`).
      const segmentCenter = smallBody ? { minus: bodyCommand(enc) } : center.id;
      const mu = dynamicsByBody[enc.planet]?.attractorMu;
      if (!(mu > 0))
        throw new Error(`aucune masse au catalogue pour ${enc.planet}`);
      const name = segmentName(enc, closestIso);
      // Les détails DÉJÀ LIVRÉS de cette rencontre s'écartent pendant qu'on la replanifie : ils cachaient les défauts du pas grossier, qui
      // « tenait » alors seul, et la seconde passe les retirait du plan (les atterrissages sur Mars, Akatsuki, 2026-12-30).
      // Le segment livré du même nom s'écarte et REVIENT aussi : simuler sous son nom l'effaçait, et les passages lunaires suivants se
      // jugeaient sans le segment terrestre qui les recouvre (EQUULEUS, Wind : « tenu » ici, 8 à 13 % à l'écran, 2026-12-30).
      const shippedDetails = [...service.bodies].filter(
        ([key]) => key === name || key.startsWith(`${name}-`)
      );
      for (const [key] of shippedDetails) service.bodies.delete(key);
      if (shippedDetails.length > 0) service._segmentIndex = null;
      // La même dynamique que le service : la gravité de la planète, et son aplatissement
      // quand le manifeste le publie (`pnpm ephemeris:oblateness`).
      const flat = manifest.bodies[enc.planet]?.oblateness;
      const dynamics = {
        mu,
        ...(flat ? { oblateness: oblatenessOf(flat) } : {}),
      };
      // AUTOUR D'UN PETIT CORPS, les ancres suivent les MANŒUVRES (méthode du segment de
      // BepiColombo, `core/impulseDetection.ts`) : un tirage au pas de 10 min, les poussées
      // lues dans ses résidus à deux corps, puis le pas le plus grossier qui ne met jamais deux
      // poussées dans un même intervalle et dont la simulation tient la borne.
      if (smallBody) {
        const smallBodyPlan = await planAroundManoeuvres({
          fileEndJd: gridEnd(entry),
          enc,
          name,
          target,
          segmentCenter,
          startIso,
          stopOnGrid,
          dynamics: { mu },
          samples,
        });
        if (smallBodyPlan.plan) plan = smallBodyPlan.plan;
        else {
          note = smallBodyPlan.note;
          enc.unresolved = smallBodyPlan.unresolved;
        }
      }
      const candidates = smallBody
        ? []
        : orbital
          ? ORBITAL_STEPS_MINUTES
          : SEGMENT_STEPS_MINUTES;
      // UNE ROUTE QUI FINIT SUR UN MONDE (les trois capsules, 2026-12-31) : un pas dont la grille s'arrête avant elle laisse ses dernières
      // minutes au fichier d'un jour, 27 à 47 % faux là où la visite regarde, et la détection, arrêtée un quart d'heure plus tôt, ne le voit pas.
      const leavesTail = (stepMinutes) =>
        lastJd >= gridEnd(entry) &&
        (gridEnd(entry) - UNIX_EPOCH_JD) * MS_PER_DAY -
          msOfIso(stopOnGrid(stepMinutes)) >
          2 * 60_000;
      // Ce pas de 5 min ne vaut que pour une arrivée : sur une phase EN ORBITE il court-circuitait la recherche des poussées qui suit, et
      // demandait 175 Mo pour sept observatoires de la Terre (2026-12-31).
      const reaching = (
        smallBody ? [] : orbital ? candidates : [...candidates, 5]
      ).filter((step) => !leavesTail(step));
      for (const stepMinutes of reaching.length > 0 ? reaching : candidates) {
        const stopIso = stopOnGrid(stepMinutes);
        const states = await segmentStates(
          target.command,
          target.expect,
          segmentCenter,
          startIso,
          stopIso,
          stepMinutes
        );
        const sampleCount = states.samples.length / 6;
        if (sampleCount < 3) continue;
        enlist(name, {
          manifest: {
            file: 'simulation',
            target: target.command,
            center: enc.planet,
            startJdTdb: states.startJdTdb,
            stepDays: states.stepDays,
            sampleCount,
            segmentOf: enc.probe,
          },
          samples: states.samples,
          dynamics,
        });
        const served = (d) => service.getHeliocentricAU(enc.probe, d);
        let simulated = measure(enc, samples, served);
        // Une POUSSÉE (la mise en orbite) casse la propagation d'un intervalle : on la cherche
        // là où la simulation déborde, et on la publie pour être propagée d'un seul côté.
        let impulses = [];
        if (simulated.share > SEGMENT_SHARE) {
          impulses = await findImpulses(
            enc,
            samples,
            service.bodies.get(name),
            segmentCenter,
            dynamics
          );
          if (impulses.length > 0) {
            service.bodies.get(name).manifest.impulses = impulses;
            simulated = measure(enc, samples, served);
          }
        }
        service.bodies.delete(name);
        if (simulated.share <= SEGMENT_SHARE) {
          plan = {
            name,
            kind: orbital ? 'orbit' : 'flyby',
            from: startIso,
            to: stopIso,
            stepMinutes,
            bytes: sampleCount * 48,
            simulatedKm: simulated.errKm,
            simulatedShare: simulated.share,
            ...(impulses.length > 0 ? { impulses } : {}),
          };
          break;
        }
      }
      // UNE PHASE EN ORBITE AUX MANŒUVRES NOMBREUSES (Mars Express, ExoMars TGO, 2026-10-11) :
      // au-delà de MAX_IMPULSES épisodes, la recherche ci-dessus renonce. La phase se planifie
      // alors comme autour d'un petit corps : un tirage au pas de 10 min de TOUTE la phase, les
      // poussées lues dans ses résidus sous la dynamique du service (J2 compris), puis le pas le
      // plus grossier qui tient, et des détails là où les manœuvres se suivent.
      // Une ARRIVÉE AU SOL (InSight, Curiosity, Perseverance, 2026-12-30) casse la propagation de la même façon : freinage, parachute,
      // puis une sonde posée qui tourne avec Mars. Même remède, et la rencontre reste un passage, pas une phase en orbite.
      if (!plan && !smallBody) {
        // Une phase qui court jusqu'à la FIN du fichier y pose son dernier nœud : son début est
        // reculé sur la grille de 12 h qui y aboutit, et tous les pas candidats la divisent.
        // Sans cela, le dernier nœud de Mars Express tombait à 19 h, cinq heures avant la fin
        // du fichier, que le fichier au pas d'un jour servait à 30 504 km près (2026-10-11).
        const toEnd = lastJd >= gridEnd(entry);
        const coarsest = PLANET_ORBIT_STEPS_MINUTES[0] * 60_000;
        const endMs = (gridEnd(entry) - UNIX_EPOCH_JD) * MS_PER_DAY;
        const alignedMs = toEnd
          ? endMs - Math.ceil((endMs - startMs) / coarsest) * coarsest
          : startMs;
        const alignedIso = new Date(alignedMs)
          .toISOString()
          .slice(0, 16)
          .replace('T', ' ');
        const alignedStop = (stepMinutes) => {
          if (!toEnd) return stopOnGrid(stepMinutes);
          return new Date(endMs).toISOString().slice(0, 16).replace('T', ' ');
        };
        const many = await planAroundManoeuvres({
          fileEndJd: gridEnd(entry),
          enc,
          name,
          target,
          segmentCenter,
          startIso: alignedIso,
          stopOnGrid: alignedStop,
          dynamics,
          samples,
          thresholdKm: PLANET_MANOEUVRE_THRESHOLD_KM,
          steps: PLANET_ORBIT_STEPS_MINUTES,
          detailThresholdKm: PLANET_DETAIL_THRESHOLD_KM,
        });
        if (many.plan)
          plan = { ...many.plan, kind: orbital ? 'orbit' : 'flyby' };
        else {
          note = many.note;
          enc.unresolved = many.unresolved;
        }
      }
      for (const [key, value] of shippedDetails) enlist(key, value);
      if (!plan && !smallBody && !note)
        note = `aucun pas jusqu'à ${candidates.at(-1)} min ne tient la borne`;
    }
  }
  if (plan) segments.push(plan);

  // Vecteurs de référence pour la garde hors ligne : chaque périapse (minimum local de la
  // distance) et ses voisins à ±2 h, plus le pire écart servi ce jour.
  // Une rencontre que ce relevé ne corrige pas (couverte par un segment livré et sa propre
  // garde, ou phase en orbite) n'en porte aucun : la garde n'aurait rien à y tenir.
  const picks = new Set();
  if (!note) {
    const periapses = [];
    const per2h = Math.round(120 / step);
    const minima = [];
    for (let i = 1; i < samples.length - 1; i++)
      if (
        samples[i].rKm <= samples[i - 1].rKm &&
        samples[i].rKm < samples[i + 1].rKm
      )
        minima.push(i);
    // Une phase en orbite garde TOUS ses périapses jusqu'à MAX_ORBIT_PERIAPSES (Cassini : 889),
    // puis un sur k, répartis : 29 ans de Mars Express en compteraient quarante mille.
    const stride =
      plan?.kind === 'orbit'
        ? Math.max(1, Math.ceil(minima.length / MAX_ORBIT_PERIAPSES))
        : 1;
    minima
      .filter((_, n) => n % stride === 0)
      .forEach((i) => {
        for (const j of [i - per2h, i, i + per2h])
          if (samples[j]) periapses.push(j);
      });
    // Au plus MAX_REFERENCES par survol, répartis sur toute la liste ; TOUS les périapses d'une
    // phase en orbite, sans quoi la garde ne voit pas ce qui la fait tenir (sans le terme J2,
    // Juno restait à 0,87 % sur 12 références, le 2026-10-11).
    const every =
      plan?.kind === 'orbit'
        ? 1
        : Math.max(1, Math.ceil(periapses.length / MAX_REFERENCES));
    periapses.filter((_, i) => i % every === 0).forEach((j) => picks.add(j));
    const worstIndex = samples.findIndex((s) => s.jd === served.jd);
    if (worstIndex >= 0) picks.add(worstIndex);
    picks.add(samples.indexOf(closest));
  }
  Object.assign(enc, {
    closestKm: Math.round(closest.rKm),
    closestAt: closestIso,
    planetRadii: closest.rKm / planet.radiusKm,
    served,
    witnessKm,
    plan,
    note,
    reference: [...picks]
      .sort((a, b) => a - b)
      .map((i) => ({
        date: dateOfUtJd(samples[i].jd).toISOString(),
        km: samples[i].km.map((v) => Number(v.toFixed(3))),
      })),
  });
  const verdict = served.share <= MAX_SHARE ? 'tenu' : 'HORS BORNE';
  console.log(
    `${enc.probe.padEnd(19)} ${enc.planet.padEnd(8)} ${closestIso.slice(0, 10)} ` +
      `au plus près ${String(enc.closestKm).padStart(9)} km ; servi ${served.errKm.toFixed(0).padStart(7)} km ` +
      `(${(served.share * 100).toFixed(2)} %) : ${verdict.padEnd(10)} ; témoin ${witnessKm.toFixed(3)} km ; ` +
      (referenceKm === null
        ? ''
        : `référence de mission à ${referenceKm.toFixed(1)} km ; `) +
      (plan
        ? `segment ${plan.from} → ${plan.to} au pas de ${plan.stepMinutes} min, ${plan.bytes} o, ` +
          `simulé ${plan.simulatedKm.toFixed(1)} km (${(plan.simulatedShare * 100).toFixed(3)} %)`
        : note || 'aucun segment nécessaire')
  );
}

for (const [command, at] of Object.entries(coverageClips))
  console.log(
    `Horizons ne sert ${command} que jusqu'au ${at} UT : la mesure s'arrête là`
  );
const outside = encounters.filter((e) => e.served.share > MAX_SHARE);
// Une rencontre hors borne n'est un ÉCHEC que sans raison écrite : couverte par un segment
// livré qui a sa propre garde, ou phase en orbite qui se traite à part (ligne 45.10, pas 2).
const unexplained = outside.filter((e) => !e.note);
console.log(
  `\n${encounters.length} rencontres, ${outside.length} hors de la borne de ${MAX_SHARE * 100} % ` +
    `(${unexplained.length} sans raison écrite) ; ` +
    `${segments.length} segments planifiés, ${segments.reduce((a, s) => a + s.bytes, 0)} octets ` +
    `(${apiCalls} appels Horizons, ${cacheHits} réponses en cache)`
);

if (WRITE) {
  const measured = encounters.map((e) => ({
    probe: e.probe,
    planet: e.planet,
    from: dateOfUtJd(e.fromJd).toISOString(),
    to: dateOfUtJd(e.toJd).toISOString(),
    closestKm: e.closestKm,
    closestAt: e.closestAt,
    ...(e.plan
      ? {
          segment: {
            name: e.plan.name,
            kind: e.plan.kind,
            from: e.plan.from,
            to: e.plan.to,
            stepMinutes: e.plan.stepMinutes,
            ...(e.plan.impulses ? { impulses: e.plan.impulses } : {}),
            ...(e.plan.relativeTo ? { relativeTo: e.plan.relativeTo } : {}),
            ...(e.plan.withoutMargin ? { withoutMargin: true } : {}),
            ...(e.plan.details
              ? {
                  details: e.plan.details.map((d) => ({
                    name: d.name,
                    from: d.from,
                    to: d.to,
                    stepMinutes: d.stepMinutes,
                    ...(d.impulses ? { impulses: d.impulses } : {}),
                  })),
                }
              : {}),
          },
        }
      : {}),
    ...(e.note ? { note: e.note } : {}),
    ...(e.unresolved ? { unresolved: e.unresolved } : {}),
    reference: e.reference,
  }));
  const records = carried
    ? [
        ...carried.encounters.filter((e) => !ONLY.includes(e.probe)),
        ...measured,
      ].sort((a, b) => a.probe.localeCompare(b.probe))
    : measured;
  const document = {
    $comment:
      'Écrit par `pnpm ephemeris:flybys --write` (scripts/measure-flybys.mjs), jamais à la main. ' +
      'Rencontres DÉTECTÉES sur la trajectoire vraie (Horizons) : séjour dans la sphère d’influence de Laplace ' +
      'd’une planète, élargi d’un jour de chaque côté. `segment` : le plan que `pnpm ephemeris:generate` lit. ' +
      'Vecteurs de référence RELATIFS au centre de la planète, écliptique J2000, km, dates UT.',
    source:
      'NASA/JPL Horizons, CENTER 500@<planète>, ECLIPTIC J2000, VEC_CORR NONE, UT',
    maxShare: MAX_SHARE,
    segmentShare: SEGMENT_SHARE,
    // Toutes les sondes RELEVÉES, y compris celles qui ne rencontrent aucune planète (Pioneer 6, ACE) : sans elles, le relevé partiel
    // suivant croyait leur fichier non couvert et refusait d'écrire.
    files: Object.fromEntries(
      order
        .filter(
          (p) =>
            manifest.bodies[p] &&
            (!ONLY || ONLY.includes(p) || carried?.files[p] !== undefined)
        )
        .sort((a, b) => a.localeCompare(b))
        .map((p) => [p, manifest.bodies[p].file])
    ),
    encounters: records,
  };
  // Un vecteur par ligne : le fichier se relit, et un diff de régénération reste lisible.
  const text = JSON.stringify(document, null, 1).replace(
    /\[\n\s*(-?[\d.e+-]+),\n\s*(-?[\d.e+-]+),\n\s*(-?[\d.e+-]+)\n\s*\]/g,
    '[$1, $2, $3]'
  );
  writeFileSync(OUT, `${text}\n`);
  console.log(`écrit ${OUT}`);
}

await loader.close();
process.exitCode = unexplained.length > 0 ? 1 : 0;
