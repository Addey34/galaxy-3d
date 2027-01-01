/**
 * Les six couches d'événements terrestres, déclarées sur la forme commune d'`earthEvents.ts`.
 *
 * Un fichier par fournisseur aurait dupliqué quatre lignes de déclaration ; ce module est le
 * point où les deux clients bruts (`usgsEarthquakes`, `nasaEonet`) deviennent des couches que
 * l'overlay et le panneau consomment sans les connaître. Il ne contient AUCUNE règle de temps :
 * chaque événement déclare sa nature, et `core/temporal.ts` en tire la catégorie visible.
 */
import { DAY_MS } from './temporal';
import {
  emptyBatch,
  type EarthEvent,
  type EarthEventBatch,
  type EarthEventLayer,
} from './earthEvents';
import {
  earthquakeQueryKey,
  earthquakeWindow,
  fetchEarthquakes,
  EARTHQUAKE_MIN_MAGNITUDE,
  EARTHQUAKE_WINDOW_DAYS,
  type Earthquake,
} from './usgsEarthquakes';
import {
  fetchNaturalEvents,
  naturalEventQueryKey,
  naturalEventWindow,
  EONET_WINDOW_DAYS,
  type NaturalEvent,
} from './nasaEonet';
import {
  fireballsIn,
  fireballWeight,
  fireballWindow,
  FIREBALLS_START,
  FIREBALL_WINDOW_DAYS,
  type Fireball,
  type FireballFile,
} from './fireballs';
import {
  meteoritesUntil,
  meteoriteWeight,
  type Meteorite,
  type MeteoriteFile,
} from './meteorites';
import {
  craterWeight,
  decodeCrater,
  type Crater,
  type CraterFile,
} from './impactCraters';
import {
  bestMoment,
  cyclonesOn,
  cycloneWeight,
  decodeCyclone,
  CYCLONES_START,
  type Cyclone,
  type CycloneFile,
} from './cyclones';
import { PROVIDER_NAMES } from './providerNames';

/** Magnitude au-delà de laquelle un marqueur atteint son poids maximal. */
const MAX_PLOTTED_MAGNITUDE = 9.5;

/** Accent unique des séismes : la magnitude est portée par la TAILLE, pas par la teinte. */
const EARTHQUAKE_COLOR = 0xff7a4d;

/**
 * Couleurs par catégorie EONET, sur les 13 identifiants publiés par
 * `https://eonet.gsfc.nasa.gov/api/v3/categories` (relevés le 2026-09-20). Une catégorie
 * inconnue garde la couleur de repli : EONET peut en ajouter, et une couche qui refuserait
 * l'événement plutôt que sa couleur perdrait une information réelle.
 */
const EONET_CATEGORY_COLORS: Readonly<Record<string, number>> = {
  drought: 0xd8b26a,
  dustHaze: 0xbfa98a,
  earthquakes: 0xff7a4d,
  floods: 0x5aa9e6,
  landslides: 0xa9785a,
  manmade: 0x9f8fd0,
  seaLakeIce: 0x9fe7ff,
  severeStorms: 0x6fd3c7,
  snow: 0xe6f0ff,
  tempExtremes: 0xff9f6a,
  volcanoes: 0xff5a5a,
  waterColor: 0x7fd18f,
  wildfires: 0xff4d2e,
};
const EONET_FALLBACK_COLOR = 0xc8d4e6;

/** Un jaune clair, loin du rouge des séismes et des incendies. */
const FIREBALL_COLOR = 0xffe98a;

/** Le blanc bleuté d'un tourbillon ; la couleur de la route, elle, dit le vent. */
const CYCLONE_COLOR = 0xdbeaff;

/** Un vert d'eau : aucune autre couche ne l'emploie. */
const METEORITE_COLOR = 0x8ff0c4;

/** Un rose vif : il se détache du sol, des forêts et de la glace, et aucune autre couche ne l'emploie. */
const CRATER_COLOR = 0xff8ad1;

/** Longueur maximale d'un titre peint à côté d'un marqueur. */
const MAX_LABEL_CHARS = 28;

function shorten(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length <= MAX_LABEL_CHARS) return trimmed;
  return `${trimmed.slice(0, MAX_LABEL_CHARS - 1).trimEnd()}…`;
}

/**
 * Un séisme → un événement peint. Sa nature est une MESURE d'un instant : la solution
 * d'origine date la rupture, elle ne décrit aucune durée.
 */
export function earthquakeToEvent(quake: Earthquake): EarthEvent {
  const span = MAX_PLOTTED_MAGNITUDE - EARTHQUAKE_MIN_MAGNITUDE;
  const weight = Math.min(
    Math.max((quake.magnitude - EARTHQUAKE_MIN_MAGNITUDE) / span, 0),
    1
  );
  return {
    id: quake.id,
    latitudeDeg: quake.latitudeDeg,
    longitudeDeg: quake.longitudeDeg,
    label: `M${quake.magnitude.toFixed(1)}`,
    weight,
    color: EARTHQUAKE_COLOR,
    product: {
      kind: 'measurement',
      validTime: { from: quake.timeMs, to: quake.timeMs },
    },
  };
}

/**
 * Un événement EONET → un événement peint. `closed: null` devient `openEnded` : l'intervalle
 * n'a pas de fin DÉCLARÉE, et c'est ce que le panneau écrit (« en cours »). Le poids est
 * constant, faute d'échelle commune entre un incendie et une banquise.
 */
export function naturalEventToEvent(event: NaturalEvent): EarthEvent {
  const closed = event.closedMs;
  return {
    id: event.id,
    latitudeDeg: event.latitudeDeg,
    longitudeDeg: event.longitudeDeg,
    label: shorten(event.title || event.categoryTitle),
    weight: 0.5,
    color: EONET_CATEGORY_COLORS[event.categoryId] ?? EONET_FALLBACK_COLOR,
    product: {
      kind: 'report',
      validTime: { from: event.startMs, to: closed ?? event.reportedMs },
      openEnded: closed === null,
    },
  };
}

/**
 * Couche des séismes (USGS). `fetchImpl` n'existe que pour les tests : la production passe le
 * `fetch` du navigateur.
 */
export function earthquakeLayer(
  fetchImpl: typeof fetch = fetch
): EarthEventLayer {
  return {
    id: 'earthquakes',
    providerId: 'usgs-earthquake-catalog',
    labelKey: 'earthEvents.quakes.label',
    noteKey: 'earthEvents.quakes.note',
    noteVars: {
      magnitude: EARTHQUAKE_MIN_MAGNITUDE,
      days: EARTHQUAKE_WINDOW_DAYS,
    },
    // La Terre doit occuper au moins ce rayon pour qu'un épicentre veuille dire un lieu.
    minEarthRadiusPx: 40,
    priority: 0,
    maxMarkers: 160,
    keyForDate: earthquakeQueryKey,
    async fetch(simulationTime, now, signal): Promise<EarthEventBatch> {
      const window = earthquakeWindow(simulationTime, now);
      if (!window) return emptyBatch(PROVIDER_NAMES.usgs);
      const quakes = await fetchEarthquakes(window, fetchImpl, signal);
      return {
        events: quakes.map(earthquakeToEvent),
        candidate: {
          id: `usgs-${window.to}`,
          label: PROVIDER_NAMES.usgs,
          url: '',
          realDate: new Date(window.to).toISOString(),
          approx: false,
          product: {
            kind: 'measurement',
            validTime: { from: window.from, to: window.to },
            // La fenêtre est arrêtée à l'instant du chargement, alors que l'horloge continue :
            // sans cette tolérance, le badge annonçait un écart à la scène au bout de cinq
            // secondes de lecture. Un jour est la granularité de la clé de requête.
            offsetToleranceMs: DAY_MS,
          },
        },
      };
    },
  };
}

/** Couche des événements naturels rapportés (NASA EONET). */
export function naturalEventLayer(
  fetchImpl: typeof fetch = fetch
): EarthEventLayer {
  return {
    id: 'natural-events',
    providerId: 'nasa-eonet',
    labelKey: 'earthEvents.natural.label',
    noteKey: 'earthEvents.natural.note',
    noteVars: { days: EONET_WINDOW_DAYS },
    minEarthRadiusPx: 40,
    priority: 1,
    maxMarkers: 120,
    keyForDate: naturalEventQueryKey,
    async fetch(simulationTime, now, signal): Promise<EarthEventBatch> {
      const window = naturalEventWindow(simulationTime, now);
      if (!window) return emptyBatch(PROVIDER_NAMES.eonet);
      const events = await fetchNaturalEvents(
        window,
        simulationTime,
        fetchImpl,
        signal
      );
      return {
        events: events.map(naturalEventToEvent),
        candidate: {
          id: `eonet-${window.to}`,
          label: PROVIDER_NAMES.eonet,
          url: '',
          realDate: new Date(window.to).toISOString(),
          approx: false,
          product: {
            kind: 'report',
            validTime: { from: window.from, to: window.to },
            offsetToleranceMs: DAY_MS,
          },
        },
      };
    },
  };
}

/** Un relevé livré avec l'application, lu une fois ; `null` s'il n'arrive pas, et la demande suivante réessaie. */
function snapshot<T>(
  path: string,
  fetchImpl: typeof fetch
): () => Promise<T | null> {
  let file: Promise<T | null> | null = null;
  return () =>
    (file ??= fetchImpl(path)
      .then(async (response) => {
        if (!response.ok) throw new Error(`${path} : ${response.status}`);
        return (await response.json()) as T;
      })
      .catch(() => {
        file = null;
        return null;
      }));
}

/** Une boule de feu → un événement peint. `label` est le nom de secours : l'interface écrit l'énergie dans la langue du visiteur. */
export function fireballToEvent(ball: Fireball): EarthEvent {
  return {
    id: `fireball-${ball.timeMs}`,
    latitudeDeg: ball.latitudeDeg,
    longitudeDeg: ball.longitudeDeg,
    label: `${ball.energyKt} kt`,
    weight: fireballWeight(ball.energyKt),
    color: FIREBALL_COLOR,
    product: {
      kind: 'measurement',
      validTime: { from: ball.timeMs, to: ball.timeMs },
    },
    fireball: ball,
  };
}

/**
 * Couche des boules de feu (CNEOS, JPL) : un INSTANTANÉ livré, lu une fois. La source n'est pas interrogée par l'application (pas de CORS),
 * et le fichier s'arrête au jour de sa lecture : une scène plus tardive reçoit la dernière année connue, avec son écart.
 */
export function fireballLayer(
  fetchImpl: typeof fetch = fetch
): EarthEventLayer {
  const load = snapshot<FireballFile>(
    '/assets/fireballs/events.json',
    fetchImpl
  );
  return {
    id: 'fireballs',
    labelKey: 'earthEvents.fireballs.label',
    noteKey: 'earthEvents.fireballs.note',
    noteVars: { days: FIREBALL_WINDOW_DAYS },
    minEarthRadiusPx: 40,
    priority: 3,
    maxMarkers: 120,
    keyForDate: (simulationTime) =>
      simulationTime.getTime() < FIREBALLS_START
        ? null
        : simulationTime.toISOString().slice(0, 10),
    async fetch(simulationTime): Promise<EarthEventBatch> {
      const known = await load();
      const window = known && fireballWindow(known, simulationTime);
      if (!window) return emptyBatch(PROVIDER_NAMES.cneos);
      return {
        events: fireballsIn(known, window).map(fireballToEvent),
        candidate: {
          id: `cneos-${window.to}`,
          label: PROVIDER_NAMES.cneos,
          url: '',
          realDate: new Date(window.to).toISOString(),
          approx: false,
          product: {
            kind: 'measurement',
            validTime: { from: window.from, to: window.to },
            offsetToleranceMs: DAY_MS,
          },
        },
      };
    },
  };
}

/** Un cyclone → un événement peint. `label` est le nom de secours, l'interface nomme ceux qui n'en ont pas. */
export function cycloneToEvent(
  cyclone: Cyclone,
  /** Ce qui suit son nom : l'année, ou le mois quand un autre porte le même nom cette année-là. */
  when = String(cyclone.year)
): EarthEvent {
  const { track, name } = cyclone;
  const { latitudeDeg, longitudeDeg } = bestMoment(cyclone);
  return {
    id: `cyclone-${track[0]!.timeMs}-${name || track[0]!.longitudeDeg}`,
    latitudeDeg,
    longitudeDeg,
    label: `${name} (${when})`,
    weight: cycloneWeight(cyclone.peakKnots),
    color: CYCLONE_COLOR,
    product: {
      kind: 'measurement',
      validTime: { from: track[0]!.timeMs, to: track.at(-1)!.timeMs },
    },
    cyclone,
  };
}

/** Tout le relevé, chacun sous un nom qui ne désigne que lui : trois noms servent à deux océans la même année, et quelques-uns n'en ont pas. */
export function cycloneEvents(file: Pick<CycloneFile, 'storms'>): EarthEvent[] {
  const storms = file.storms.map(decodeCyclone);
  const key = ({ name, year }: Cyclone): string => `${name} ${year}`;
  const seen = new Map<string, number>();
  for (const storm of storms)
    seen.set(key(storm), (seen.get(key(storm)) ?? 0) + 1);
  return storms.map((storm) =>
    cycloneToEvent(
      storm,
      storm.name && seen.get(key(storm)) === 1
        ? undefined
        : new Date(storm.track[0]!.timeMs).toISOString().slice(0, 7)
    )
  );
}

/** Couche des cyclones (NOAA, IBTrACS) : un relevé livré. Ceux qui existent le jour de la scène ; tous les autres par leur nom. */
export function cycloneLayer(fetchImpl: typeof fetch = fetch): EarthEventLayer {
  const load = snapshot<CycloneFile>('/assets/cyclones/tracks.json', fetchImpl);
  let known: { file: CycloneFile; all: EarthEvent[] } | null = null;
  return {
    id: 'cyclones',
    labelKey: 'earthEvents.cyclones.label',
    noteKey: 'earthEvents.cyclones.note',
    noteVars: {},
    searchKey: 'earthEvents.cyclones.search',
    emptyKey: 'earthEvents.cyclones.none',
    minEarthRadiusPx: 40,
    priority: 2,
    maxMarkers: 30,
    keyForDate: (simulationTime) => simulationTime.toISOString().slice(0, 10),
    async fetch(simulationTime): Promise<EarthEventBatch> {
      const file = await load();
      const label = PROVIDER_NAMES.ibtracs;
      if (!file) return emptyBatch(label);
      if (known?.file !== file) known = { file, all: cycloneEvents(file) };
      const { all } = known;
      const today = new Set(
        cyclonesOn(
          all.map(({ cyclone }) => cyclone!),
          simulationTime
        )
      );
      const to = Math.min(
        Math.max(simulationTime.getTime(), CYCLONES_START),
        Date.parse(`${file.retrieved}T00:00:00Z`)
      );
      return {
        events: all.filter(({ cyclone }) => today.has(cyclone!)),
        known: all,
        candidate: {
          id: `ibtracs-${to}`,
          label,
          url: '',
          realDate: new Date(to).toISOString(),
          approx: false,
          product: {
            kind: 'measurement',
            validTime: { from: CYCLONES_START, to },
            offsetToleranceMs: DAY_MS,
          },
        },
      };
    },
  };
}

/** Une météorite → un événement peint. Un témoin l'a RAPPORTÉE : ce n'est pas une mesure. */
export function meteoriteToEvent(meteorite: Meteorite): EarthEvent {
  return {
    id: `meteorite-${meteorite.name}`,
    latitudeDeg: meteorite.latitudeDeg,
    longitudeDeg: meteorite.longitudeDeg,
    label: meteorite.name,
    weight: meteoriteWeight(meteorite.grams),
    color: METEORITE_COLOR,
    product: {
      kind: 'report',
      validTime: { from: meteorite.from, to: meteorite.to },
    },
    meteorite,
  };
}

/** Le jour où s'arrête le catalogue, et l'année de la plus ancienne chute qu'il situe (un test les compare au fichier). */
export const METEORITES_UNTIL = Date.UTC(2002, 6, 1) - 1;
export const METEORITES_START = Date.UTC(861, 0, 1);

/** Couche des météorites (Muséum de Londres) : un relevé livré. Toutes celles qu'on connaissait à la date de la scène, jamais une fenêtre. */
export function meteoriteLayer(
  fetchImpl: typeof fetch = fetch
): EarthEventLayer {
  const load = snapshot<MeteoriteFile>(
    '/assets/meteorites/catalogue.json',
    fetchImpl
  );
  return {
    id: 'meteorites',
    labelKey: 'earthEvents.meteorites.label',
    noteKey: 'earthEvents.meteorites.note',
    noteVars: {},
    searchKey: 'earthEvents.meteorites.search',
    minEarthRadiusPx: 40,
    priority: 4,
    // Toutes : la carte EST l'information, et un repère ne coûte qu'un cercle.
    maxMarkers: 1200,
    keyForDate: (simulationTime) =>
      simulationTime.getTime() < METEORITES_START
        ? null
        : simulationTime.toISOString().slice(0, 10),
    async fetch(simulationTime): Promise<EarthEventBatch> {
      const known = await load();
      const label = PROVIDER_NAMES.nhm;
      if (!known) return emptyBatch(label);
      const to = Math.min(simulationTime.getTime(), METEORITES_UNTIL);
      return {
        events: meteoritesUntil(known, simulationTime).map(meteoriteToEvent),
        candidate: {
          id: `nhm-${to}`,
          label,
          url: '',
          realDate: new Date(to).toISOString(),
          approx: false,
          product: {
            kind: 'report',
            validTime: { from: METEORITES_START, to },
            offsetToleranceMs: DAY_MS,
          },
        },
      };
    },
  };
}

/** Le mois où la liste des cratères a paru (un test le compare au fichier). */
export const CRATERS_PUBLISHED = {
  from: Date.UTC(2020, 0, 1),
  to: Date.UTC(2020, 1, 1) - 1,
} as const;

/** Un cratère → un repère peint. Son âge se compte en millions d'années : il n'a pas de date, et la scène ne le fait pas disparaître. */
export function craterToEvent(crater: Crater): EarthEvent {
  return {
    id: `crater-${crater.name}`,
    latitudeDeg: crater.latitudeDeg,
    longitudeDeg: crater.longitudeDeg,
    label: crater.name,
    weight: craterWeight(crater.highKm),
    color: CRATER_COLOR,
    product: { kind: 'report', validTime: CRATERS_PUBLISHED },
    crater,
  };
}

/** Couche des cratères d'impact (Schmieder et Kring 2020) : un relevé livré, le même à toute date. */
export function craterLayer(fetchImpl: typeof fetch = fetch): EarthEventLayer {
  const load = snapshot<CraterFile>('/assets/craters/earth.json', fetchImpl);
  return {
    id: 'craters',
    labelKey: 'earthEvents.craters.label',
    noteKey: 'earthEvents.craters.note',
    noteVars: {},
    searchKey: 'earthEvents.craters.search',
    minEarthRadiusPx: 40,
    priority: 5,
    maxMarkers: 200,
    keyForDate: () => 'craters',
    async fetch(): Promise<EarthEventBatch> {
      const known = await load();
      const label = PROVIDER_NAMES.craters;
      if (!known) return emptyBatch(label);
      return {
        events: known.craters.map((row) => craterToEvent(decodeCrater(row))),
        candidate: {
          id: 'craters-2020',
          label,
          url: '',
          realDate: new Date(CRATERS_PUBLISHED.from).toISOString(),
          approx: false,
          product: { kind: 'report', validTime: CRATERS_PUBLISHED },
        },
      };
    },
  };
}
