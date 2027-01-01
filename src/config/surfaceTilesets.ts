/**
 * FAÇADE D'EXÉCUTION des jeux de tuiles d'imagerie (lot 9, phase 9C).
 *
 * Même rôle que `config/factSources.ts` vis-à-vis de `registry/providers/` : le registre est de
 * la DONNÉE, ce module est ce que l'application en lit. Ajouter un corps à l'imagerie streamée
 * n'est donc qu'une fiche de plus dans `src/registry/products/tilesets/` — c'est le contrat que
 * la phase 9E vérifiera avec Mars.
 *
 * **Ce module n'est chargé qu'à l'approche d'une surface.** Il n'est importé que par
 * `components/surface/`, lui-même chargé par un `import()` dynamique : les fiches ne pèsent donc
 * rien dans le bundle de démarrage. Il n'importe surtout PAS `registry/products/index.ts`, qui
 * tire TOUTES les fiches de texture, ni `registry/providers/`, dont la prose des conditions en
 * quatre langues n'a rien à faire dans un navigateur (le défaut mesuré au lot 8). Aucun nombre
 * ici : il bouge à chaque fiche ajoutée, et il annonçait 63 pour 64 au 2026-09-28.
 */
import { loadDeadline, withDeadline } from '@/core/loadDeadline';
import type { AcquiredBasis } from '@/core/imageryProvenance';
import type { ImageryTilesetProduct } from '@/registry/schema/product';
import type { TileMatrixShape } from '@/core/tilePyramid';
import type { TileService } from '@/core/tileUrl';
import type { OceanMatch } from '@/core/oceanMatch';
import type { DatedProduct, TimeInterval } from '@/core/temporal';

import { GIBS_SNPP_LAST_HEALTHY_DATE } from '@/core/gibsClouds';
import {
  lastCompleteDay,
  parseDayDomain,
  publishedDay,
  type DayRange,
} from '@/core/timeDomain';
import { REALTIME_CLOUDS_SETTINGS } from './engine';
import Logger from '@/utils/Logger';
import regionalCoverage from './regionalCoverage.json';
import type {
  BoxCoverage,
  RegionalCoverage,
  RegionalSource,
} from '@/core/regionalImagery';

/**
 * TypeScript ÉLARGIT les chaînes d'un import JSON (`"type": "tileset"` arrive typé `string`).
 * Le schéma Zod vérifie à l'exécution, fichier par fichier, ce que le compilateur ne voit plus
 * (`product.schema.test.ts`) ; cette assertion ne fait que rendre le littéral attendu.
 */
const asTileset = (record: unknown): ImageryTilesetProduct =>
  record as ImageryTilesetProduct;

const FICHES = Object.values(
  import.meta.glob('../registry/products/tilesets/*.json', {
    eager: true,
    import: 'default',
  })
).map(asTileset);

/** Ce que le moteur et le bandeau lisent d'un jeu de tuiles. */
export interface SurfaceTileset {
  id: string;
  body: string;
  title: string;
  mission: string;
  instrument: string;
  providerId: string;
  service: TileService;
  matrix: TileMatrixShape;
  minLevel: number;
  maxLevel: number;
  /** Finesse de la mosaïque publiée, en pixels par degré. */
  publishedPixelsPerDegree: number;
  /** Intervalle que la mosaïque décrit, prêt pour `core/temporal.ts`. */
  acquired: TimeInterval;
  /** Nature de l'intervalle, si la fiche la déclare (cf. `acquired.basis` du schéma). */
  acquiredBasis?: AcquiredBasis;
  /** Résolution effective, si la fiche la déclare (cf. `effectiveResolution` du schéma). */
  effectiveResolution?: 'varies-gap-filled';
  /** Crédit à afficher, tiré des `providers[]` STAC de la fiche. */
  credit: string;
  /** Jour (`AAAA-MM-JJ`) où la fiche a été relue à sa source : ce que cite une fiche d'activité. */
  verified?: string;
  /**
   * Couche DATÉE (lot 48) : gabarit de la réponse DescribeDomains, jeton `{TileMatrixSet}`
   * résolu. Absent pour une mosaïque. Une couche datée n'est jamais attachée telle quelle :
   * {@link tilesetForDay} la fige sur un jour publié.
   */
  domainsUrl?: string;
  /** Jour figé (`AAAA-MM-JJ`) d'une couche datée, posé par {@link tilesetForDay}. */
  day?: string;
  /** Année d'une ÉDITION annuelle d'un fond de rechange (lot 50), cf. {@link editionFor}. */
  edition?: number;
  /** Couleurs d'océan de la mosaïque et de la base, si la fiche les harmonise (cf. fiche). */
  oceanMatch?: OceanMatch;
  /** Fondre la frontière extérieure de la couverture (`core/coverageFeather`). */
  coverageFeather?: boolean;
  /** Couleur de l'eau prise à la base (`core/toneMatch`), pour une photo aérienne nationale. */
  waterFromBase?: true;
  /** Photo grise qui prend la teinte de la carte générale (`core/toneMatch`, `tintGrey`). */
  tintFromBase?: true;
  /** Un carré tout blanc est une absence de photo (`core/toneMatch`, `hasWhiteCell`). */
  whiteWhereMissing?: true;
  /** Le noir de l'image est une absence de mesure (`core/missingData`), pas du sol sombre. */
  noData?: 'black';
  /** Mosaïque posée seulement si on la choisit (cf. fiche, `optIn`). */
  optIn?: true;
}

function toTileset(fiche: ImageryTilesetProduct): SurfaceTileset {
  const [from, to] = fiche.acquired.interval[0]!;
  const time = fiche.service.time;
  return {
    id: fiche.id,
    body: fiche.body,
    title: fiche.title,
    mission: fiche.mission,
    instrument: fiche.instrument,
    providerId: fiche.providerId,
    service: {
      template: fiche.service.template,
      style: fiche.service.style,
      tileMatrixSet: fiche.service.tileMatrixSet,
      matrix: fiche.service.matrix,
      ...(fiche.service.centerLongitude && {
        centerLongitude: fiche.service.centerLongitude,
      }),
      ...(fiche.service.webMercator && {
        webMercator: fiche.service.webMercator,
      }),
    },
    matrix: fiche.service.matrix,
    minLevel: fiche.service.minLevel,
    maxLevel: fiche.service.maxLevel,
    publishedPixelsPerDegree: fiche.publishedPixelsPerDegree,
    // Une fin `null` est « en cours » au sens STAC (seule une couche datée le peut).
    acquired: {
      from: Date.parse(from!),
      to: to === null ? Number.POSITIVE_INFINITY : Date.parse(to!),
    },
    ...(fiche.acquired.basis ? { acquiredBasis: fiche.acquired.basis } : {}),
    ...(fiche.effectiveResolution
      ? { effectiveResolution: fiche.effectiveResolution }
      : {}),
    credit: fiche.providers.map((provider) => provider.name).join(' · '),
    verified: fiche.verified,
    ...(fiche.edition !== undefined ? { edition: fiche.edition } : {}),
    ...(fiche.oceanMatch ? { oceanMatch: fiche.oceanMatch } : {}),
    ...(fiche.coverageFeather ? { coverageFeather: true } : {}),
    ...(fiche.waterFromBase ? { waterFromBase: true as const } : {}),
    ...(fiche.tintFromBase ? { tintFromBase: true as const } : {}),
    ...(fiche.whiteWhereMissing ? { whiteWhereMissing: true as const } : {}),
    ...(fiche.noData ? { noData: fiche.noData } : {}),
    ...(fiche.optIn ? { optIn: true as const } : {}),
    ...(time
      ? {
          domainsUrl: time.domains
            .split('{TileMatrixSet}')
            .join(fiche.service.tileMatrixSet),
        }
      : {}),
  };
}

/** Les MOSAÏQUES déclarées, indexées par nom de corps du catalogue : la surface par défaut. */
export const SURFACE_TILESETS: ReadonlyMap<string, SurfaceTileset> = new Map(
  FICHES.filter(
    (fiche) => !fiche.service.time && !fiche.variant && !fiche.regional
  ).map((fiche) => [fiche.body, toTileset(fiche)])
);

/**
 * Les couches DATÉES (lot 48), indexées par corps : l'imagerie du jour de la scène, qu'un
 * réglage active et qui retombe sur la mosaïque de {@link SURFACE_TILESETS} pour tout jour que
 * la couche ne publie pas.
 */
/**
 * L'ORDRE des couches datées d'un corps, et la dernière journée où l'une d'elles vaut d'être choisie
 * (GAL-EARTH-DETAIL-001). La Terre du jour lisait Suomi NPP seul : la NOAA a cessé de le distribuer le
 * 2026-11-02, et GIBS rend 404 sans CORS pour tout jour absent de sa dimension, donc le réglage retombait
 * sur Blue Marble pour toute date de la scène à partir de ce jour. La chaîne reprend celle des nuages
 * (`core/layerSource.resolveCloudSources`) : SNPP jusqu'à son dernier jour SAIN mesuré (au-delà il publie
 * des images dégradées), puis NOAA-21, puis NOAA-20 ; même grille de 250 m, même projection, seule la couche
 * de la requête change. Une couche absente de cette table passe en dernier.
 */
const DATED_RANK: Readonly<Record<string, { rank: number; lastDay?: string }>> =
  {
    'earth-gibs-viirs-snpp-truecolor-250m': {
      rank: 0,
      lastDay: GIBS_SNPP_LAST_HEALTHY_DATE,
    },
    'earth-gibs-viirs-noaa21-truecolor-250m': { rank: 1 },
    'earth-gibs-viirs-noaa20-truecolor-250m': { rank: 2 },
  };

/** Les couches datées d'un corps, DANS L'ORDRE où le sélecteur de jour les essaie. */
export const DATED_SURFACE_CHAIN: ReadonlyMap<
  string,
  readonly SurfaceTileset[]
> = (() => {
  const byBody = new Map<string, SurfaceTileset[]>();
  const rank = (id: string): number => DATED_RANK[id]?.rank ?? 99;
  for (const fiche of FICHES.filter((candidate) => candidate.service.time)) {
    const list = byBody.get(fiche.body) ?? [];
    list.push(toTileset(fiche));
    byBody.set(fiche.body, list);
  }
  for (const list of byBody.values())
    list.sort((a, b) => rank(a.id) - rank(b.id) || a.id.localeCompare(b.id));
  return byBody;
})();

/** La PREMIÈRE couche datée de chaque corps (la plus prioritaire de sa chaîne). */
export const DATED_SURFACE_TILESETS: ReadonlyMap<string, SurfaceTileset> =
  new Map([...DATED_SURFACE_CHAIN].map(([body, chain]) => [body, chain[0]!]));

/** Fond de rechange d'un corps (lot 48), au vocabulaire fermé du schéma. */
export type SurfaceVariant = NonNullable<ImageryTilesetProduct['variant']>;

/**
 * Ce que le visiteur choisit pour le sol d'un corps : la mosaïque par défaut, la couche du jour
 * de la scène, ou un fond de rechange. Un choix que le corps ne propose pas retombe sur la
 * mosaïque : la Lune n'a pas de « lumières nocturnes », et le réglage vaut pour la Terre.
 *
 * `latest` n'est pas un réglage : c'est le fond de loin (`core/farBase`), que personne n'a demandé pour un
 * jour précis. La même couche que `daily`, à sa dernière journée FINIE (`core/timeDomain::lastCompleteDay`).
 */
export type SurfaceChoice = 'mosaic' | 'daily' | 'latest' | SurfaceVariant;

/** Les choix qui ne sont pas un fond de rechange : la mosaïque, et la couche datée sous ses deux formes. */
const isVariant = (choice: SurfaceChoice): choice is SurfaceVariant =>
  choice !== 'mosaic' && choice !== 'daily' && choice !== 'latest';

/**
 * Les fonds de rechange, par corps puis par variante : ses ÉDITIONS, dans l'ordre des années
 * (lot 50), ou une seule fiche pour un fond qui n'en a pas.
 */
export const SURFACE_VARIANTS: ReadonlyMap<
  string,
  ReadonlyMap<SurfaceVariant, readonly SurfaceTileset[]>
> = (() => {
  const byBody = new Map<string, Map<SurfaceVariant, SurfaceTileset[]>>();
  for (const fiche of FICHES) {
    if (!fiche.variant || fiche.regional) continue;
    const variants = byBody.get(fiche.body) ?? new Map();
    variants.set(fiche.variant, [
      ...(variants.get(fiche.variant) ?? []),
      toTileset(fiche),
    ]);
    byBody.set(fiche.body, variants);
  }
  for (const variants of byBody.values())
    for (const editions of variants.values())
      editions.sort((a, b) => (a.edition ?? 0) - (b.edition ?? 0));
  return byBody;
})();

/**
 * L'ÉDITION À MONTRER à une date (lot 50) : la dernière dont l'année est au plus celle de la
 * scène, sinon la première. Une édition porte le nom de l'année de sa mosaïque, et ses données
 * peuvent déborder sur l'année d'avant (« data 2017 & 2018 » pour 2018) : c'est son NOM qui
 * décide, et le bandeau publie l'intervalle de ses données.
 *
 * Avant la première édition, la première, et après la dernière, la dernière : le bandeau dit
 * alors l'écart entre la scène et les images, comme pour toute mosaïque.
 */
export function editionFor(
  editions: readonly SurfaceTileset[],
  date: Date
): SurfaceTileset | undefined {
  const year = date.getUTCFullYear();
  let found = editions[0];
  for (const edition of editions)
    if ((edition.edition ?? Number.NEGATIVE_INFINITY) <= year) found = edition;
  return found;
}

/**
 * La couche datée FIGÉE sur un jour publié : `{Time}` résolu dans le gabarit, et l'intervalle
 * décrit ramené à ce seul jour, puisque c'est ce que l'image montre.
 *
 * Le jour doit venir de `core/timeDomain.ts::publishedDay`, jamais de la date de la scène
 * directement : un jour dans un trou rend 404 sans CORS. Un gabarit laissé avec `{Time}` est
 * refusé par `core/tileUrl.ts`, donc oublier cette étape échoue au lieu d'émettre.
 */
export function tilesetForDay(
  dated: SurfaceTileset,
  day: string
): SurfaceTileset {
  const from = Date.parse(`${day}T00:00:00Z`);
  return {
    ...dated,
    id: `${dated.id}@${day}`,
    service: {
      ...dated.service,
      template: dated.service.template.split('{Time}').join(day),
    },
    acquired: { from, to: from + 86_400_000 - 1000 },
    day,
  };
}

/**
 * La couche datée de la Terre qui correspond à un candidat de la couche de nuages (GAL-EARTH-CLOUD-REGIONAL-001),
 * FIGÉE sur le jour que cette couche a posé. `sourceId` est son identifiant `couche:jour` (par exemple
 * `VIIRS_NOAA21_CorrectedReflectance_TrueColor:2026-11-20`). Rend `undefined` pour une couche qui n'a pas de fiche
 * de tuiles à 250 m (MODIS) : la couche régionale reste alors éteinte, plutôt que de poser une image voisine, d'un
 * autre satellite ou d'un autre jour.
 */
export function cloudTilesetForSource(
  body: string,
  sourceId: string,
  chain: ReadonlyMap<string, readonly SurfaceTileset[]> = DATED_SURFACE_CHAIN
): SurfaceTileset | undefined {
  const at = sourceId.lastIndexOf(':');
  if (at <= 0) return undefined;
  const layer = sourceId.slice(0, at);
  const day = sourceId.slice(at + 1);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return undefined;
  const dated = (chain.get(body) ?? []).find((entry) =>
    entry.service.template.includes(`/${layer}/`)
  );
  if (!dated) return undefined;
  // Le fondu de la frontière de couverture (`coverageFeather`) est celui du SOL : la couche régionale des
  // nuages ne le prend pas. Mesuré (GAL-EARTH-VISUAL-COHERENCE-001, Lisbonne, 502 km) : hérité de la fiche
  // VIIRS, il effaçait des carreaux de nuages au MILIEU de la couverture (voisins d'un autre niveau ou
  // encore invisibles), découpant le voile nuageux en rectangles. L'absence (`noData`) est aussi celle du sol :
  // les nuages s'extraient de la luminance, le noir n'y est déjà pas un nuage.
  const {
    coverageFeather: _ground,
    noData: _black,
    ...clouds
  } = tilesetForDay(dated, day);
  return clouds;
}

/**
 * L'ÉDITION COMPARÉE du rideau avant/après (lot 50, pas 2) : celle de l'année demandée, quand le
 * fond choisi est une série d'éditions qui la publie, et qu'elle n'est pas déjà celle qu'on
 * montre. Sinon `null` : pas de rideau, plutôt qu'un rideau entre deux images identiques.
 */
export function compareEdition(
  body: string,
  choice: SurfaceChoice,
  year: number | null,
  shown: SurfaceTileset | undefined,
  variants: ReadonlyMap<
    string,
    ReadonlyMap<SurfaceVariant, readonly SurfaceTileset[]>
  > = SURFACE_VARIANTS
): SurfaceTileset | null {
  if (year === null || !isVariant(choice)) return null;
  const found = variants
    .get(body)
    ?.get(choice)
    ?.find((edition) => edition.edition === year);
  return found && found !== shown ? found : null;
}

/**
 * Produit daté d'une mosaïque, pour `classifyTemporal`.
 *
 * `kind: 'measurement'` : une mosaïque est un assemblage d'images prises par un capteur, sur
 * l'intervalle de sa campagne. Aucune tolérance d'écart n'est déclarée et aucune fenêtre
 * `measured` : la mosaïque est servie TELLE QUELLE quelle que soit la date de la scène, parce
 * qu'elle ne décrit pas cette date mais la surface. La catégorie rendue est donc `observed`, ce
 * qui est exactement ce que le bandeau doit dire.
 */
export function tilesetProduct(tileset: SurfaceTileset): DatedProduct {
  return { kind: 'measurement', validTime: tileset.acquired };
}

/**
 * Couche DATÉE (lot 48) : la date de la scène est relue à cette cadence, celle des couches
 * météo datées (`ui/datedTextureLayer.ts`, 500 ms). Relue à chaque image, une horloge rapide
 * changerait de jour soixante fois par seconde et ne laisserait aucune tuile arriver.
 */
export const DATED_RECHECK_MS = 500;

/**
 * Les jours publiés d'une couche datée en gagnent un chaque jour : la réponse DescribeDomains
 * est relue au plus une fois par heure, et un échec est retenté au même rythme.
 */
export const DOMAIN_MAX_AGE_MS = 3_600_000;

/**
 * LE JEU À ATTACHER, image après image : la MOSAÏQUE du corps, ou, couche datée demandée, cette
 * couche figée sur le jour de la scène quand ce jour est publié (`latest` : sur la dernière journée finie).
 *
 * Tout autre cas retombe sur la mosaïque, y compris tant que les jours publiés ne sont pas
 * lus : on ne demande jamais un jour qu'on n'a pas vu dans la réponse (404 sans CORS sinon).
 * Le même objet est rendu tant que le jour ne change pas, parce que le moteur compare les jeux
 * par IDENTITÉ : un objet neuf à chaque image le ferait changer de génération à chaque image.
 *
 * Vit ici et non dans `ui/surfacePanel.ts`, qui est du démarrage : ce choix ne sert qu'à
 * l'approche, et il pesait près de deux kilo-octets dans un budget qui en gardait 2,5.
 */
export function createDatedChooser(options: {
  date: () => Date;
  /** Maintenant, au calendrier : ce qui dit si une journée est finie. */
  today?: () => Date;
  now?: () => number;
  fetchText?: (url: string) => Promise<string>;
  warn?: (message: string) => void;
  mosaics?: ReadonlyMap<string, SurfaceTileset>;
  dated?: ReadonlyMap<string, SurfaceTileset>;
  /** Les couches datées de chaque corps, dans l'ordre d'essai (par défaut {@link DATED_SURFACE_CHAIN}). */
  chain?: ReadonlyMap<string, readonly SurfaceTileset[]>;
  variants?: ReadonlyMap<
    string,
    ReadonlyMap<SurfaceVariant, readonly SurfaceTileset[]>
  >;
}): (body: string, choice: SurfaceChoice) => SurfaceTileset | undefined {
  const now = options.now ?? (() => performance.now());
  const today = options.today ?? (() => new Date());
  const fetchText =
    options.fetchText ??
    // Sous échéance : tant que la liste se lit, le choix du jour attend ; muette, elle l'attendait pour toujours.
    ((url: string) =>
      withDeadline(
        new AbortController().signal,
        loadDeadline(0),
        async (signal, onHeaders) => {
          const response = await fetch(url, { credentials: 'omit', signal });
          onHeaders();
          if (!response.ok) throw new Error(`jours publiés ${response.status}`);
          return response.text();
        }
      ));
  const warn = options.warn ?? ((message: string) => Logger.warn(message));
  const mosaics = options.mosaics ?? SURFACE_TILESETS;
  const chains: ReadonlyMap<string, readonly SurfaceTileset[]> =
    options.chain ??
    (options.dated
      ? new Map([...options.dated].map(([body, tileset]) => [body, [tileset]]))
      : DATED_SURFACE_CHAIN);
  const variantSets = options.variants ?? SURFACE_VARIANTS;

  // Une dimension par COUCHE (clé : l'identifiant de la fiche), pas par corps : la chaîne en lit plusieurs.
  const domains = new Map<
    string,
    { ranges: DayRange[] | null; at: number; loading: boolean }
  >();
  let chosen: {
    body: string;
    choice: SurfaceChoice;
    id: string | null;
    day: string | null;
    at: number;
    tileset: SurfaceTileset | undefined;
  } | null = null;

  return (body, choice) => {
    const base = mosaics.get(body);
    if (isVariant(choice)) {
      const editions = variantSets.get(body)?.get(choice);
      return (editions && editionFor(editions, options.date())) ?? base;
    }
    const chain = (chains.get(body) ?? []).filter((c) => c.domainsUrl);
    if (choice === 'mosaic' || !base || chain.length === 0) return base;
    const t = now();
    for (const dated of chain) {
      const known = domains.get(dated.id);
      if (!known?.loading && (!known || t - known.at > DOMAIN_MAX_AGE_MS)) {
        const entry = { ranges: known?.ranges ?? null, at: t, loading: true };
        domains.set(dated.id, entry);
        void fetchText(dated.domainsUrl!)
          .then((xml) => {
            entry.ranges = parseDayDomain(xml);
          })
          .catch((error: unknown) =>
            warn(`[Surface] jours publiés illisibles : ${String(error)}`)
          )
          .finally(() => {
            entry.loading = false;
            entry.at = now();
          });
      }
    }
    if (
      chosen?.body === body &&
      chosen.choice === choice &&
      t - chosen.at < DATED_RECHECK_MS
    )
      return chosen.tileset;
    // Le fond de loin suit la latence des nuages : le même satellite, donc la même journée qu'eux à l'écran.
    const asked =
      choice === 'latest'
        ? lastCompleteDay(
            options.date(),
            today(),
            REALTIME_CLOUDS_SETTINGS.latencyDays
          )
        : options.date();
    // Le jour de la scène : la première couche de la chaîne qui le publie (et dont ce jour n'est pas au-delà de
    // sa dernière journée saine). Une couche encore EN LECTURE arrête le choix : descendre à une couche moins
    // prioritaire ferait changer d'image à l'arrivée de la meilleure. Une lecture ratée est sautée.
    let pick: { dated: SurfaceTileset; day: string } | null = null;
    let waiting = false;
    for (const dated of chain) {
      const entry = domains.get(dated.id);
      if (!entry?.ranges) {
        if (entry?.loading) {
          waiting = true;
          break;
        }
        continue;
      }
      const day = publishedDay(entry.ranges, asked);
      const last = DATED_RANK[dated.id]?.lastDay;
      if (day && !(last && day > last)) {
        pick = { dated, day };
        break;
      }
    }
    if (waiting) return base;
    const id = pick?.dated.id ?? null;
    const day = pick?.day ?? null;
    const tileset =
      chosen?.body === body && chosen.id === id && chosen.day === day
        ? chosen.tileset
        : pick
          ? tilesetForDay(pick.dated, pick.day)
          : base;
    chosen = { body, choice, id, day, at: t, tileset };
    return tileset;
  };
}

/** L'origine des jeux de tuiles cuits par Galaxy (`scripts/bake-imagery-tiles.mjs`, service de données). */
const BAKED_TILES_ORIGIN =
  'https://galaxy-data.adrianguichard.dev/assets/imagery/';

/** Une imagerie régionale branchée sur le corps : sa fiche de jeu de tuiles et sa couverture. */
export interface RegionalEntry {
  readonly tileset: SurfaceTileset;
  readonly source: RegionalSource;
}

/**
 * Les IMAGERIES RÉGIONALES (lot 53, pas 4), par corps : plus fines que la base, servies sur sa
 * grille et seulement dans leur couverture. Un corps en porte UNE OU PLUSIEURS, chacune sa
 * couverture (GAL-IMMERSION-003B), et le moteur
 * choisit celle qui s'applique à chaque tuile (`core/regionalImagery.ts`, `finestRegional` et `servingRegional`).
 *
 * Deux origines de couverture : l'EMPRISE que la fiche déclare (`coverage.bbox`, le rectangle de
 * données de la mosaïque d'un service WMTS), ou, pour une imagerie nationale, les boîtes lues dans
 * `config/regionalCoverage.json` (écrit par `pnpm surface:regions`, frontières d'un pays).
 */
export const REGIONAL_TILESETS: ReadonlyMap<string, readonly RegionalEntry[]> =
  (() => {
    const byBody = new Map<string, RegionalEntry[]>();
    for (const fiche of FICHES.filter((candidate) => candidate.regional)) {
      let coverage: RegionalCoverage;
      if (fiche.coverage) coverage = { bbox: fiche.coverage.bbox };
      else {
        // TypeScript élargit les tableaux d'un import JSON : la forme est celle du générateur.
        const region = (
          regionalCoverage.regions as unknown as Record<
            string,
            { rows: BoxCoverage['rows'] }
          >
        )[fiche.id];
        if (!region)
          throw new Error(
            `imagerie régionale ${fiche.id} sans couverture : relancer pnpm surface:regions`
          );
        coverage = { boxDeg: regionalCoverage.boxDeg, rows: region.rows };
      }
      const entries = byBody.get(fiche.body) ?? [];
      entries.push({
        tileset: toTileset(fiche),
        source: {
          coverage,
          publishedPixelsPerDegree: fiche.publishedPixelsPerDegree,
          // Le premier niveau ÉCRIT d'un jeu CUIT par Galaxy : dessous, la tuile montre la base, aucune requête ne part.
          // Une imagerie nationale en WMS (l'IGN) répond à toute emprise : son `minLevel` suit la base la plus fine
          // de la grille (variantes comprises), pas ce que le service écrit, et ne limite pas la région.
          ...(fiche.service.template.startsWith(BAKED_TILES_ORIGIN)
            ? { firstLevel: fiche.service.minLevel }
            : {}),
        },
      });
      byBody.set(fiche.body, entries);
    }
    // De la plus fine à la plus large : une image posée dans une région (Apollo à 50 cm dans Apollo à 5 m) passe devant elle.
    for (const entries of byBody.values())
      entries.sort(
        (a, b) =>
          b.source.publishedPixelsPerDegree - a.source.publishedPixelsPerDegree
      );
    return byBody;
  })();
