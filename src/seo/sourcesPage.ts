/**
 * `/sources` : d'où vient chaque donnée et chaque image que Galaxy livre, et sous quelle licence.
 *
 * Rien ici n'est une copie : chaque tableau est lu au build dans le fichier qui fait foi.
 *   - textures : le registre `src/registry/products/` (couches livrées), croisé avec les couches que le
 *     catalogue livre réellement. Une couche SANS provenance fait échouer le build : une page qui
 *     la tairait mentirait par omission, et un contrôle qui l'ignorerait ne contrôlerait rien ;
 *   - données physiques : le registre `config/factSourceRegistry.ts`, croisé avec les provenances que le
 *     catalogue déclare champ par champ (`realData.sources`) et ses valeurs non publiées ;
 *   - modèles de forme : le `ModelConfig` du catalogue (crédit, carte de couleur, albédo) ;
 *   - éphémérides : `public/assets/ephemerides/manifest.json` ;
 *   - éléments orbitaux : registres `src/registry/entities/` et `src/registry/interstellar/`, exposés par les façades `config/` ;
 *   - blocs de fiche (découverte, missions, instruments, formations observées) et noms de surface :
 *     les `*Index.json` de `src/config/`, lus par `./cardBlockSources` (ligne 44.1) ;
 *   - bibliothèques : `package.json` et le `package.json` de chaque dépendance installée ;
 *   - le texte juridique complet : `THIRD_PARTY_NOTICES.md`, rendu tel quel.
 *
 * Module PUR : données en entrée, pages en sortie.
 */
import TIDES from '@/config/tideModel.json';
import SUN_SPOTS from '../../public/assets/sun/spots.json';
import COMET_TAILS from '@/config/cometTails.json';
import { SOLAR_WIND_KM_S, WATER_LIMIT_AU } from '@/core/cometTails';
import type { CometTailFacts } from '@/ui/cometTailsBlock';
import { TIDE_FROM_MS, TIDE_TO_MS } from '@/core/tides';
import type { CelestialConfig } from '@/types';
import { flattenBodies } from '@/config/catalog';
import { FACT_SOURCES } from '@/config/factSourceRegistry';
import {
  EVENT_PROVIDERS,
  TILE_PROVIDERS,
} from '@/registry/providers/runtimeServices';
import { ALL_FACT_FIELDS, bodyFact } from '@/core/bodyFacts';
import { groundResolutionKm, type TileMatrixShape } from '@/core/tilePyramid';
import type { FactField, FactMethod } from '@/types';
import { SMALL_BODY_ELEMENTS } from '@/config/smallBodies';
import { INTERSTELLAR_OBJECTS } from '@/config/interstellar';
import { NAVIGABLE_TARGETS } from '@/config/navigable';
import { ELEMENT_VALIDITY_DAYS } from '@/core/satellites';
import {
  FRONTIER_SOURCES,
  HELIOPAUSE_AU,
  OORT_INNER_AU,
  OORT_OUTER_AU,
  SHOCK_AU,
} from '@/config/frontiers';
import { FRONTIER_VIEWS, shieldPlanet } from '@/core/frontierView';
import { escapeHtml } from './bodyLandingPage';
import {
  type DocText,
  type DocLocale,
  type DocPage,
  DOC_LOCALES,
  docPath,
  docSection,
  docTable,
  formatExact,
  formatQuantity,
} from './documentPage';
import {
  JD_UNIX_EPOCH,
  displayNameResolver,
  isoFromJd,
  type EphemerisManifest,
} from './methodologyPage';
import { renderMarkdown } from './markdown';
import type { PolarCapProvenance } from './polarSection';
import FLYBY_PLAN from '@/config/flybyEncounters.json';
import { INTL_LOCALE } from '@/i18n/locales';
import METEORS from '../../public/assets/sky/meteors.json';
import { FIREBALL_FILE } from './activityFireballs';
import { decodeCrater } from '@/core/impactCraters';
import { METEORITE_FILE } from './activityMeteorites';
import { formatIsoDay } from '@/core/dateText';
import { CYCLONE_FILE } from './cycloneFile';
import { FLARE_FILE } from './flareFile';
import { CRATER_FILE } from './impactCraterFile';
import { DUST_FILE } from './marsDustFile';
import { MARS_QUAKES, MOON_QUAKES } from './quakeFiles';
import { IO_VOLCANO_FILE } from './ioVolcanoFile';
import { ANCIENT_EARTH } from './ancientEarthFile';
import { MOON_FLASH_FILE } from './moonFlashFile';
import { jetsOf } from '@/core/iceJets';
import { landChange } from '@/core/seaLevel';
import { ICE_JET_FILE } from './iceJetFile';
import { ERUPTION_FILE } from './eruptionFile';
import { SEA_LEVEL_FILE } from './seaLevelFile';
import { LAUNCH_FILE } from './launchFile';
import { DUST_DEVIL_FILE } from './dustDevilFile';
import { MOON_HEAT_FILE } from './moonHeatFile';
import { DRIFT_FILE } from './driftFile';
import { GRAVITY_FILE } from './gravityFile';
import { TRAVELLERS_FILE } from './travellersFile';
import { POPULATION_FILE } from './populationFile';
import { RIVERS_FILE } from './riversFile';
import { OCEAN_FLOOR_FILE } from './oceanFloorFile';
import { NIGHT_LIGHTS_FILE } from './nightLightsFile';
import { ORBIT_CROWD_FILE } from './orbitCrowdFile';
import { OZONE_FILE } from './ozoneFile';
import { FOREST_FILE } from './forestFile';
import { BELT_FILE } from './beltFile';
import { beltYears } from '@/core/beltGaps';
import { RED_SPOT } from '@/core/redSpot';
import { MAGNETIC_FILE } from './magneticFile';
import { SEA_ICE_FILE } from './seaIceFile';
import { WARMING_FILE } from './warmingFile';
import { EARTH_LIGHTNING, JUPITER_LIGHTNING } from './lightningFile';
import { TSUNAMI_FILE } from './tsunamiFile';
import { NEW_CRATER_FILE } from './newCraterFile';
import {
  NASA_TRANSITS,
  SOURCES_1769,
  SUN_TRANSITS,
  TRANSITS_READ,
  type TransitPlanet,
} from '@/config/sunTransits';
import { MARS_SKY_DAYS, MARS_SKY_FILE } from './marsSkyFile';
import { STONE_FILE, STONES_TO_BELT } from './stoneOrbitFile';
import ROUTES from '../../public/assets/routes/mars.json';
import WALKS from '../../public/assets/routes/moon.json';
import { landingSitesOf } from '@/config/landingSites';
import { WALK_MPS } from '@/core/moonWalks';
import { citationSection, type CitationMetadata } from './citation';
import { blockLabel, cardBlockSourceRows } from './cardBlockSources';

export interface TextureProvenance {
  body: string;
  layer: string;
  license: string;
  credit: string;
  sourceUrl?: string;
  illustrative?: boolean;
  onRequest?: true;
}

interface DependencyNotice {
  name: string;
  version: string;
  license: string;
  homepage: string | null;
}

/**
 * Un jeu de hauteurs livré (lot 9, phase 9D), tel que `/sources` le publie : ce que la fiche
 * déclare, et ce que le manifeste du cuiseur MESURE. La page ne recopie ni l'un ni l'autre, elle
 * les reçoit.
 */
export interface HeightfieldProvenance {
  body: string;
  title: string;
  mission: string;
  instrument: string;
  credit: string;
  sourceUrl: string;
  /**
   * Niveau le plus FIN du socle global (la Terre en cuit quatre, 3 à 6, parce que son imagerie
   * commence au niveau 3), et la grille de la pyramide telle que le manifeste la déclare : la
   * finesse affichée se calcule sur ELLE, pas sur la grille de Trek (lot 48).
   */
  baseLevel: number;
  /**
   * Les boîtes de GRAND RELIEF (ni socle global, ni aire nommée) : leur nombre et leur niveau le
   * plus fin, ou `null`. Le socle se lisait sur le maximum de TOUTES les entrées non nommées, si
   * bien que la page annonçait la finesse des boîtes de montagne comme celle du socle global (lot
   * 48 : 489 m au lieu de 1,85 km sur la grille de GIBS ; lot 53 : 153 m sur celle de Sentinel-2).
   */
  reliefBoxes: { count: number; level: number } | null;
  matrix: TileMatrixShape;
  /** Hôte qui sert les tuiles quand ce n'est pas le site lui-même, sinon `null`. */
  servedBy: string | null;
  /**
   * Aires nommées cuites plus finement, avec le niveau atteint et la finesse de leur SOURCE
   * (pixels par degré) : la grille servie peut être plus fine que la source qui la nourrit (les
   * aires de Mars : 182 échantillons par degré au niveau 7, pour une source à 128), et la page
   * ne doit pas laisser lire le pas de la grille comme celui de la mesure.
   */
  areas: readonly {
    name: string;
    level: number;
    sourcePixelsPerDegree?: number;
  }[];
  /** Part de l'aire comblée faute de mesure (trous de la source), ou `null` : tout est mesuré. */
  filledFraction: number | null;
  /** Couverture d'un relief partiellement mesuré (GAL-ICY-WORLDS-001), ou `null` : tout le globe est mesuré. */
  partialCoverage: {
    measured: number;
    edge: number;
    none: number;
    transitionKm: number;
  } | null;
  tiles: number;
  bytes: number;
}

/** Le manifeste d'un jeu de hauteurs, dans ce que la page en lit. */
export interface HeightManifestSummary {
  matrix: TileMatrixShape;
  tileOrigin?: string;
  tiles: number;
  bytes: number;
  coverage: {
    level: number;
    levels?: number[];
    global?: boolean;
    area?: { name: string };
    sourcePixelsPerDegree?: number;
    measurement?: {
      measuredFraction: number;
      edgeFraction: number;
      noneFraction: number;
      transitionKm: number;
    };
    /** Part de l'aire comblée faute de mesure, déclarée par le cuiseur (GAL-PLANETARY-RELIEF-001). */
    filled?: { fraction: number };
  }[];
}

/**
 * La ligne de relief d'un jeu : la fiche pour l'identité, le manifeste du cuiseur pour les
 * MESURES. Une seule lecture, partagée par le plugin Vite et la garde de la page, pour que la
 * page ne soit jamais comparée à une copie d'elle-même.
 */
export function heightfieldProvenance(
  product: {
    body: string;
    title: string;
    mission: string;
    instrument: string;
    providers: readonly { name: string }[];
    links: readonly { rel: string; href: string }[];
  },
  manifest: HeightManifestSummary
): HeightfieldProvenance {
  return {
    body: product.body,
    title: product.title,
    mission: product.mission,
    instrument: product.instrument,
    credit: product.providers.map((p) => p.name).join(' · '),
    sourceUrl:
      product.links.find((l) => l.rel === 'via')?.href ??
      product.links.find((l) => l.rel === 'describedby')!.href,
    baseLevel: Math.max(
      ...manifest.coverage
        .filter((entry) => entry.global)
        .flatMap((entry) => entry.levels ?? [entry.level])
    ),
    reliefBoxes: ((boxes) =>
      boxes.length === 0
        ? null
        : {
            count: boxes.length,
            level: Math.max(
              ...boxes.flatMap((entry) => entry.levels ?? [entry.level])
            ),
          })(manifest.coverage.filter((entry) => !entry.global && !entry.area)),
    matrix: manifest.matrix,
    servedBy: manifest.tileOrigin ? new URL(manifest.tileOrigin).host : null,
    // Une aire qui franchit l'antiméridien est cuite en DEUX emprises du même nom (Caloris Planitia) : une
    // formation, une ligne.
    areas: [
      ...manifest.coverage
        .filter((entry) => entry.area)
        .reduce((byName, entry) => {
          const level = Math.max(...(entry.levels ?? [entry.level]));
          const known = byName.get(entry.area!.name);
          if (!known || level > known.level)
            byName.set(entry.area!.name, {
              name: entry.area!.name,
              level,
              sourcePixelsPerDegree: entry.sourcePixelsPerDegree,
            });
          return byName;
        }, new Map<string, { name: string; level: number; sourcePixelsPerDegree?: number }>())
        .values(),
    ],
    filledFraction:
      manifest.coverage.find((entry) => entry.global)?.filled?.fraction ?? null,
    partialCoverage: ((measurement) =>
      measurement
        ? {
            measured: measurement.measuredFraction,
            edge: measurement.edgeFraction,
            none: measurement.noneFraction,
            transitionKm: measurement.transitionKm,
          }
        : null)(manifest.coverage.find((entry) => entry.global)?.measurement),
    tiles: manifest.tiles,
    bytes: manifest.bytes,
  };
}

/** Le manifeste d'un jeu de bâtiments, dans ce que la page en lit. */
export interface BuildingManifestSummary {
  id: string;
  title: string;
  totals: {
    tiles: number;
    bytes: number;
    sourceFeatures: number;
    byOrigin: Record<string, number>;
  };
  source: {
    name: string;
    license: string;
    licenseUrl: string;
    release?: string;
    readFrom: string;
    readTo: string;
  };
}

/** La ligne d'un jeu de bâtiments : tout vient du manifeste écrit par le cuiseur. */
export interface BuildingSetProvenance {
  id: string;
  title: string;
  source: string;
  license: string;
  licenseUrl: string;
  /** Version de la source quand elle en a une (Overture publie par version datée). */
  release: string | null;
  read: string;
  buildings: number;
  withHeight: number;
  tiles: number;
  bytes: number;
}

export function buildingSetProvenance(
  manifest: BuildingManifestSummary
): BuildingSetProvenance {
  const { totals, source } = manifest;
  return {
    id: manifest.id,
    title: manifest.title,
    source: source.name,
    license: source.license,
    licenseUrl: source.licenseUrl,
    release: source.release ?? null,
    read:
      source.readFrom === source.readTo
        ? source.readFrom
        : `${source.readFrom} → ${source.readTo}`,
    buildings: totals.sourceFeatures,
    // Une hauteur « absente » est une emprise à plat : tout le reste porte une valeur, dont la
    // méthode est dite à l'écran par la légende.
    withHeight: Object.entries(totals.byOrigin)
      .filter(([origin]) => origin !== 'absent')
      .reduce((sum, [, n]) => sum + n, 0),
    tiles: totals.tiles,
    bytes: totals.bytes,
  };
}

export interface SourcesInput {
  /** Lue dans `CITATION.cff`, seul endroit où le DOI est écrit (cf. `seo/citation.ts`). */
  citation: CitationMetadata;
  config: CelestialConfig;
  textures: readonly TextureProvenance[];
  /** Jeux de hauteurs livrés, avec les mesures de leur manifeste. */
  heightfields: readonly HeightfieldProvenance[];
  /** Calottes polaires livrées, avec les mesures de leur manifeste. */
  polarCaps: readonly PolarCapProvenance[];
  /** Jeux de bâtiments livrés, avec les mesures de leur manifeste. */
  buildings: readonly BuildingSetProvenance[];
  manifest: EphemerisManifest;
  dependencies: readonly DependencyNotice[];
  /** Contenu de `THIRD_PARTY_NOTICES.md`. */
  notices: string;
  /** `https://github.com/…/blob/main` : où pointent les liens relatifs du texte juridique. */
  repositoryBlobUrl: string;
  /** Date ISO affichée comme date des données (celle du build). */
  updated: string;
  /**
   * Instantané des petits corps livré avec le build, LU dans
   * `public/assets/small-bodies/dataset.json` : ni la date ni le compte ne se retapent ici.
   */
  smallBodies: { retrieved: string; count: number };
  /**
   * Catalogue d'étoiles livré, LU dans `public/assets/sky/stars.json` : compte, magnitude limite,
   * date de lecture et licence ne se retapent pas ici.
   */
  /** Figures des constellations livrées, LUES dans `public/assets/sky/constellations.json`. */
  /** Systèmes d'exoplanètes livrés, LUS dans `public/assets/sky/exoplanets.json`. */
  exoplanets: {
    count: number;
    planets: number;
    retrieved: string;
    name: string;
    url: string;
    acknowledgementUrl: string;
    /** L'instantané DÉTAILLÉ de l'exploration d'un système (GAL-UNIVERSE-006), LU dans `public/assets/sky/systems/00.json`. */
    systems: { retrieved: string; planets: number; count: number };
  };
  /** Ciel profond livré, LU dans `public/assets/sky/deepsky.json` : compte, limite, commit et licence. */
  deepsky: {
    count: number;
    messier: number;
    vLimit: number;
    retrieved: string;
    name: string;
    url: string;
    commit: string;
    license: string;
    licenseUrl: string;
  };
  constellations: {
    count: number;
    name: string;
    url: string;
    linesCommit: string;
    license: string;
    licenseUrl: string;
    maxSeparationDeg: number;
  };
  sky: {
    count: number;
    magnitudeLimit: number;
    retrieved: string;
    name: string;
    url: string;
    license: string;
    licenseUrl: string;
  };
  origin: string;
  /**
   * Hôtes que la CSP de production autorise en `connect-src` (`firebase.json`), hors `'self'`.
   * C'est la liste AUTORITAIRE des services que le navigateur d'un visiteur peut contacter :
   * chacun doit être décrit ci-dessous, et chaque description doit correspondre à un hôte.
   */
  connectHosts: readonly string[];
}

export interface LiveDataService {
  host: string;
  name: string;
  url: string;
  use: DocText;
  terms: DocText;
}

/**
 * Services contactés À L'EXÉCUTION, avec leur usage et leurs conditions.
 *
 * Les deux DERNIERS ne sont pas écrits ici : ils sont DÉRIVÉS des fiches d'événements du
 * registre (`src/registry/providers/`), qui portent déjà leur hôte, leur licence, la date de
 * lecture de leurs conditions et leur texte bilingue. Deux déclarations de la même chose
 * finissent par diverger, et c'est une page publiée.
 *
 * Les conditions ont été lues à la source le 2026-09-17 : Open-Meteo (README du dépôt
 * open-meteo et page « Terms » : données CC BY 4.0, API gratuite réservée à l'usage non
 * commercial, lien d'attribution demandé), citation ERA5 (page « Historical Weather API »),
 * NASA Earthdata « Data Use Guidance » (données EOSDIS sans restriction, citation demandée).
 * Cloudflare Web Analytics n'est pas une source de données : il est décrit dans la politique de
 * confidentialité, et déclaré ici comme tel pour que la liste reste égale à la CSP.
 */
export const LIVE_DATA_SERVICES: readonly LiveDataService[] = [
  {
    host: 'galaxy-data.adrianguichard.dev',
    name: 'Galaxy data service (NOAA GFS, ECMWF ERA5)',
    url: 'https://www.nco.ncep.noaa.gov/pmb/products/gfs/',
    use: {
      en: 'Model weather layers from 1940 to sixteen days ahead, at 1°, served to every visitor from our own server: the ERA5 reanalysis for the past (hourly, from the public ARCO-ERA5 copy, built once per requested hour), then the NOAA GFS model, fetched once per model run, for the last days and the forecast.',
      fr: 'Couches météo de modèle de 1940 à seize jours à venir, au pas de 1°, servies à tous les visiteurs depuis notre propre serveur : la réanalyse ERA5 pour le passé (horaire, depuis la copie publique ARCO-ERA5, construite une fois par heure demandée), puis le modèle GFS de la NOAA, récupéré une fois par cycle, pour les derniers jours et la prévision.',
      es: 'Capas meteorológicas modelizadas desde 1940 hasta dieciséis días por delante, a 1°, servidas a todos los visitantes desde nuestro propio servidor: el reanálisis ERA5 para el pasado (horario, desde la copia pública ARCO-ERA5, construido una vez por hora solicitada) y luego el modelo GFS de la NOAA, obtenido una vez por ciclo, para los últimos días y el pronóstico.',
      'pt-BR':
        'Camadas meteorológicas modeladas de 1940 até dezesseis dias à frente, a 1°, servidas a todos os visitantes a partir do nosso próprio servidor: a reanálise ERA5 para o passado (horária, a partir da cópia pública ARCO-ERA5, construída uma vez por hora solicitada) e depois o modelo GFS da NOAA, obtido uma vez por ciclo, para os últimos dias e a previsão.',
    },
    terms: {
      en: 'NOAA NCEP GFS, a U.S. Government work in the public domain; NOAA is credited as the source. ERA5 under CC BY 4.0: Hersbach, H. et al. (2023), ERA5 hourly data on single levels from 1940 to present, ECMWF, doi:10.24381/cds.adbb2d47, read through ARCO-ERA5 (Google Research). Modified: subsampled from 0.25° to 1° and quantised; relative humidity derived from temperature and dew point. Generated using Copernicus Climate Change Service information.',
      fr: 'NOAA NCEP GFS, œuvre du gouvernement des États-Unis, dans le domaine public ; la NOAA est citée comme source. ERA5 sous CC BY 4.0 : Hersbach, H. et al. (2023), ERA5 hourly data on single levels from 1940 to present, ECMWF, doi:10.24381/cds.adbb2d47, lu par ARCO-ERA5 (Google Research). Modifié : sous-échantillonné de 0,25° à 1° et quantifié ; humidité relative dérivée de la température et du point de rosée. Generated using Copernicus Climate Change Service information.',
      es: 'NOAA NCEP GFS, obra del Gobierno de los Estados Unidos en el dominio público; se cita a la NOAA como fuente. ERA5 bajo CC BY 4.0: Hersbach, H. et al. (2023), ERA5 hourly data on single levels from 1940 to present, ECMWF, doi:10.24381/cds.adbb2d47, leído a través de ARCO-ERA5 (Google Research). Modificado: submuestreado de 0,25° a 1° y cuantificado; humedad relativa derivada de la temperatura y del punto de rocío. Generado con información del Servicio de Cambio Climático de Copernicus.',
      'pt-BR':
        'NOAA NCEP GFS, obra do Governo dos Estados Unidos em domínio público; a NOAA é citada como fonte. ERA5 sob CC BY 4.0: Hersbach, H. et al. (2023), ERA5 hourly data on single levels from 1940 to present, ECMWF, doi:10.24381/cds.adbb2d47, lido através do ARCO-ERA5 (Google Research). Modificado: subamostrado de 0,25° para 1° e quantizado; umidade relativa derivada da temperatura e do ponto de orvalho. Gerado com informações do Serviço de Mudanças Climáticas do Copernicus.',
    },
  },
  {
    host: 'galaxy-static.galaxy-3d.workers.dev',
    name: 'Galaxy static files (textures, shape models)',
    url: 'https://developers.cloudflare.com/workers/static-assets/',
    use: {
      en: 'The textures and shape models that dress the bodies, published by this project and served by Cloudflare.',
      fr: 'Les textures et les modèles de forme qui habillent les corps, publiés par ce projet et servis par Cloudflare.',
      es: 'Las texturas y los modelos de forma que visten los cuerpos, publicados por este proyecto y servidos por Cloudflare.',
      'pt-BR':
        'As texturas e os modelos de forma que revestem os corpos, publicados por este projeto e servidos pela Cloudflare.',
    },
    terms: {
      en: 'Files we publish ourselves; the provenance and licence of each texture are on its own page.',
      fr: 'Des fichiers que nous publions nous-mêmes ; la provenance et la licence de chaque texture sont sur sa propre page.',
      es: 'Archivos que publicamos nosotros mismos; la procedencia y la licencia de cada textura están en su propia página.',
      'pt-BR':
        'Arquivos que nós mesmos publicamos; a procedência e a licença de cada textura estão na sua própria página.',
    },
  },
  {
    host: 'api.open-meteo.com',
    name: 'Open-Meteo',
    url: 'https://open-meteo.com/',
    use: {
      en: 'The same model layers when the Galaxy data service does not answer.',
      fr: 'Les mêmes couches de modèle quand le service de données de Galaxy ne répond pas.',
      es: 'Las mismas capas modelizadas cuando el servicio de datos de Galaxy no responde.',
      'pt-BR':
        'As mesmas camadas modeladas quando o serviço de dados da Galaxy não responde.',
    },
    terms: {
      en: 'Weather data by Open-Meteo.com, licensed under CC BY 4.0; values are resampled into map textures. Free API used under its non-commercial terms.',
      fr: 'Données météo par Open-Meteo.com, sous licence CC BY 4.0 ; les valeurs sont rééchantillonnées en textures de carte. API gratuite utilisée selon ses conditions non commerciales.',
      es: 'Datos meteorológicos de Open-Meteo.com, bajo licencia CC BY 4.0; los valores se remuestrean en texturas de mapa. API gratuita usada según sus condiciones no comerciales.',
      'pt-BR':
        'Dados meteorológicos da Open-Meteo.com, sob licença CC BY 4.0; os valores são reamostrados em texturas de mapa. API gratuita usada conforme os seus termos não comerciais.',
    },
  },
  {
    host: 'archive-api.open-meteo.com',
    name: 'Open-Meteo Historical Weather API (ERA5)',
    url: 'https://open-meteo.com/en/docs/historical-weather-api',
    use: {
      en: 'The same model layers for past dates, from the ERA5 reanalysis, when the Galaxy data service does not answer or has reached its hourly cap.',
      fr: 'Les mêmes couches de modèle pour les dates passées, d’après la réanalyse ERA5, quand le service de données de Galaxy ne répond pas ou a atteint son plafond horaire.',
      es: 'Las mismas capas modelizadas para fechas pasadas, a partir del reanálisis ERA5, cuando el servicio de datos de Galaxy no responde o ha alcanzado su límite horario.',
      'pt-BR':
        'As mesmas camadas modeladas para datas passadas, a partir da reanálise ERA5, quando o serviço de dados da Galaxy não responde ou atingiu o seu limite por hora.',
    },
    terms: {
      en: 'CC BY 4.0 through Open-Meteo. Hersbach, H. et al. (2023), ERA5 hourly data on single levels from 1940 to present, ECMWF, doi:10.24381/cds.adbb2d47. Generated using Copernicus Climate Change Service information.',
      fr: 'CC BY 4.0 via Open-Meteo. Hersbach, H. et al. (2023), ERA5 hourly data on single levels from 1940 to present, ECMWF, doi:10.24381/cds.adbb2d47. Generated using Copernicus Climate Change Service information.',
      es: 'CC BY 4.0 a través de Open-Meteo. Hersbach, H. et al. (2023), ERA5 hourly data on single levels from 1940 to present, ECMWF, doi:10.24381/cds.adbb2d47. Generado con información del Servicio de Cambio Climático de Copernicus.',
      'pt-BR':
        'CC BY 4.0 através da Open-Meteo. Hersbach, H. et al. (2023), ERA5 hourly data on single levels from 1940 to present, ECMWF, doi:10.24381/cds.adbb2d47. Gerado com informações do Serviço de Mudanças Climáticas do Copernicus.',
    },
  },
  ...[...Object.values(EVENT_PROVIDERS), ...Object.values(TILE_PROVIDERS)].map(
    (provider): LiveDataService => ({
      host: provider.host,
      // Virgule et non deux-points : le tableau est rendu dans les deux langues, et le
      // français demande une espace avant le deux-points. La virgule évite la règle.
      name: `${provider.publisher}, ${provider.title}`,
      url: provider.url,
      use: provider.use,
      terms: provider.terms,
    })
  ),
  {
    host: 'cloudflareinsights.com',
    name: 'Cloudflare Web Analytics',
    url: '/privacy.html',
    use: {
      en: 'Not a data source: cookieless visit counting, described in the privacy policy.',
      fr: 'Pas une source de données : comptage de visites sans cookie, décrit dans la politique de confidentialité.',
      es: 'No es una fuente de datos: recuento de visitas sin cookies, descrito en la política de privacidad.',
      'pt-BR':
        'Não é uma fonte de dados: contagem de visitas sem cookies, descrita na política de privacidade.',
    },
    terms: {
      en: 'See the privacy policy.',
      fr: 'Voir la politique de confidentialité.',
      es: 'Véase la política de privacidad.',
      'pt-BR': 'Veja a política de privacidade.',
    },
  },
];

/** Forme minimale de `firebase.json` lue pour la CSP. */
export interface FirebaseHostingConfig {
  hosting: { headers: { headers: { key: string; value: string }[] }[] };
}

/** Hôtes HTTPS de la directive `connect-src` de la CSP servie par Firebase. */
/**
 * Le separateur decimal par langue. Trois ternaires `fr ? ',' : '.'` vivaient ici, et chacun
 * servait un point a l'espagnol et au portugais du Bresil, qui ecrivent la virgule.
 */
const DECIMAL: DocText = { en: '.', fr: ',', es: ',', 'pt-BR': ',' };

/** Un libellé de l'application cité dans le texte, avec les guillemets de chaque langue. */
const QUOTE: Record<DocLocale, (text: string) => string> = {
  en: (text) => `“${text}”`,
  fr: (text) => `«\u00a0${text}\u00a0»`,
  es: (text) => `«${text}»`,
  'pt-BR': (text) => `“${text}”`,
};

export function connectHostsFromFirebase(
  config: FirebaseHostingConfig
): string[] {
  const csp = config.hosting.headers
    .flatMap((rule) => rule.headers)
    .find((header) => header.key === 'Content-Security-Policy')?.value;
  const connectSrc = /(?:^|;)\s*connect-src ([^;]+)/.exec(csp ?? '')?.[1];
  if (!connectSrc)
    throw new Error('firebase.json : connect-src introuvable dans la CSP');
  return connectSrc
    .trim()
    .split(/\s+/)
    .filter((source) => source.startsWith('https://'))
    .map((source) => new URL(source).host);
}

/** Hôtes de la CSP sans description, et descriptions sans hôte : les deux doivent être vides. */
export function liveServiceMismatch(connectHosts: readonly string[]): {
  undescribed: string[];
  unused: string[];
} {
  const described = new Set(LIVE_DATA_SERVICES.map((s) => s.host));
  const allowed = new Set(connectHosts);
  return {
    undescribed: connectHosts.filter((h) => !described.has(h)),
    unused: [...described].filter((h) => !allowed.has(h)),
  };
}

/** Une couche de texture livrée par le catalogue : ce que la page doit sourcer. */
export interface ShippedTextureLayer {
  body: string;
  layer: string;
}

/**
 * Toutes les couches de texture que le catalogue charge réellement : chaque couche déclarée
 * dans `textureResolutions` avec au moins une résolution.
 */
export function shippedTextureLayers(
  config: CelestialConfig
): ShippedTextureLayer[] {
  const layers: ShippedTextureLayer[] = [];
  for (const [body, cfg] of flattenBodies(config)) {
    for (const [layer, resolutions] of Object.entries(
      cfg.textureResolutions ?? {}
    ))
      if (Array.isArray(resolutions) && resolutions.length > 0)
        layers.push({ body, layer });
  }
  return layers;
}

/** Couches livrées sans entrée de provenance — doit être vide pour publier. */
export function missingTextureProvenance(
  config: CelestialConfig,
  textures: readonly TextureProvenance[]
): ShippedTextureLayer[] {
  const known = new Set(textures.map((t) => `${t.body}/${t.layer}`));
  return shippedTextureLayers(config).filter(
    (l) => !known.has(`${l.body}/${l.layer}`)
  );
}

const LICENSE_LABELS: Record<string, DocText> = {
  'public-domain': {
    en: 'Public domain',
    fr: 'Domaine public',
    es: 'Dominio público',
    'pt-BR': 'Domínio público',
  },
  generated: {
    en: 'Generated by this project',
    fr: 'Générée par ce projet',
    es: 'Generado por este proyecto',
    'pt-BR': 'Gerado por este projeto',
  },
};

const LAYER_LABELS: Record<string, DocText> = {
  surface: {
    en: 'surface',
    fr: 'surface',
    es: 'superficie',
    'pt-BR': 'superfície',
  },
  clouds: { en: 'clouds', fr: 'nuages', es: 'nubes', 'pt-BR': 'nuvens' },
  lights: {
    en: 'night lights',
    fr: 'lumières nocturnes',
    es: 'luces nocturnas',
    'pt-BR': 'luzes noturnas',
  },
  normalMap: {
    en: 'relief (normal map)',
    fr: 'relief (normal map)',
    es: 'relieve (mapa de normales)',
    'pt-BR': 'relevo (mapa de normais)',
  },
  spec: {
    en: 'land/ocean mask',
    fr: 'masque terre/mer',
    es: 'máscara tierra/océano',
    'pt-BR': 'máscara terra/oceano',
  },
};

/** La même date à la minute : un segment de survol couvre quelques jours, pas des années. */
const isoMinuteFromJd = (jd: number): string =>
  new Date(Math.round((jd - JD_UNIX_EPOCH) * 1440) * 60_000)
    .toISOString()
    .slice(0, 16)
    .replace('T', ' ');

const link = (url: string, text: string): string =>
  `<a href="${escapeHtml(url)}" rel="noopener noreferrer">${text}</a>`;

export function sourcesPages(input: SourcesInput): DocPage[] {
  const missing = missingTextureProvenance(input.config, input.textures);
  if (missing.length > 0)
    throw new Error(
      `page /sources : couche(s) de texture livrée(s) sans fiche livrée dans src/registry/products/ : ${missing.map((m) => `${m.body}/${m.layer}`).join(', ')}`
    );
  if (input.dependencies.length === 0)
    throw new Error('page /sources : aucune dépendance lue dans package.json');
  const services = liveServiceMismatch(input.connectHosts);
  if (services.undescribed.length > 0 || services.unused.length > 0)
    throw new Error(
      `page /sources : services en direct non alignés sur la CSP (non décrits : ${services.undescribed.join(', ') || 'aucun'} ; décrits mais absents : ${services.unused.join(', ') || 'aucun'})`
    );
  return DOC_LOCALES.map((locale) => sourcesPage(input, locale));
}

function sourcesPage(input: SourcesInput, locale: DocLocale): DocPage {
  const { config, textures, manifest, dependencies, origin, smallBodies } =
    input;
  const L = (text: DocText): string => text[locale];
  const name = displayNameResolver(config);
  const flat = flattenBodies(config);
  const sections: string[] = [];

  sections.push(
    `      <section><p>${L({
      en: `Every table below is read at build time from the file that is authoritative for it, so this page cannot fall out of date with what the app actually ships. How positions are computed, and how accurate they are, is explained on the <a href="${docPath('methodology', locale)}">methodology page</a>.`,
      fr: `Chaque tableau ci-dessous est lu au build dans le fichier qui fait foi : cette page ne peut pas se désynchroniser de ce que l’application livre réellement. La façon dont les positions sont calculées, et leur précision, est expliquée sur la <a href="${docPath('methodology', locale)}">page de méthodologie</a>.`,
      es: `Cada tabla de esta página se lee en la compilación en el archivo que es su fuente autorizada, de modo que esta página no puede quedar desfasada respecto a lo que la aplicación entrega realmente. Cómo se calculan las posiciones, y con qué exactitud, se explica en la <a href="${docPath('methodology', locale)}">página de metodología</a>.`,
      'pt-BR': `Cada tabela desta página é lida na compilação no arquivo que é a sua fonte autorizada, de modo que esta página não pode ficar defasada em relação ao que o aplicativo realmente entrega. Como as posições são calculadas, e com que exatidão, está explicado na <a href="${docPath('methodology', locale)}">página de metodologia</a>.`,
    })}</p></section>`
  );

  // ── Données physiques ──
  // Tout est COMPTÉ dans le catalogue, avec la même règle que la fiche et les pages de corps
  // (`core/bodyFacts.ts`) : ce qui s'affiche, ce qui est dérivé, ce qui attend encore sa source.
  const FACT_FIELDS: FactField[] = [...ALL_FACT_FIELDS];
  const FIELD_LABELS: Record<FactField, DocText> = {
    temperature1BarK: {
      en: 'temperature at 1 bar',
      fr: 'température à 1 bar',
      es: 'temperatura a 1 bar',
      'pt-BR': 'temperatura a 1 bar',
    },
    temperature01BarK: {
      en: 'temperature at 0.1 bar',
      fr: 'température à 0,1 bar',
      es: 'temperatura a 0,1 bar',
      'pt-BR': 'temperatura a 0,1 bar',
    },
    density1BarKgM3: {
      en: 'density at 1 bar',
      fr: 'masse volumique à 1 bar',
      es: 'densidad a 1 bar',
      'pt-BR': 'densidade a 1 bar',
    },
    surfacePressureBar: {
      en: 'surface pressure',
      fr: 'pression à la surface',
      es: 'presión en la superficie',
      'pt-BR': 'pressão na superfície',
    },
    surfaceDensityKgM3: {
      en: 'surface density',
      fr: 'masse volumique à la surface',
      es: 'densidad en la superficie',
      'pt-BR': 'densidade na superfície',
    },
    scaleHeightKm: {
      en: 'scale height',
      fr: 'hauteur d’échelle',
      es: 'altura de escala',
      'pt-BR': 'altura de escala',
    },
    windSpeedMs: {
      en: 'winds',
      fr: 'vents',
      es: 'vientos',
      'pt-BR': 'ventos',
    },
    meanMolecularWeight: {
      en: 'mean molecular weight',
      fr: 'masse molaire moyenne',
      es: 'masa molecular media',
      'pt-BR': 'massa molecular média',
    },
    radiusKm: { en: 'radius', fr: 'rayon', es: 'radio', 'pt-BR': 'raio' },
    massKg: { en: 'mass', fr: 'masse', es: 'masa', 'pt-BR': 'massa' },
    gravity: {
      en: 'gravity',
      fr: 'gravité',
      es: 'gravedad',
      'pt-BR': 'gravidade',
    },
    // Noms NEUTRES (2026-10-03) : ce compte regroupe tous les corps, et le champ n'y désigne pas
    // la même grandeur partout (moyenne, à 1 bar, effective, de surface ; sidérale, synodique).
    // Le libellé exact de chaque corps vient de `core/factQuantity.ts`.
    meanTempC: {
      en: 'temperature',
      fr: 'température',
      es: 'temperatura',
      'pt-BR': 'temperatura',
    },
    moonCount: {
      en: 'known moons',
      fr: 'lunes connues',
      es: 'lunas conocidas',
      'pt-BR': 'luas conhecidas',
    },
    axialTilt: {
      en: 'axial tilt',
      fr: 'obliquité',
      es: 'inclinación axial',
      'pt-BR': 'inclinação axial',
    },
    distanceAU: {
      en: 'mean distance',
      fr: 'distance moyenne',
      es: 'distancia media',
      'pt-BR': 'distância média',
    },
    orbitPeriodDays: {
      en: 'orbital period',
      fr: 'période orbitale',
      es: 'periodo orbital',
      'pt-BR': 'período orbital',
    },
    rotationPeriod: {
      en: 'rotation period',
      fr: 'période de rotation',
      es: 'periodo de rotación',
      'pt-BR': 'período de rotação',
    },
    launchDate: {
      en: 'launch date',
      fr: 'date de lancement',
      es: 'fecha de lanzamiento',
      'pt-BR': 'data de lançamento',
    },
    firstObservation: {
      en: 'first observation',
      fr: 'première observation',
      es: 'primera observación',
      'pt-BR': 'primeira observação',
    },
    eccentricity: {
      en: 'eccentricity',
      fr: 'excentricité',
      es: 'excentricidad',
      'pt-BR': 'excentricidade',
    },
    perihelionAU: {
      en: 'perihelion distance',
      fr: 'distance de périhélie',
      es: 'distancia del perihelio',
      'pt-BR': 'distância do periélio',
    },
    launchVehicle: {
      en: 'launch vehicle',
      fr: 'lanceur',
      es: 'lanzador',
      'pt-BR': 'veículo lançador',
    },
    launchSite: {
      en: 'launch site',
      fr: 'site de lancement',
      es: 'base de lanzamiento',
      'pt-BR': 'base de lançamento',
    },
    absoluteMagnitude: {
      en: 'absolute magnitude',
      fr: 'magnitude absolue',
      es: 'magnitud absoluta',
      'pt-BR': 'magnitude absoluta',
    },
  };
  const perSource = new Map<
    string,
    { bodies: Set<string>; fields: Set<FactField>; methods: Set<FactMethod> }
  >();
  let shownFacts = 0;
  let derivedFacts = 0;
  let unsourcedFacts = 0;
  let unpublishedFacts = 0;
  // Les onze sondes et les trois interstellaires comptent ici comme n'importe quel corps : ils
  // ont une fiche, et depuis le lot 8b des faits sourcés. Ils n'ont en revanche ni texture ni
  // modèle 3D, donc ils n'entrent pas dans les tableaux qui suivent.
  for (const [body, cfg] of [...flat, ...NAVIGABLE_TARGETS]) {
    if (cfg.kind === 'skybox') continue;
    for (const field of FACT_FIELDS) {
      const entry = bodyFact(cfg, field);
      if (entry.status === 'unknown') {
        if (entry.reason.unsourced) unsourcedFacts++;
        else unpublishedFacts++;
      }
      if (entry.status !== 'value') continue;
      shownFacts++;
      if (entry.provenance.method === 'derived') derivedFacts++;
      const row = perSource.get(entry.provenance.source) ?? {
        bodies: new Set(),
        fields: new Set(),
        methods: new Set(),
      };
      row.bodies.add(body);
      row.fields.add(field);
      row.methods.add(entry.provenance.method);
      perSource.set(entry.provenance.source, row);
    }
  }
  const METHOD_LABELS: Record<FactMethod, DocText> = {
    measured: {
      en: 'measured',
      fr: 'mesurée',
      es: 'medido',
      'pt-BR': 'medido',
    },
    derived: {
      en: 'derived',
      fr: 'dérivée',
      es: 'derivado',
      'pt-BR': 'derivado',
    },
    illustrative: {
      en: 'illustrative',
      fr: 'illustrative',
      es: 'ilustrativo',
      'pt-BR': 'ilustrativo',
    },
  };
  const factRows = Object.entries(FACT_SOURCES)
    .filter(([id]) => perSource.has(id))
    .map(([id, source]) => {
      const row = perSource.get(id)!;
      const reference = [
        source.kind === 'preprint'
          ? L({
              en: 'preprint',
              fr: 'prépublication',
              es: 'prepublicación',
              'pt-BR': 'pré-publicação',
            })
          : 'journal' in source
            ? source.journal
            : undefined,
        'published' in source ? source.published.slice(0, 4) : undefined,
      ]
        .filter(Boolean)
        .join(', ');
      return [
        link(source.url, escapeHtml(`${source.publisher}, ${source.title}`)) +
          (reference ? ` (${escapeHtml(reference)})` : ''),
        escapeHtml(
          [...row.bodies]
            .map((b) => name(b, locale))
            .sort((a, b) => a.localeCompare(b, locale))
            .join(', ')
        ),
        escapeHtml(
          FACT_FIELDS.filter((f) => row.fields.has(f))
            .map((f) => L(FIELD_LABELS[f]))
            .join(', ')
        ),
        escapeHtml([...row.methods].map((m) => L(METHOD_LABELS[m])).join(', ')),
      ];
    });
  sections.push(
    docSection(
      'physical-data',
      L({
        en: 'Physical data',
        fr: 'Données physiques',
        es: 'Datos físicos',
        'pt-BR': 'Dados físicos',
      }),
      `<p>${L({
        en: `Each value on a body’s information card and public page cites a primary source: a space agency, an agency database, or a published article, never an encyclopaedia. A <strong>derived</strong> value is computed from published ones (a mass from the published GM, a radius from a diameter), and the card says how. ${shownFacts} values are shown, ${derivedFacts} of them derived. ${unsourcedFacts} values the simulation uses are not shown because they are not yet traced to a primary source, and ${unpublishedFacts} have no single value to publish (a range, an upper limit, a quantity that varies too much across the body or its orbit for one number, or a published figure that describes a different quantity): the card says why instead of showing a number.`,
        fr: `Chaque valeur de la fiche d’un corps et de sa page publique cite une source primaire : une agence spatiale, une base de données d’agence ou un article publié, jamais une encyclopédie. Une valeur <strong>dérivée</strong> est calculée à partir de valeurs publiées (une masse depuis le GM publié, un rayon depuis un diamètre), et la fiche dit comment. ${shownFacts} valeurs sont affichées, dont ${derivedFacts} dérivées. ${unsourcedFacts} valeurs utilisées par la simulation ne sont pas affichées faute de source primaire rattachée, et ${unpublishedFacts} n’ont pas de valeur unique à publier (une plage, une limite supérieure, une grandeur qui varie trop sur le corps ou son orbite pour un seul chiffre, ou un chiffre publié qui décrit une autre grandeur) : la fiche dit pourquoi au lieu d’afficher un chiffre.`,
        es: `Cada valor de la ficha de un cuerpo y de su página pública cita una fuente primaria: una agencia espacial, una base de datos de agencia o un artículo publicado, nunca una enciclopedia. Un valor <strong>derivado</strong> se calcula a partir de valores publicados (una masa a partir del GM publicado, un radio a partir de un diámetro), y la ficha dice cómo. Se muestran ${shownFacts} valores, ${derivedFacts} de ellos derivados. ${unsourcedFacts} valores que la simulación usa no se muestran porque aún no están rastreados hasta una fuente primaria, y ${unpublishedFacts} no tienen un valor único que publicar (un rango, un límite superior, una magnitud que varía demasiado en el cuerpo o en su órbita para un solo número, o una cifra publicada que describe otra magnitud): la ficha dice por qué en lugar de mostrar un número.`,
        'pt-BR': `Cada valor da ficha de um corpo e da sua página pública cita uma fonte primária: uma agência espacial, uma base de dados de agência ou um artigo publicado, nunca uma enciclopédia. Um valor <strong>derivado</strong> é calculado a partir de valores publicados (uma massa a partir do GM publicado, um raio a partir de um diâmetro), e a ficha diz como. São exibidos ${shownFacts} valores, ${derivedFacts} deles derivados. ${unsourcedFacts} valores que a simulação usa não são exibidos porque ainda não estão rastreados até uma fonte primária, e ${unpublishedFacts} não têm um valor único a publicar (um intervalo, um limite superior, uma grandeza que varia demais no corpo ou na sua órbita para um único número, ou um número publicado que descreve outra grandeza): a ficha diz por quê em vez de exibir um número.`,
      })}</p>` +
        docTable(
          L({
            en: 'Primary sources of the physical data',
            fr: 'Sources primaires des données physiques',
            es: 'Fuentes primarias de los datos físicos',
            'pt-BR': 'Fontes primárias dos dados físicos',
          }),
          [
            L({ en: 'Source', fr: 'Source', es: 'Fuente', 'pt-BR': 'Fonte' }),
            L({ en: 'Bodies', fr: 'Corps', es: 'Cuerpos', 'pt-BR': 'Corpos' }),
            L({
              en: 'Values',
              fr: 'Valeurs',
              es: 'Valores',
              'pt-BR': 'Valores',
            }),
            L({ en: 'Method', fr: 'Méthode', es: 'Método', 'pt-BR': 'Método' }),
          ],
          factRows
        )
    )
  );

  // ── Blocs de fiche (ligne 44.1) ──
  // Lus dans les index livrés, jamais recopiés : cf. `./cardBlockSources`.
  const cardBlockRows = cardBlockSourceRows().map((row) => [
    link(row.url, escapeHtml(`${row.publisher}, ${row.title}`)) +
      (row.rights
        ? ` (${link(row.rights.statedAt, escapeHtml(LICENSE_LABELS[row.rights.id]?.[locale] ?? row.rights.id))})`
        : ''),
    escapeHtml(
      row.usedBy.map((key) => QUOTE[locale](blockLabel(key, locale))).join(', ')
    ),
    escapeHtml(row.coverage(locale)),
    escapeHtml(row.asOf),
  ]);
  sections.push(
    docSection(
      'card-blocks',
      L({
        en: 'Discovery, missions, instruments and surface names',
        fr: 'Découverte, missions, instruments et noms de surface',
        es: 'Descubrimiento, misiones, instrumentos y nombres de superficie',
        'pt-BR': 'Descoberta, missões, instrumentos e nomes de superfície',
      }),
      `<p>${L({
        en: 'Several blocks of a body’s information card, and the surface feature names drawn on a body, are read from indexes built offline from primary sources, and their per-body data is downloaded on demand, never at startup. Each card block names its source on the card itself; this table lists them all, with what each one covers and the date of its data, both read in the shipped index.',
        fr: 'Plusieurs blocs de la fiche d’un corps, ainsi que les noms de formations dessinés sur un corps, sont lus dans des index construits hors ligne depuis des sources primaires, et leurs données par corps sont téléchargées à la demande, jamais au démarrage. Chaque bloc de fiche nomme sa source sur la fiche même ; ce tableau les réunit, avec ce que chacune couvre et la date de ses données, toutes deux lues dans l’index livré.',
        es: 'Varios bloques de la ficha de un cuerpo, así como los nombres de formaciones dibujados sobre un cuerpo, se leen en índices construidos fuera de línea a partir de fuentes primarias, y sus datos por cuerpo se descargan bajo demanda, nunca al inicio. Cada bloque de la ficha nombra su fuente en la propia ficha; esta tabla las reúne, con lo que cubre cada una y la fecha de sus datos, ambas leídas en el índice entregado.',
        'pt-BR':
          'Vários blocos da ficha de um corpo, assim como os nomes de formações desenhados sobre um corpo, são lidos em índices construídos offline a partir de fontes primárias, e os seus dados por corpo são baixados sob demanda, nunca na inicialização. Cada bloco da ficha nomeia a sua fonte na própria ficha; esta tabela as reúne, com o que cada uma cobre e a data dos seus dados, ambas lidas no índice entregue.',
      })}</p>` +
        docTable(
          L({
            en: 'Sources of the information card blocks',
            fr: 'Sources des blocs de la fiche',
            es: 'Fuentes de los bloques de la ficha',
            'pt-BR': 'Fontes dos blocos da ficha',
          }),
          [
            L({ en: 'Source', fr: 'Source', es: 'Fuente', 'pt-BR': 'Fonte' }),
            L({
              en: 'Shown in',
              fr: 'Affichée dans',
              es: 'Se muestra en',
              'pt-BR': 'Exibida em',
            }),
            L({
              en: 'Coverage',
              fr: 'Couverture',
              es: 'Cobertura',
              'pt-BR': 'Cobertura',
            }),
            L({
              en: 'Data as of',
              fr: 'Données au',
              es: 'Datos a fecha de',
              'pt-BR': 'Dados em',
            }),
          ],
          cardBlockRows
        )
    )
  );

  // ── Textures ──
  const shipped = new Set(
    shippedTextureLayers(config).map((l) => `${l.body}/${l.layer}`)
  );
  const textureRows = textures
    .filter((t) => shipped.has(`${t.body}/${t.layer}`))
    .sort(
      (a, b) =>
        name(a.body, locale).localeCompare(name(b.body, locale), locale) ||
        a.layer.localeCompare(b.layer)
    )
    .map((t) => [
      escapeHtml(name(t.body, locale)),
      escapeHtml(LAYER_LABELS[t.layer]?.[locale] ?? t.layer),
      escapeHtml(LICENSE_LABELS[t.license]?.[locale] ?? t.license),
      // Une texture générée n'a pas de tiers à créditer : on le dit dans la langue de la page
      // plutôt que de citer la note technique du fichier de provenance.
      t.license === 'generated'
        ? L({
            en: 'Procedural texture, no third-party material',
            fr: 'Texture procédurale, aucun contenu tiers',
            es: 'Textura procedimental, sin material de terceros',
            'pt-BR': 'Textura procedural, sem material de terceiros',
          })
        : t.sourceUrl
          ? link(t.sourceUrl, escapeHtml(t.credit))
          : escapeHtml(t.credit),
      t.onRequest
        ? L({
            en: 'illustrative, shown on request',
            fr: 'illustrative, montrée à la demande',
            es: 'ilustrativa, se muestra a petición',
            'pt-BR': 'ilustrativa, exibida a pedido',
          })
        : t.illustrative
          ? L({
              en: 'illustrative',
              fr: 'illustrative',
              es: 'ilustrativa',
              'pt-BR': 'ilustrativa',
            })
          : L({
              en: 'from real data',
              fr: 'issue de données réelles',
              es: 'a partir de datos reales',
              'pt-BR': 'a partir de dados reais',
            }),
    ]);
  sections.push(
    docSection(
      'textures',
      L({
        en: 'Surface textures',
        fr: 'Textures de surface',
        es: 'Texturas de superficie',
        'pt-BR': 'Texturas de superfície',
      }),
      `<p>${L({
        en: 'An <strong>illustrative</strong> surface is not a scientific map: either no spacecraft has imaged the body well enough, or the images were never assembled into a global mosaic. One marked “shown on request” appears only when you ask for the imagined relief on the body’s card. Credits are quoted as recorded in the project’s provenance file.',
        fr: 'Une surface <strong>illustrative</strong> n’est pas une carte scientifique : soit aucune sonde n’a photographié le corps assez bien, soit les images n’ont jamais été assemblées en mosaïque globale. Une image « montrée à la demande » n’apparaît que si vous demandez le relief imaginé sur la fiche du corps. Les crédits sont cités tels qu’inscrits dans le fichier de provenance du projet.',
        es: 'Una superficie <strong>ilustrativa</strong> no es un mapa científico: o ninguna sonda ha fotografiado el cuerpo lo bastante bien, o las imágenes nunca se ensamblaron en un mosaico global. Una imagen que «se muestra a petición» solo aparece si usted pide el relieve imaginado en la ficha del cuerpo. Los créditos se citan tal como están registrados en el archivo de procedencia del proyecto.',
        'pt-BR':
          'Uma superfície <strong>ilustrativa</strong> não é um mapa científico: ou nenhuma sonda fotografou o corpo bem o bastante, ou as imagens nunca foram montadas em um mosaico global. Uma imagem “exibida a pedido” só aparece se você pedir o relevo imaginado na ficha do corpo. Os créditos são citados tal como registrados no arquivo de procedência do projeto.',
      })}</p>` +
        docTable(
          L({
            en: 'One row per texture layer the app loads',
            fr: 'Une ligne par couche de texture chargée par l’application',
            es: 'Una fila por capa de textura que carga la aplicación',
            'pt-BR': 'Uma linha por camada de textura que o aplicativo carrega',
          }),
          [
            L({ en: 'Body', fr: 'Corps', es: 'Cuerpo', 'pt-BR': 'Corpo' }),
            L({ en: 'Layer', fr: 'Couche', es: 'Capa', 'pt-BR': 'Camada' }),
            L({
              en: 'Licence',
              fr: 'Licence',
              es: 'Licencia',
              'pt-BR': 'Licença',
            }),
            L({
              en: 'Credit',
              fr: 'Crédit',
              es: 'Crédito',
              'pt-BR': 'Crédito',
            }),
            L({
              en: 'Nature',
              fr: 'Nature',
              es: 'Naturaleza',
              'pt-BR': 'Natureza',
            }),
          ],
          textureRows
        )
    )
  );

  // ── Modèles de forme ──
  const modelRows = [...flat.entries()]
    .filter(([, cfg]) => cfg.model)
    .map(([body, cfg]) => {
      const model = cfg.model!;
      return [
        escapeHtml(name(body, locale)),
        escapeHtml(model.credit[locale]),
        escapeHtml(
          model.albedo === undefined
            ? L({
                en: 'Draped with the body’s own surface texture, credited in the texture table',
                fr: 'Drapé de la texture de surface du corps, créditée dans le tableau des textures',
                es: 'Drapeado con la propia textura de superficie del cuerpo, acreditada en la tabla de texturas',
                'pt-BR':
                  'Drapeado com a própria textura de superfície do corpo, creditada na tabela de texturas',
              })
            : (model.colourSource?.[locale] ??
                L({
                  en: 'No global map published: uniform colour at the published albedo',
                  fr: 'Aucune carte globale publiée : couleur uniforme à l’albédo publié',
                  es: 'Ningún mapa global publicado: color uniforme al albedo publicado',
                  'pt-BR':
                    'Nenhum mapa global publicado: cor uniforme no albedo publicado',
                }))
        ),
        model.albedo === undefined
          ? L({
              en: 'not used',
              fr: 'sans objet',
              es: 'no utilizado',
              'pt-BR': 'não utilizado',
            })
          : `${model.albedo.toString().replace('.', DECIMAL[locale])} (${escapeHtml(model.albedoSource ?? '')})`,
        escapeHtml(model.resolutions.join(', ')),
      ];
    });
  sections.push(
    docSection(
      'models',
      L({
        en: '3D shape models',
        fr: 'Modèles de forme 3D',
        es: 'Modelos de forma 3D',
        'pt-BR': 'Modelos de forma 3D',
      }),
      `<p>${L({
        en: 'Irregular bodies are drawn from their real mission shape models, reduced for the web without inventing geometry. Brightness is set by the published albedo; contrast and colour come from a mission map when one exists.',
        fr: 'Les corps irréguliers sont dessinés d’après leurs vrais modèles de forme de mission, allégés pour le web sans inventer de géométrie. La luminosité suit l’albédo publié ; contrastes et couleur viennent d’une carte de mission quand elle existe.',
        es: 'Los cuerpos irregulares se dibujan a partir de sus modelos de forma reales de misión, reducidos para la web sin inventar geometría. El brillo lo fija el albedo publicado; el contraste y el color vienen de un mapa de misión cuando existe.',
        'pt-BR':
          'Os corpos irregulares são desenhados a partir dos seus modelos de forma reais de missão, reduzidos para a web sem inventar geometria. O brilho é fixado pelo albedo publicado; o contraste e a cor vêm de um mapa de missão quando ele existe.',
      })}</p>` +
        docTable(
          L({
            en: 'Shape models shipped',
            fr: 'Modèles de forme livrés',
            es: 'Modelos de forma entregados',
            'pt-BR': 'Modelos de forma entregues',
          }),
          [
            L({ en: 'Body', fr: 'Corps', es: 'Cuerpo', 'pt-BR': 'Corpo' }),
            L({
              en: 'Shape model',
              fr: 'Modèle de forme',
              es: 'Modelo de forma',
              'pt-BR': 'Modelo de forma',
            }),
            L({
              en: 'Colour source',
              fr: 'Source de la couleur',
              es: 'Fuente del color',
              'pt-BR': 'Fonte da cor',
            }),
            L({
              en: 'Albedo (reference)',
              fr: 'Albédo (référence)',
              es: 'Albedo (referencia)',
              'pt-BR': 'Albedo (referência)',
            }),
            L({
              en: 'Levels of detail',
              fr: 'Niveaux de détail',
              es: 'Niveles de detalle',
              'pt-BR': 'Níveis de detalhe',
            }),
          ],
          modelRows
        )
    )
  );

  // ── Relief ──
  if (input.heightfields.length > 0) {
    const format = (value: number): string =>
      value >= 1000
        ? `${(value / 1000).toFixed(2).replace('.', DECIMAL[locale])} km`
        : `${Math.round(value)} m`;
    const radiusOf = (body: string): number =>
      flat.get(body)?.realData?.radiusKm ?? 0;
    const metres = (
      body: string,
      level: number,
      matrix: TileMatrixShape
    ): string =>
      format(groundResolutionKm(level, radiusOf(body), matrix) * 1000);
    /**
     * Le pas de la SOURCE d'une aire, dit seulement quand il est plus GROSSIER que celui de la
     * grille servie : la ligne `Olympus Mons (325 m)` se lisait comme une mesure à 325 m, alors
     * que MOLA est à 128 pixels par degré, soit 462 m.
     */
    const sourcePitch = (
      body: string,
      area: { level: number; sourcePixelsPerDegree?: number },
      matrix: TileMatrixShape
    ): string => {
      if (!area.sourcePixelsPerDegree) return '';
      const sourceM =
        ((2 * Math.PI * radiusOf(body)) / 360 / area.sourcePixelsPerDegree) *
        1000;
      const gridM =
        groundResolutionKm(area.level, radiusOf(body), matrix) * 1000;
      return sourceM > gridM * 1.05
        ? `, ${L({ en: 'source', fr: 'source', es: 'fuente', 'pt-BR': 'fonte' })} ${format(sourceM)}`
        : '';
    };
    const reliefRows = input.heightfields.map((set) => [
      escapeHtml(name(set.body, locale)),
      set.sourceUrl
        ? link(set.sourceUrl, escapeHtml(set.title))
        : escapeHtml(set.title),
      escapeHtml(
        metres(set.body, set.baseLevel, set.matrix) +
          (set.filledFraction
            ? ` · ${L({
                en: `${(set.filledFraction * 100).toFixed(1)}% of the surface without measurement, filled by interpolation`,
                fr: `${(set.filledFraction * 100).toFixed(1).replace('.', ',')} % de la surface sans mesure, comblés par interpolation`,
                es: `${(set.filledFraction * 100).toFixed(1).replace('.', ',')} % de la superficie sin medición, completado por interpolación`,
                'pt-BR': `${(set.filledFraction * 100).toFixed(1).replace('.', ',')} % da superfície sem medição, preenchidos por interpolação`,
              })}`
            : '') +
          (set.partialCoverage
            ? ` · ${(() => {
                const c = set.partialCoverage!;
                const pct = (v: number, comma: boolean) =>
                  (v * 100).toFixed(1).replace('.', comma ? ',' : '.');
                return L({
                  en: `${pct(c.measured, false)}% of the surface measured, ${pct(c.edge, false)}% interpolated over up to ${c.transitionKm} km at the edge of the measured area, ${pct(c.none, false)}% without measurement (reference surface, no relief)`,
                  fr: `${pct(c.measured, true)} % de la surface mesurée, ${pct(c.edge, true)} % interpolés sur ${c.transitionKm} km au plus, au bord de la zone mesurée, ${pct(c.none, true)} % sans mesure (surface de référence, aucun relief)`,
                  es: `${pct(c.measured, true)} % de la superficie medida, ${pct(c.edge, true)} % interpolado en un máximo de ${c.transitionKm} km al borde de la zona medida, ${pct(c.none, true)} % sin medición (superficie de referencia, sin relieve)`,
                  'pt-BR': `${pct(c.measured, true)} % da superfície medida, ${pct(c.edge, true)} % interpolados em até ${c.transitionKm} km na borda da área medida, ${pct(c.none, true)} % sem medição (superfície de referência, sem relevo)`,
                });
              })()}`
            : '') +
          (set.reliefBoxes
            ? ` · ${L({
                en: `${set.reliefBoxes.count} high-relief boxes: `,
                fr: `${set.reliefBoxes.count} boîtes de grand relief : `,
                es: `${set.reliefBoxes.count} cajas de gran relieve: `,
                'pt-BR': `${set.reliefBoxes.count} caixas de grande relevo: `,
              })}${metres(set.body, set.reliefBoxes.level, set.matrix)}`
            : '')
      ),
      set.areas.length === 0
        ? L({ en: 'none', fr: 'aucune', es: 'ninguno', 'pt-BR': 'nenhum' })
        : escapeHtml(
            set.areas
              .map(
                (area) =>
                  `${area.name} (${metres(set.body, area.level, set.matrix)}${sourcePitch(set.body, area, set.matrix)})`
              )
              .join(', ')
          ),
      escapeHtml(
        `${set.tiles} · ${(set.bytes / 1e6)
          .toFixed(1)
          .replace(
            '.',
            DECIMAL[locale]
          )} ${L({ en: 'MB', fr: 'Mo', es: 'MB', 'pt-BR': 'MB' })}`
      ) +
        (set.servedBy
          ? ` · ${L({
              en: 'served by',
              fr: 'servies par',
              es: 'servidas por',
              'pt-BR': 'servidas por',
            })} ${escapeHtml(set.servedBy)}`
          : ''),
    ]);
    sections.push(
      docSection(
        'relief',
        L({ en: 'Relief', fr: 'Relief', es: 'Relieve', 'pt-BR': 'Relevo' }),
        `<p>${L({
          en: 'On approach, the ground is displaced by measured altitudes, never by invented detail: no fractal relief, and no shaded-relief image used as geometry. The tiles are cooked offline from a published elevation model, because no tiled height source is served with the cross-origin header a browser needs. A global base covers the whole body; a few named areas, framed on their published feature, are cooked finer.',
          fr: 'À l’approche, le sol est déplacé par des altitudes mesurées, jamais par du détail inventé : aucun relief fractal, et aucune image d’ombrage employée comme géométrie. Les tuiles sont cuites hors ligne depuis un modèle d’élévation publié, faute de source de hauteurs tuilée servie avec l’en-tête d’origine croisée qu’exige un navigateur. Un socle global couvre le corps entier ; quelques aires nommées, cadrées sur leur entité publiée, sont cuites plus finement.',
          es: 'Al acercarse, el suelo se desplaza con altitudes medidas, nunca con detalle inventado: sin relieve fractal, y sin usar una imagen de relieve sombreado como geometría. Las teselas se cuecen fuera de línea a partir de un modelo de elevación publicado, porque ninguna fuente de alturas en teselas se sirve con el encabezado de origen cruzado que un navegador necesita. Una base global cubre todo el cuerpo; unas pocas áreas nombradas, encuadradas en su formación publicada, se cuecen más finas.',
          'pt-BR':
            'Na aproximação, o solo é deslocado por altitudes medidas, nunca por detalhe inventado: sem relevo fractal, e sem usar uma imagem de relevo sombreado como geometria. Os blocos são cozidos offline a partir de um modelo de elevação publicado, porque nenhuma fonte de alturas em blocos é servida com o cabeçalho de origem cruzada que um navegador precisa. Uma base global cobre todo o corpo; algumas áreas nomeadas, enquadradas na sua formação publicada, são cozidas mais finas.',
        })}</p><p>${L({
          en: 'On the Earth, the elevation model gives the floor under the water (the oceans, and a few large lakes), whereas the imagery shows its surface. The bodies of water whose floor it publishes are therefore brought back to their level before cooking, outlined by the NASA GIBS water mask, and the manifest lists every body changed with its level. These tiles are too heavy for the site host and are served by the Galaxy data service.',
          fr: 'Sur la Terre, le modèle d’élévation donne le fond sous l’eau (les océans, et quelques grands lacs), alors que l’imagerie en montre la surface. Les étendues dont il publie le fond sont donc ramenées à leur niveau avant la cuisson, délimitées par le masque d’eau de NASA GIBS, et le manifeste liste chaque étendue modifiée avec son niveau. Ces tuiles sont trop lourdes pour l’hébergeur du site et sont servies par le service de données de Galaxy.',
          es: 'En la Tierra, el modelo de elevación da el fondo bajo el agua (los océanos y algunos grandes lagos), mientras que las imágenes muestran su superficie. Las masas de agua cuyo fondo publica se devuelven por tanto a su nivel antes de la cocción, delimitadas por la máscara de agua de NASA GIBS, y el manifiesto enumera cada masa modificada con su nivel. Estas teselas pesan demasiado para el alojamiento del sitio y las sirve el servicio de datos de Galaxy.',
          'pt-BR':
            'Na Terra, o modelo de elevação dá o fundo sob a água (os oceanos e alguns grandes lagos), enquanto as imagens mostram a sua superfície. As massas de água cujo fundo ele publica são portanto levadas de volta ao seu nível antes do cozimento, delimitadas pela máscara de água da NASA GIBS, e o manifesto lista cada massa modificada com o seu nível. Esses blocos são pesados demais para a hospedagem do site e são servidos pelo serviço de dados do Galaxy.',
        })}</p>` +
          docTable(
            L({
              en: 'Height tile sets',
              fr: 'Jeux de tuiles de hauteurs',
              es: 'Conjuntos de teselas de altura',
              'pt-BR': 'Conjuntos de blocos de altura',
            }),
            [
              L({ en: 'Body', fr: 'Corps', es: 'Cuerpo', 'pt-BR': 'Corpo' }),
              L({
                en: 'Elevation model',
                fr: 'Modèle d’élévation',
                es: 'Modelo de elevación',
                'pt-BR': 'Modelo de elevação',
              }),
              L({
                en: 'Global base',
                fr: 'Socle global',
                es: 'Base global',
                'pt-BR': 'Base global',
              }),
              L({
                en: 'Named areas',
                fr: 'Aires nommées',
                es: 'Áreas nombradas',
                'pt-BR': 'Áreas nomeadas',
              }),
              L({
                en: 'Tiles',
                fr: 'Tuiles',
                es: 'Teselas',
                'pt-BR': 'Blocos',
              }),
            ],
            reliefRows
          )
      )
    );
  }

  // ── Calottes polaires ──
  if (input.polarCaps.length > 0) {
    const n = (value: number): string => formatExact(value, locale);
    const poles: Record<'north' | 'south', string> = {
      north: L({
        en: 'north pole',
        fr: 'pôle Nord',
        es: 'polo norte',
        'pt-BR': 'polo norte',
      }),
      south: L({
        en: 'south pole',
        fr: 'pôle Sud',
        es: 'polo sur',
        'pt-BR': 'polo sul',
      }),
    };
    sections.push(
      docSection(
        'polar-caps',
        L({
          en: 'Polar maps',
          fr: 'Cartes des pôles',
          es: 'Mapas de los polos',
          'pt-BR': 'Mapas dos polos',
        }),
        `<p>${L({
          en: 'Near a pole, the ground comes from maps in polar projection. An image published in that projection is read from its publisher; otherwise Galaxy cuts it offline from the mosaic of the globe. The heights are always cut into tiles offline, from the published grids.',
          fr: 'Près d’un pôle, le sol vient de cartes en projection polaire. Une image publiée dans cette projection est lue chez son éditeur ; sinon, Galaxy la découpe hors ligne dans la mosaïque du globe. Les altitudes sont toujours découpées en tuiles hors ligne, depuis les grilles publiées.',
          es: 'Cerca de un polo, el suelo procede de mapas en proyección polar. Una imagen publicada en esa proyección se lee de su editor; si no, Galaxy la corta fuera de línea en el mosaico del globo. Las altitudes se cortan siempre en teselas fuera de línea, a partir de las cuadrículas publicadas.',
          'pt-BR':
            'Perto de um polo, o solo vem de mapas em projeção polar. Uma imagem publicada nessa projeção é lida no site que a publica; senão, a Galaxy a corta offline no mosaico do globo. As altitudes são sempre cortadas em blocos offline, a partir das grades publicadas.',
        })}</p>` +
          docTable(
            L({
              en: 'Polar maps',
              fr: 'Cartes des pôles',
              es: 'Mapas de los polos',
              'pt-BR': 'Mapas dos polos',
            }),
            [
              L({ en: 'Place', fr: 'Lieu', es: 'Lugar', 'pt-BR': 'Lugar' }),
              L({ en: 'Image', fr: 'Image', es: 'Imagen', 'pt-BR': 'Imagem' }),
              L({
                en: 'Relief',
                fr: 'Relief',
                es: 'Relieve',
                'pt-BR': 'Relevo',
              }),
              L({
                en: 'Tiles',
                fr: 'Tuiles',
                es: 'Teselas',
                'pt-BR': 'Blocos',
              }),
            ],
            input.polarCaps.map((cap) => [
              escapeHtml(`${name(cap.body, locale)}, ${poles[cap.pole]}`),
              `${link(cap.imageUrl, escapeHtml(cap.imageTitle))} · ${n(Math.round(cap.imageMetres))} m`,
              `${link(cap.reliefUrl, escapeHtml(cap.reliefTitle))} · ${n(Math.round(cap.reliefMetres))} m`,
              escapeHtml(
                `${cap.tiles} · ${(cap.bytes / 1e6).toFixed(1).replace('.', DECIMAL[locale])} ${L({ en: 'MB', fr: 'Mo', es: 'MB', 'pt-BR': 'MB' })} · ${L({ en: 'served by', fr: 'servies par', es: 'servidas por', 'pt-BR': 'servidos por' })} ${cap.servedBy}`
              ),
            ])
          )
      )
    );
  }

  // ── Bâtiments ──
  if (input.buildings.length > 0) {
    const mb = (bytes: number): string =>
      `${(bytes / 1e6).toFixed(2).replace('.', DECIMAL[locale])} ${L({ en: 'MB', fr: 'Mo', es: 'MB', 'pt-BR': 'MB' })}`;
    const count = (n: number): string =>
      String(n).replace(/\B(?=(\d{3})+(?!\d))/g, locale === 'en' ? ',' : ' ');
    const buildingRows = input.buildings.map((set) => [
      escapeHtml(set.title),
      escapeHtml(set.source) +
        (set.release ? ` (${escapeHtml(set.release)})` : ''),
      link(set.licenseUrl, escapeHtml(set.license)),
      escapeHtml(set.read),
      escapeHtml(
        `${count(set.buildings)} · ${Math.round((100 * set.withHeight) / set.buildings)} %`
      ),
      escapeHtml(`${set.tiles} · ${mb(set.bytes)}`),
    ]);
    sections.push(
      docSection(
        'buildings',
        L({
          en: 'Buildings',
          fr: 'Bâtiments',
          es: 'Edificios',
          'pt-BR': 'Edifícios',
        }),
        `<p>${L({
          en: 'Near the ground, building footprints are drawn from open datasets, one set per source and never merged: each set keeps its own licence. A footprint without a published height stays flat, and the legend says where each height comes from.',
          fr: 'Près du sol, les emprises de bâtiments viennent de jeux ouverts, un jeu par source et jamais fusionnés : chaque jeu garde sa licence. Une emprise sans hauteur publiée reste à plat, et la légende dit d’où vient chaque hauteur.',
          es: 'Cerca del suelo, las huellas de edificios proceden de conjuntos abiertos, uno por fuente y nunca fusionados: cada conjunto conserva su licencia. Una huella sin altura publicada queda plana, y la leyenda dice de dónde viene cada altura.',
          'pt-BR':
            'Perto do solo, as pegadas de edifícios vêm de conjuntos abertos, um por fonte e nunca mesclados: cada conjunto mantém a sua licença. Uma pegada sem altura publicada fica plana, e a legenda diz de onde vem cada altura.',
        })}</p><p>${L({
          en: 'The sets drawn from OpenStreetMap through Overture Maps are databases derived from an ODbL database, and they are served under the ODbL. As that licence requires (section 4.6), the method that produced them is available free of charge: the baking script is in this project’s public repository, and the Overture release it reads is named in the table. The other sets are served under their own licence.',
          fr: 'Les jeux issus d’OpenStreetMap par Overture Maps sont des bases dérivées d’une base ODbL, et ils sont servis sous l’ODbL. Comme cette licence l’exige (section 4.6), la méthode qui les a produits est accessible gratuitement : le script de cuisson est dans le dépôt public du projet, et la version d’Overture qu’il lit est nommée dans le tableau. Les autres jeux sont servis sous leur propre licence.',
          es: 'Los conjuntos procedentes de OpenStreetMap a través de Overture Maps son bases derivadas de una base ODbL, y se sirven bajo la ODbL. Como exige esa licencia (sección 4.6), el método que los produjo es accesible gratuitamente: el script de cocción está en el repositorio público del proyecto, y la versión de Overture que lee figura en la tabla. Los demás conjuntos se sirven bajo su propia licencia.',
          'pt-BR':
            'Os conjuntos vindos do OpenStreetMap por meio do Overture Maps são bases derivadas de uma base ODbL, e são servidos sob a ODbL. Como essa licença exige (seção 4.6), o método que os produziu está disponível gratuitamente: o script de geração está no repositório público do projeto, e a versão do Overture que ele lê consta na tabela. Os demais conjuntos são servidos sob a sua própria licença.',
        })}</p>` +
          docTable(
            L({
              en: 'Building sets',
              fr: 'Jeux de bâtiments',
              es: 'Conjuntos de edificios',
              'pt-BR': 'Conjuntos de edifícios',
            }),
            [
              L({ en: 'Set', fr: 'Jeu', es: 'Conjunto', 'pt-BR': 'Conjunto' }),
              L({ en: 'Source', fr: 'Source', es: 'Fuente', 'pt-BR': 'Fonte' }),
              L({
                en: 'Licence',
                fr: 'Licence',
                es: 'Licencia',
                'pt-BR': 'Licença',
              }),
              L({
                en: 'Read on',
                fr: 'Lu le',
                es: 'Leído el',
                'pt-BR': 'Lido em',
              }),
              L({
                en: 'Buildings · with a height',
                fr: 'Bâtiments · avec hauteur',
                es: 'Edificios · con altura',
                'pt-BR': 'Edifícios · com altura',
              }),
              L({
                en: 'Tiles · size',
                fr: 'Tuiles · poids',
                es: 'Teselas · tamaño',
                'pt-BR': 'Blocos · tamanho',
              }),
            ],
            buildingRows
          )
      )
    );
  }

  // ── Éphémérides ──
  // Les segments de SURVOL (ligne 45.10) ont leur table à eux, plus bas : ils sont des dizaines.
  const ephemerisRows = Object.entries(manifest.bodies)
    .filter(([, e]) => !e.flyby && !e.detail)
    .map(([body, e]) => [
      // Un SEGMENT porte le nom de la sonde qu'il prolonge, pas sa clé de fichier.
      escapeHtml(name(e.segmentOf ?? body, locale)),
      // La solution substituée sur un intervalle (2026-10-06) : sans elle, qui redemande la cible
      // obtient d'autres vecteurs que le fichier (67P : jusqu'à 1 318 km en 2014-2016).
      `<code>${escapeHtml(e.target)}</code>` +
        (e.primary
          ? `<br>${L({
              en: `replaced by <code>${escapeHtml(e.primary.target)}</code> from ${escapeHtml(isoFromJd(e.primary.fromJdTdb))} to ${escapeHtml(isoFromJd(e.primary.toJdTdb))}`,
              fr: `remplacée par <code>${escapeHtml(e.primary.target)}</code> du ${escapeHtml(isoFromJd(e.primary.fromJdTdb))} au ${escapeHtml(isoFromJd(e.primary.toJdTdb))}`,
              es: `sustituida por <code>${escapeHtml(e.primary.target)}</code> del ${escapeHtml(isoFromJd(e.primary.fromJdTdb))} al ${escapeHtml(isoFromJd(e.primary.toJdTdb))}`,
              'pt-BR': `substituída por <code>${escapeHtml(e.primary.target)}</code> de ${escapeHtml(isoFromJd(e.primary.fromJdTdb))} a ${escapeHtml(isoFromJd(e.primary.toJdTdb))}`,
            })}`
          : '') +
        (e.approach
          ? `<br>${L({
              en: 'segment, close approach',
              fr: 'segment, passage rapproché',
              es: 'segmento, paso cercano',
              'pt-BR': 'segmento, passagem próxima',
            })}`
          : '') +
        (e.segmentOf && !e.approach && !e.impulses?.length
          ? // Aucune poussée déclarée : le pas tient la borne sans elles (Europa Clipper, 2026-12-24).
            `<br>${L({
              en: 'segment, manoeuvres not separated',
              fr: 'segment, manœuvres non séparées',
              es: 'segmento, maniobras no separadas',
              'pt-BR': 'segmento, manobras não separadas',
            })}`
          : '') +
        (e.segmentOf && e.impulses?.length
          ? `<br>${L({
              en: `segment, ${e.impulses.length} manoeuvre${e.impulses.length === 1 ? '' : 's'} read in the trajectory`,
              fr: `segment, ${e.impulses.length} manœuvre${e.impulses.length === 1 ? ' lue' : 's lues'} dans la trajectoire`,
              es: `segmento, ${e.impulses.length} maniobra${e.impulses.length === 1 ? ' leída' : 's leídas'} en la trayectoria`,
              'pt-BR': `segmento, ${e.impulses.length} manobra${e.impulses.length === 1 ? ' lida' : 's lidas'} na trajetória`,
            })}`
          : ''),
      escapeHtml(
        e.center === 'sun'
          ? L({ en: 'Sun', fr: 'Soleil', es: 'Sol', 'pt-BR': 'Sol' })
          : name(e.center, locale)
      ),
      String(e.stepDays),
      `${isoFromJd(e.startJdTdb)} → ${isoFromJd(e.startJdTdb + (e.sampleCount - 1) * e.stepDays)}`,
    ]);
  // Les segments de DÉTAIL (ligne 45.10, 2026-10-11) : quelques heures au pas de quelques
  // minutes, là où la trajectoire change trop vite pour le pas de la phase (des manœuvres
  // rapprochées près d'un petit corps ; une mise en orbite autour de Mars, ligne 45.11).
  const detailRows = Object.values(manifest.bodies)
    .filter((e) => e.detail)
    .sort((a, b) => a.startJdTdb - b.startJdTdb)
    .map((e) => [
      escapeHtml(name(e.segmentOf!, locale)),
      escapeHtml(name(e.center, locale)),
      String(Math.round(e.stepDays * 1440)),
      `${isoMinuteFromJd(e.startJdTdb)} → ${isoMinuteFromJd(e.startJdTdb + (e.sampleCount - 1) * e.stepDays)}`,
    ]);
  const flybyRows = Object.values(manifest.bodies)
    .filter((e) => e.flyby)
    .sort((a, b) => a.startJdTdb - b.startJdTdb)
    .map((e) => [
      escapeHtml(name(e.segmentOf!, locale)),
      escapeHtml(name(e.center, locale)),
      String(Math.round(e.stepDays * 1440)),
      `${isoMinuteFromJd(e.startJdTdb)} → ${isoMinuteFromJd(e.startJdTdb + (e.sampleCount - 1) * e.stepDays)}`,
    ]);
  sections.push(
    docSection(
      'ephemerides',
      L({
        en: 'Ephemerides',
        fr: 'Éphémérides',
        es: 'Efemérides',
        'pt-BR': 'Efemérides',
      }),
      `<p>${L({
        en: `Precomputed position files come from ${escapeHtml(manifest.source)} (state vectors, frame ${escapeHtml(manifest.frame)}), the most recent of them generated on ${escapeHtml(manifest.generatedAt.slice(0, 10))}. The Horizons target identifier is given so that anyone can request the same data. Where a file carries another Horizons solution over an interval (one consistent with a satellite or a spacecraft that the app places relative to that body), the replacing identifier and its interval follow. Planets, the Moon and the Galilean moons otherwise come from ${link('https://github.com/cosinekitty/astronomy', 'astronomy-engine')}; the optional small-body layer reads a snapshot of ${escapeHtml(String(smallBodies.count))} orbits taken from the ${link('https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html', 'JPL Small-Body Database')} on ${escapeHtml(smallBodies.retrieved)} and shipped with the build: queried from a browser, that service replies without the cross-origin header a browser needs in order to accept the reply, so nothing ever reached the page.`,
        fr: `Les fichiers de positions précalculées viennent de ${escapeHtml(manifest.source)} (vecteurs d’état, repère ${escapeHtml(manifest.frame)}), les plus récents générés le ${escapeHtml(manifest.generatedAt.slice(0, 10))}. L’identifiant de cible Horizons est donné pour que chacun puisse demander les mêmes données. Quand un fichier porte une autre solution d’Horizons sur un intervalle (une solution cohérente avec un satellite ou une sonde que l’application place par rapport à ce corps), l’identifiant qui la remplace et son intervalle suivent. Planètes, Lune et lunes galiléennes viennent sinon d’${link('https://github.com/cosinekitty/astronomy', 'astronomy-engine')} ; la couche optionnelle des petits corps lit un instantané de ${escapeHtml(String(smallBodies.count))} orbites relevé le ${escapeHtml(smallBodies.retrieved)} dans la ${link('https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html', 'JPL Small-Body Database')} et livré avec le build : interrogé depuis un navigateur, ce service répond sans l’en-tête d’origine croisée qu’il faut à celui-ci pour accepter la réponse, et rien n’arrivait donc jamais jusqu’à la page.`,
        es: `Los archivos de posición precalculados vienen de ${escapeHtml(manifest.source)} (vectores de estado, marco ${escapeHtml(manifest.frame)}), los más recientes generados el ${escapeHtml(manifest.generatedAt.slice(0, 10))}. Se indica el identificador de destino Horizons para que cualquiera pueda pedir los mismos datos. Cuando un archivo lleva otra solución de Horizons durante un intervalo (una solución coherente con un satélite o una sonda que la aplicación sitúa respecto de ese cuerpo), siguen el identificador que la sustituye y su intervalo. Los planetas, la Luna y las lunas galileanas vienen por lo demás de ${link('https://github.com/cosinekitty/astronomy', 'astronomy-engine')}; la capa opcional de cuerpos menores lee una muestra de ${escapeHtml(String(smallBodies.count))} órbitas tomada de la ${link('https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html', 'JPL Small-Body Database')} el ${escapeHtml(smallBodies.retrieved)} y entregada con la compilación: consultado desde un navegador, ese servicio responde sin el encabezado de origen cruzado que un navegador necesita para aceptar la respuesta, así que nada llegaba nunca a la página.`,
        'pt-BR': `Os arquivos de posição pré-calculados vêm de ${escapeHtml(manifest.source)} (vetores de estado, referencial ${escapeHtml(manifest.frame)}), os mais recentes gerados em ${escapeHtml(manifest.generatedAt.slice(0, 10))}. O identificador de alvo Horizons é indicado para que qualquer pessoa possa pedir os mesmos dados. Quando um arquivo traz outra solução do Horizons durante um intervalo (uma solução coerente com um satélite ou uma sonda que o aplicativo posiciona em relação a esse corpo), seguem o identificador que a substitui e o seu intervalo. Os planetas, a Lua e as luas galileanas vêm, de resto, de ${link('https://github.com/cosinekitty/astronomy', 'astronomy-engine')}; a camada opcional de corpos menores lê uma amostra de ${escapeHtml(String(smallBodies.count))} órbitas tirada da ${link('https://ssd-api.jpl.nasa.gov/doc/sbdb_query.html', 'JPL Small-Body Database')} em ${escapeHtml(smallBodies.retrieved)} e entregue com a compilação: consultado de um navegador, esse serviço responde sem o cabeçalho de origem cruzada que um navegador precisa para aceitar a resposta, então nada nunca chegava à página.`,
      })}</p>` +
        docTable(
          L({
            en: 'JPL Horizons files',
            fr: 'Fichiers JPL Horizons',
            es: 'Archivos JPL Horizons',
            'pt-BR': 'Arquivos JPL Horizons',
          }),
          [
            L({ en: 'Body', fr: 'Corps', es: 'Cuerpo', 'pt-BR': 'Corpo' }),
            L({
              en: 'Horizons target',
              fr: 'Cible Horizons',
              es: 'Destino Horizons',
              'pt-BR': 'Alvo Horizons',
            }),
            L({ en: 'Centre', fr: 'Centre', es: 'Centro', 'pt-BR': 'Centro' }),
            L({
              en: 'Step (days)',
              fr: 'Pas (jours)',
              es: 'Paso (días)',
              'pt-BR': 'Passo (dias)',
            }),
            L({
              en: 'Coverage (TDB)',
              fr: 'Couverture (TDB)',
              es: 'Cobertura (TDB)',
              'pt-BR': 'Cobertura (TDB)',
            }),
          ],
          ephemerisRows,
          3
        ) +
        (flybyRows.length > 0
          ? `<p>${L({
              en: `During a planetary flyby, or a departure from the Earth, a short file relative to the centre of the planet takes over from the spacecraft’s file for a few days (${flybyRows.length} files). Each passage is detected in the true trajectory, and each step is the coarsest that keeps the position within ${formatQuantity(FLYBY_PLAN.segmentShare * 100, locale)} % of the distance to the planet, measured against Horizons.`,
              fr: `Pendant un survol de planète, ou un départ de la Terre, un fichier court relatif au centre de la planète prend le relais du fichier de la sonde pour quelques jours (${flybyRows.length} fichiers). Chaque passage est détecté dans la trajectoire vraie, et chaque pas est le plus grossier qui garde la position à moins de ${formatQuantity(FLYBY_PLAN.segmentShare * 100, locale)} % de la distance à la planète, mesuré contre Horizons.`,
              es: `Durante un sobrevuelo de un planeta, o una salida desde la Tierra, un archivo corto relativo al centro del planeta toma el relevo del archivo de la sonda durante unos días (${flybyRows.length} archivos). Cada paso se detecta en la trayectoria real, y cada paso es el más grueso que mantiene la posición a menos del ${formatQuantity(FLYBY_PLAN.segmentShare * 100, locale)} % de la distancia al planeta, medido contra Horizons.`,
              'pt-BR': `Durante um sobrevoo de planeta, ou uma partida da Terra, um arquivo curto relativo ao centro do planeta assume no lugar do arquivo da sonda por alguns dias (${flybyRows.length} arquivos). Cada passagem é detectada na trajetória real, e cada passo é o mais grosso que mantém a posição a menos de ${formatQuantity(FLYBY_PLAN.segmentShare * 100, locale)} % da distância ao planeta, medido contra o Horizons.`,
            })}</p>` +
            docTable(
              L({
                en: 'Flyby and departure segments',
                fr: 'Segments de survol et de départ',
                es: 'Segmentos de sobrevuelo y de salida',
                'pt-BR': 'Segmentos de sobrevoo e de partida',
              }),
              [
                L({
                  en: 'Spacecraft',
                  fr: 'Sonde',
                  es: 'Sonda',
                  'pt-BR': 'Sonda',
                }),
                L({
                  en: 'Planet',
                  fr: 'Planète',
                  es: 'Planeta',
                  'pt-BR': 'Planeta',
                }),
                L({
                  en: 'Step (minutes)',
                  fr: 'Pas (minutes)',
                  es: 'Paso (minutos)',
                  'pt-BR': 'Passo (minutos)',
                }),
                L({
                  en: 'Coverage (TDB)',
                  fr: 'Couverture (TDB)',
                  es: 'Cobertura (TDB)',
                  'pt-BR': 'Cobertura (TDB)',
                }),
              ],
              flybyRows,
              2
            )
          : '') +
        (detailRows.length > 0
          ? `<p>${L({
              en: `Where the trajectory changes within hours (manoeuvres near a small body, an orbit insertion around a planet), a short file relative to the body as it is drawn takes over from the phase around it for those hours (${detailRows.length} files), every few minutes, under the same bound.`,
              fr: `Là où la trajectoire change en quelques heures (des manœuvres près d’un petit corps, une mise en orbite autour d’une planète), un fichier court relatif au corps tel qu’il est dessiné prend le relais de la phase qui l’entoure pour ces heures-là (${detailRows.length} fichiers), toutes les quelques minutes, sous la même borne.`,
              es: `Donde la trayectoria cambia en pocas horas (maniobras cerca de un cuerpo pequeño, una inserción en órbita alrededor de un planeta), un archivo corto relativo al cuerpo tal como se dibuja toma el relevo de la fase que lo rodea durante esas horas (${detailRows.length} archivos), cada pocos minutos, bajo el mismo límite.`,
              'pt-BR': `Onde a trajetória muda em poucas horas (manobras perto de um corpo pequeno, uma inserção em órbita ao redor de um planeta), um arquivo curto relativo ao corpo tal como é desenhado assume no lugar da fase que o envolve durante essas horas (${detailRows.length} arquivos), a cada poucos minutos, sob o mesmo limite.`,
            })}</p>` +
            docTable(
              L({
                en: 'Detail segments',
                fr: 'Segments de détail',
                es: 'Segmentos de detalle',
                'pt-BR': 'Segmentos de detalhe',
              }),
              [
                L({
                  en: 'Spacecraft',
                  fr: 'Sonde',
                  es: 'Sonda',
                  'pt-BR': 'Sonda',
                }),
                L({
                  en: 'Body',
                  fr: 'Corps',
                  es: 'Cuerpo',
                  'pt-BR': 'Corpo',
                }),
                L({
                  en: 'Step (minutes)',
                  fr: 'Pas (minutes)',
                  es: 'Paso (minutos)',
                  'pt-BR': 'Passo (minutos)',
                }),
                L({
                  en: 'Coverage (TDB)',
                  fr: 'Couverture (TDB)',
                  es: 'Cobertura (TDB)',
                  'pt-BR': 'Cobertura (TDB)',
                }),
              ],
              detailRows,
              2
            )
          : '')
    )
  );

  // ── Éléments orbitaux ──
  const elementRows = [
    ...SMALL_BODY_ELEMENTS.map((el) => [
      escapeHtml(name(el.name, locale)),
      escapeHtml(el.epoch.slice(0, 10)),
      el.barycentric
        ? L({
            en: 'Solar System barycentre',
            fr: 'barycentre du Système solaire',
            es: 'Baricentro del Sistema Solar',
            'pt-BR': 'Baricentro do Sistema Solar',
          })
        : L({ en: 'Sun', fr: 'Soleil', es: 'Sol', 'pt-BR': 'Sol' }),
    ]),
    ...INTERSTELLAR_OBJECTS.map((object) => [
      `${escapeHtml(name(object.name, locale))} (${escapeHtml(object.designation)})`,
      escapeHtml(object.elements.epoch.toISOString().slice(0, 10)),
      L({
        en: 'Sun (hyperbolic orbit)',
        fr: 'Soleil (orbite hyperbolique)',
        es: 'Sol (órbita hiperbólica)',
        'pt-BR': 'Sol (órbita hiperbólica)',
      }),
    ]),
  ];
  sections.push(
    docSection(
      'elements',
      L({
        en: 'Orbital elements',
        fr: 'Éléments orbitaux',
        es: 'Elementos orbitales',
        'pt-BR': 'Elementos orbitais',
      }),
      `<p>${L({
        en: 'Osculating elements taken from the live NASA/JPL Horizons API at the epoch shown, by the scripts in the repository; they are data values, not copied from a third-party compilation.',
        fr: 'Éléments osculateurs pris dans l’API NASA/JPL Horizons à l’époque indiquée, par les scripts du dépôt ; ce sont des valeurs de données, pas une copie d’une compilation tierce.',
        es: 'Elementos osculadores tomados de la API NASA/JPL Horizons en directo en la época indicada, por los scripts del repositorio; son valores de datos, no copiados de una compilación de terceros.',
        'pt-BR':
          'Elementos osculadores tirados da API NASA/JPL Horizons ao vivo na época indicada, pelos scripts do repositório; são valores de dados, não copiados de uma compilação de terceiros.',
      })}</p>` +
        docTable(
          L({
            en: 'Keplerian element sets',
            fr: 'Jeux d’éléments képlériens',
            es: 'Conjuntos de elementos keplerianos',
            'pt-BR': 'Conjuntos de elementos keplerianos',
          }),
          [
            L({ en: 'Body', fr: 'Corps', es: 'Cuerpo', 'pt-BR': 'Corpo' }),
            L({ en: 'Epoch', fr: 'Époque', es: 'Época', 'pt-BR': 'Época' }),
            L({ en: 'Centre', fr: 'Centre', es: 'Centro', 'pt-BR': 'Centro' }),
          ],
          elementRows
        )
    )
  );

  // ── Services en direct ──
  sections.push(
    docSection(
      'live-data',
      L({
        en: 'Live data services',
        fr: 'Services de données en direct',
        es: 'Servicios de datos en directo',
        'pt-BR': 'Serviços de dados ao vivo',
      }),
      `<p>${L({
        en: 'Your browser contacts these services while the app runs, for the layers that use them. The list is checked at build time against the hosts that the site’s security policy allows.',
        fr: 'Votre navigateur contacte ces services pendant l’utilisation de l’application, pour les couches qui s’en servent. La liste est vérifiée au build contre les hôtes qu’autorise la politique de sécurité du site.',
        es: 'Su navegador contacta estos servicios mientras la aplicación funciona, para las capas que los usan. La lista se verifica en la compilación contra los hosts que la política de seguridad del sitio autoriza.',
        'pt-BR':
          'O seu navegador contata estes serviços enquanto o aplicativo funciona, para as camadas que os usam. A lista é verificada na compilação contra os hosts que a política de segurança do site autoriza.',
      })}</p>` +
        docTable(
          L({
            en: 'Services contacted at runtime',
            fr: 'Services contactés à l’exécution',
            es: 'Servicios contactados en ejecución',
            'pt-BR': 'Serviços contatados em execução',
          }),
          [
            L({
              en: 'Service',
              fr: 'Service',
              es: 'Servicio',
              'pt-BR': 'Serviço',
            }),
            L({
              en: 'Used for',
              fr: 'Usage',
              es: 'Utilizado para',
              'pt-BR': 'Utilizado para',
            }),
            L({
              en: 'Terms and credit',
              fr: 'Conditions et crédit',
              es: 'Condiciones y crédito',
              'pt-BR': 'Termos e crédito',
            }),
          ],
          LIVE_DATA_SERVICES.map((service) => [
            link(service.url, escapeHtml(service.name)),
            escapeHtml(L(service.use)),
            escapeHtml(L(service.terms)),
          ])
        )
    )
  );

  // ── Bibliothèques ──
  sections.push(
    docSection(
      'software',
      L({
        en: 'Software',
        fr: 'Logiciels',
        es: 'Software',
        'pt-BR': 'Software',
      }),
      docTable(
        L({
          en: 'Libraries bundled with the app',
          fr: 'Bibliothèques embarquées dans l’application',
          es: 'Bibliotecas incluidas en la aplicación',
          'pt-BR': 'Bibliotecas incluídas no aplicativo',
        }),
        [
          L({
            en: 'Library',
            fr: 'Bibliothèque',
            es: 'Biblioteca',
            'pt-BR': 'Biblioteca',
          }),
          L({ en: 'Version', fr: 'Version', es: 'Versión', 'pt-BR': 'Versão' }),
          L({
            en: 'Licence',
            fr: 'Licence',
            es: 'Licencia',
            'pt-BR': 'Licença',
          }),
        ],
        dependencies.map((d) => [
          d.homepage
            ? link(d.homepage, escapeHtml(d.name))
            : escapeHtml(d.name),
          escapeHtml(d.version),
          escapeHtml(d.license),
        ])
      )
    )
  );

  // ── Texte juridique complet ──
  // Le ciel : le catalogue d'étoiles livré. Nombre, magnitude, date et licence viennent du
  // fichier `public/assets/sky/stars.json` (via `input.sky`), aucun n'est retapé ici.
  const sky = input.sky;
  const skyLicence = link(sky.licenseUrl, 'CC BY-SA 4.0');
  const skySource = link(sky.url, escapeHtml(sky.name));
  const cons = input.constellations;
  const exo = input.exoplanets;
  const exoSource = link(exo.url, escapeHtml(exo.name));
  const deep = input.deepsky;
  const deepSource = link(deep.url, escapeHtml(deep.name));
  const deepLicence = link(deep.licenseUrl, escapeHtml(deep.license));
  const exoAck = link(exo.acknowledgementUrl, 'acknowledge');
  const consSource = link(cons.url, escapeHtml(cons.name));
  const consLicence = link(cons.licenseUrl, escapeHtml(cons.license));
  sections.push(
    docSection(
      'sky',
      L({
        en: 'The sky: stars',
        fr: 'Le ciel : les étoiles',
        es: 'El cielo: las estrellas',
        'pt-BR': 'O céu: as estrelas',
      }),
      `<p>${L({
        en: `The ${escapeHtml(String(sky.count))} stars drawn in the sky, down to magnitude ${escapeHtml(String(sky.magnitudeLimit))} (the naked-eye limit), come from ${skySource}, read on ${escapeHtml(sky.retrieved)}. The shipped file is an adaptation of that database (a selection by magnitude, and a conversion of hours to degrees and of units), so it is shared under the same licence, ${skyLicence}, with the credit given in the help window.`,
        fr: `Les ${escapeHtml(String(sky.count))} étoiles dessinées dans le ciel, jusqu’à la magnitude ${escapeHtml(String(sky.magnitudeLimit).replace('.', ','))} (la limite de l’œil nu), viennent de ${skySource}, relue le ${escapeHtml(sky.retrieved)}. Le fichier livré est une adaptation de cette base (une sélection par magnitude, et une conversion des heures en degrés et des unités) : il est donc partagé sous la même licence, ${skyLicence}, avec le crédit donné dans la fenêtre d’aide.`,
        es: `Las ${escapeHtml(String(sky.count))} estrellas dibujadas en el cielo, hasta la magnitud ${escapeHtml(String(sky.magnitudeLimit).replace('.', ','))} (el límite del ojo desnudo), proceden de ${skySource}, leída el ${escapeHtml(sky.retrieved)}. El archivo entregado es una adaptación de esa base (una selección por magnitud y una conversión de horas a grados y de unidades), así que se comparte bajo la misma licencia, ${skyLicence}, con el crédito dado en la ventana de ayuda.`,
        'pt-BR': `As ${escapeHtml(String(sky.count))} estrelas desenhadas no céu, até a magnitude ${escapeHtml(String(sky.magnitudeLimit).replace('.', ','))} (o limite do olho nu), vêm de ${skySource}, lida em ${escapeHtml(sky.retrieved)}. O arquivo entregue é uma adaptação dessa base (uma seleção por magnitude e uma conversão de horas em graus e de unidades), por isso é compartilhado sob a mesma licença, ${skyLicence}, com o crédito dado na janela de ajuda.`,
      })}</p><p>${L({
        en: `The optional constellation lines (${escapeHtml(String(cons.count))} figures, off by default) come from ${consSource}, commit ${escapeHtml(cons.linesCommit.slice(0, 7))}, under its ${consLicence} licence (full text in the third-party notices below). Its author states that the lines come from the IAU constellations page with some modifications of their own: they are a customary drawing, not an official IAU definition (the IAU defines only the boundaries). Each line vertex is attached to the nearest star of the catalogue, within ${escapeHtml(String(cons.maxSeparationDeg))}°, so the figures follow the stars when the date changes. When the lines are shown, each figure carries its name, in the Latin form given by the same source and written the same way in every language.`,
        fr: `Les lignes de constellations facultatives (${escapeHtml(String(cons.count))} figures, éteintes par défaut) viennent de ${consSource}, commit ${escapeHtml(cons.linesCommit.slice(0, 7))}, sous sa licence ${consLicence} (texte intégral dans les mentions tierces plus bas). Son auteur indique que les lignes viennent de la page des constellations de l’UAI avec quelques modifications de sa main : c’est un tracé d’usage, pas une définition officielle de l’UAI (l’UAI ne définit que les frontières). Chaque sommet d’une ligne est rattaché à l’étoile la plus proche du catalogue, à ${escapeHtml(String(cons.maxSeparationDeg).replace('.', ','))}° près, si bien que les figures suivent les étoiles quand la date change. Quand les lignes sont affichées, chaque figure porte son nom, sous la forme latine que donne la même source et écrite de la même façon dans toutes les langues.`,
        es: `Las líneas de constelaciones opcionales (${escapeHtml(String(cons.count))} figuras, apagadas por defecto) proceden de ${consSource}, commit ${escapeHtml(cons.linesCommit.slice(0, 7))}, bajo su licencia ${consLicence} (texto completo en los avisos de terceros más abajo). Su autor indica que las líneas vienen de la página de constelaciones de la UAI con algunas modificaciones propias: es un trazado habitual, no una definición oficial de la UAI (la UAI solo define los límites). Cada vértice de una línea se une a la estrella más cercana del catálogo, a menos de ${escapeHtml(String(cons.maxSeparationDeg).replace('.', ','))}°, de modo que las figuras siguen a las estrellas cuando cambia la fecha. Cuando se muestran las líneas, cada figura lleva su nombre, en la forma latina que da la misma fuente y escrita igual en todos los idiomas.`,
        'pt-BR': `As linhas de constelações opcionais (${escapeHtml(String(cons.count))} figuras, desligadas por padrão) vêm de ${consSource}, commit ${escapeHtml(cons.linesCommit.slice(0, 7))}, sob a sua licença ${consLicence} (texto integral nos avisos de terceiros mais abaixo). O seu autor indica que as linhas vêm da página de constelações da UAI com algumas modificações próprias: é um traçado usual, não uma definição oficial da UAI (a UAI define apenas os limites). Cada vértice de uma linha é ligado à estrela mais próxima do catálogo, a menos de ${escapeHtml(String(cons.maxSeparationDeg).replace('.', ','))}°, de modo que as figuras seguem as estrelas quando a data muda. Quando as linhas são exibidas, cada figura leva seu nome, na forma latina que a mesma fonte fornece e escrita igual em todos os idiomas.`,
      })}</p><p>${L({
        en: `The optional deep-sky layer (${escapeHtml(String(deep.count))} objects, off by default) is a selection from ${deepSource}, commit ${escapeHtml(deep.commit.slice(0, 7))}, read on ${escapeHtml(deep.retrieved)}, under its ${deepLicence} licence (full text and acknowledgements in the third-party notices below): the ${escapeHtml(String(deep.messier))} Messier objects and the NGC and IC objects of catalogued V magnitude ${escapeHtml(String(deep.vLimit))} or brighter, never a magnitude converted from another band. The catalogue gives no usable distance or proper motion, so each object has a fixed direction and no size in the scene. The names written beside them are the Messier number and the common name of the source (in English, untranslated).`,
        fr: `La couche optionnelle du ciel profond (${escapeHtml(String(deep.count))} objets, éteinte par défaut) est une sélection de ${deepSource}, commit ${escapeHtml(deep.commit.slice(0, 7))}, lue le ${escapeHtml(deep.retrieved)}, sous sa licence ${deepLicence} (texte intégral et remerciements dans les mentions tierces plus bas) : les ${escapeHtml(String(deep.messier))} objets Messier et les objets NGC et IC de magnitude V cataloguée ${escapeHtml(String(deep.vLimit))} ou plus brillante, jamais une magnitude convertie depuis une autre bande. Le catalogue ne donne ni distance ni mouvement propre utilisables : chaque objet a une direction fixe et aucune taille dans la scène. Les noms écrits à côté sont le numéro de Messier et le nom d’usage de la source (en anglais, non traduits).`,
        es: `La capa opcional del cielo profundo (${escapeHtml(String(deep.count))} objetos, apagada por defecto) es una selección de ${deepSource}, commit ${escapeHtml(deep.commit.slice(0, 7))}, leída el ${escapeHtml(deep.retrieved)}, bajo su licencia ${deepLicence} (texto íntegro y agradecimientos en las menciones de terceros más abajo): los ${escapeHtml(String(deep.messier))} objetos Messier y los objetos NGC e IC de magnitud V catalogada ${escapeHtml(String(deep.vLimit))} o más brillante, nunca una magnitud convertida desde otra banda. El catálogo no da distancia ni movimiento propio utilizables: cada objeto tiene una dirección fija y ningún tamaño en la escena. Los nombres escritos junto a ellos son el número de Messier y el nombre común de la fuente (en inglés, sin traducir).`,
        'pt-BR': `A camada opcional do céu profundo (${escapeHtml(String(deep.count))} objetos, desligada por padrão) é uma seleção de ${deepSource}, commit ${escapeHtml(deep.commit.slice(0, 7))}, lida em ${escapeHtml(deep.retrieved)}, sob sua licença ${deepLicence} (texto integral e agradecimentos nas menções de terceiros abaixo): os ${escapeHtml(String(deep.messier))} objetos Messier e os objetos NGC e IC de magnitude V catalogada ${escapeHtml(String(deep.vLimit))} ou mais brilhante, nunca uma magnitude convertida de outra banda. O catálogo não dá distância nem movimento próprio utilizáveis: cada objeto tem uma direção fixa e nenhum tamanho na cena. Os nomes escritos ao lado são o número de Messier e o nome comum da fonte (em inglês, sem tradução).`,
      })}</p><p>${L({
        en: `The optional exoplanet layer (${escapeHtml(String(exo.count))} host stars, ${escapeHtml(String(exo.planets))} confirmed planets, off by default) is a snapshot of ${exoSource} (table <code>pscomppars</code>), read on ${escapeHtml(exo.retrieved)}. The archive changes every day, so the figures drift from the live archive. Each host star is drawn as a ring at its catalogued position and moves with its proper motion; no planet is drawn or placed, the sky only shows where a known system lies. The archive requires this acknowledgement, given here and in the help window, and asks to cite Christiansen et al. (2025) (${exoAck}): <q lang="en">This research has made use of the NASA Exoplanet Archive, which is operated by the California Institute of Technology, under contract with the National Aeronautics and Space Administration under the Exoplanet Exploration Program.</q>`,
        fr: `La couche optionnelle des exoplanètes (${escapeHtml(String(exo.count))} étoiles hôtes, ${escapeHtml(String(exo.planets))} planètes confirmées, éteinte par défaut) est un instantané de ${exoSource} (table <code>pscomppars</code>), relevé le ${escapeHtml(exo.retrieved)}. L’archive change chaque jour : les chiffres s’écartent donc de l’archive vivante. Chaque étoile hôte est dessinée comme un anneau à sa position cataloguée et suit son mouvement propre ; aucune planète n’est dessinée ni placée, le ciel montre seulement où se trouve un système connu. L’archive exige ce remerciement, donné ici et dans la fenêtre d’aide, et demande de citer Christiansen et al. (2025) (${exoAck}) : <q lang="en">This research has made use of the NASA Exoplanet Archive, which is operated by the California Institute of Technology, under contract with the National Aeronautics and Space Administration under the Exoplanet Exploration Program.</q>`,
        es: `La capa opcional de exoplanetas (${escapeHtml(String(exo.count))} estrellas anfitrionas, ${escapeHtml(String(exo.planets))} planetas confirmados, apagada por defecto) es una instantánea de ${exoSource} (tabla <code>pscomppars</code>), leída el ${escapeHtml(exo.retrieved)}. El archivo cambia cada día, así que las cifras se alejan del archivo vivo. Cada estrella anfitriona se dibuja como un anillo en su posición catalogada y sigue su movimiento propio; no se dibuja ni se sitúa ningún planeta, el cielo solo muestra dónde hay un sistema conocido. El archivo exige este agradecimiento, dado aquí y en la ventana de ayuda, y pide citar a Christiansen et al. (2025) (${exoAck}): <q lang="en">This research has made use of the NASA Exoplanet Archive, which is operated by the California Institute of Technology, under contract with the National Aeronautics and Space Administration under the Exoplanet Exploration Program.</q>`,
        'pt-BR': `A camada opcional de exoplanetas (${escapeHtml(String(exo.count))} estrelas hospedeiras, ${escapeHtml(String(exo.planets))} planetas confirmados, desligada por padrão) é um instantâneo de ${exoSource} (tabela <code>pscomppars</code>), lido em ${escapeHtml(exo.retrieved)}. O arquivo muda todo dia, então os números se afastam do arquivo vivo. Cada estrela hospedeira é desenhada como um anel na sua posição catalogada e segue o seu movimento próprio; nenhum planeta é desenhado ou posicionado, o céu só mostra onde há um sistema conhecido. O arquivo exige este agradecimento, dado aqui e na janela de ajuda, e pede para citar Christiansen et al. (2025) (${exoAck}): <q lang="en">This research has made use of the NASA Exoplanet Archive, which is operated by the California Institute of Technology, under contract with the National Aeronautics and Space Administration under the Exoplanet Exploration Program.</q>`,
      })}</p><p>${L({
        en: `Exploring a star system, from the 3D solar neighbourhood or from the card of a planetary system in the sky, reads a second, more detailed snapshot of the same table (${escapeHtml(String(exo.systems.count))} host stars, ${escapeHtml(String(exo.systems.planets))} planets, read on ${escapeHtml(exo.systems.retrieved)}), split into 32 files so that only the requested system's file is downloaded. It adds eccentricity, inclination, mass and what kind of mass it is (true mass or minimum mass m sin i), and the host star's temperature, radius and mass. The archive fills some gaps by its own calculation, for example a planet radius from its mass; each value keeps that flag, and the view says when a value was calculated instead of published. Orbits are drawn face-on, as a band from the closest to the farthest distance to the star, because their real orientation is not published, and no planet is placed on its orbit, since where it is today is not known. For a neighbouring star, the stars come from the neighbourhood catalogue (HYG v4.4) and the match with an archive host uses the direction only, as for the guided tour; a farther system is known from the archive alone, which gives the number of its stars but not their positions, so only its host is drawn, and a planet that orbits a pair of stars is not drawn around a single one.`,
        fr: `Explorer un système stellaire, depuis le voisinage solaire en 3D ou depuis la fiche d’un système planétaire du ciel, lit un second instantané, plus détaillé, de la même table (${escapeHtml(String(exo.systems.count))} étoiles hôtes, ${escapeHtml(String(exo.systems.planets))} planètes, relevé le ${escapeHtml(exo.systems.retrieved)}), découpé en 32 fichiers pour ne télécharger que celui du système demandé. Il ajoute l’excentricité, l’inclinaison, la masse et sa nature (masse vraie ou masse minimale m sin i), et la température, le rayon et la masse de l’étoile hôte. L’archive comble certains manques par son propre calcul, par exemple le rayon d’une planète à partir de sa masse ; chaque valeur garde ce drapeau, et la vue dit quand une valeur a été calculée plutôt que publiée. Les orbites sont dessinées de face, en bande de la plus petite à la plus grande distance à l’étoile, parce que leur orientation réelle n’est pas publiée, et aucune planète n’est placée sur son orbite, puisqu’on ne sait pas où elle se trouve aujourd’hui. Pour une étoile voisine, les étoiles viennent du catalogue du voisinage (HYG v4.4) et la correspondance avec un hôte de l’archive se fait par la direction seule, comme pour la visite guidée ; un système plus lointain n’est connu que de l’archive, qui donne le nombre de ses étoiles mais pas leurs positions : seul son hôte est dessiné, et une planète qui tourne autour d’un couple d’étoiles n’est pas dessinée autour d’une seule.`,
        es: `Explorar un sistema estelar, desde la vecindad solar en 3D o desde la ficha de un sistema planetario del cielo, lee una segunda instantánea, más detallada, de la misma tabla (${escapeHtml(String(exo.systems.count))} estrellas anfitrionas, ${escapeHtml(String(exo.systems.planets))} planetas, leída el ${escapeHtml(exo.systems.retrieved)}), dividida en 32 archivos para descargar solo el del sistema pedido. Añade la excentricidad, la inclinación, la masa y su naturaleza (masa verdadera o masa mínima m sin i), y la temperatura, el radio y la masa de la estrella anfitriona. El archivo llena algunos huecos con su propio cálculo, por ejemplo el radio de un planeta a partir de su masa; cada valor conserva esa marca, y la vista dice cuándo un valor fue calculado en lugar de publicado. Las órbitas se dibujan de frente, como una banda de la menor a la mayor distancia a la estrella, porque su orientación real no se publica, y ningún planeta se sitúa en su órbita, ya que no se sabe dónde está hoy. Para una estrella vecina, las estrellas vienen del catálogo de la vecindad (HYG v4.4) y la correspondencia con una anfitriona del archivo se hace solo por la dirección, como en la visita guiada; un sistema más lejano solo lo conoce el archivo, que da el número de sus estrellas pero no sus posiciones: solo se dibuja su anfitriona, y un planeta que gira alrededor de una pareja de estrellas no se dibuja alrededor de una sola.`,
        'pt-BR': `Explorar um sistema estelar, a partir da vizinhança solar em 3D ou da ficha de um sistema planetário do céu, lê um segundo instantâneo, mais detalhado, da mesma tabela (${escapeHtml(String(exo.systems.count))} estrelas hospedeiras, ${escapeHtml(String(exo.systems.planets))} planetas, lido em ${escapeHtml(exo.systems.retrieved)}), dividido em 32 arquivos para baixar só o do sistema pedido. Ele acrescenta a excentricidade, a inclinação, a massa e sua natureza (massa verdadeira ou massa mínima m sin i), e a temperatura, o raio e a massa da estrela hospedeira. O arquivo preenche algumas lacunas com seu próprio cálculo, por exemplo o raio de um planeta a partir da massa; cada valor guarda essa marca, e a vista diz quando um valor foi calculado em vez de publicado. As órbitas são desenhadas de frente, como uma faixa da menor à maior distância à estrela, porque sua orientação real não é publicada, e nenhum planeta é posicionado na órbita, já que não se sabe onde ele está hoje. Para uma estrela vizinha, as estrelas vêm do catálogo da vizinhança (HYG v4.4) e a correspondência com uma hospedeira do arquivo é feita só pela direção, como na visita guiada; um sistema mais distante só é conhecido pelo arquivo, que dá o número de suas estrelas mas não suas posições: só a hospedeira é desenhada, e um planeta que gira em torno de um par de estrelas não é desenhado em torno de uma só.`,
      })}</p><p>${L({
        en: 'Each star sits at its catalogued position, with the colour given by its B−V index. Its position at another date follows its proper motion and radial velocity in a straight line at constant speed: a good model over centuries, a poorer one over millennia, where the galactic potential and companion stars are not modelled. The brightness stays the one of today. The stars fade under a daylight sky. If the file cannot be read, the app falls back to a random scatter of points and logs it. The Milky Way behind them is a texture (see the textures table), rotated into galactic coordinates.',
        fr: 'Chaque étoile est à sa position cataloguée, avec la couleur que donne son indice B−V. Sa position à une autre date suit son mouvement propre et sa vitesse radiale en ligne droite à vitesse constante : un bon modèle sur des siècles, un moins bon sur des millénaires, où le potentiel galactique et les étoiles compagnes ne sont pas modélisés. L’éclat reste celui d’aujourd’hui. Les étoiles s’effacent sous un ciel de jour. Si le fichier est illisible, l’application retombe sur un semis de points au hasard et le journalise. La Voie lactée derrière elles est une texture (voir le tableau des textures), tournée en coordonnées galactiques.',
        es: 'Cada estrella está en su posición catalogada, con el color que da su índice B−V. Su posición en otra fecha sigue su movimiento propio y su velocidad radial en línea recta a velocidad constante: un buen modelo durante siglos, peor durante milenios, donde no se modelan el potencial galáctico ni las estrellas compañeras. El brillo sigue siendo el de hoy. Las estrellas se desvanecen bajo un cielo diurno. Si el archivo no se puede leer, la aplicación recurre a una dispersión de puntos al azar y lo registra. La Vía Láctea detrás de ellas es una textura (véase la tabla de texturas), girada a coordenadas galácticas.',
        'pt-BR':
          'Cada estrela está na sua posição catalogada, com a cor dada pelo seu índice B−V. A posição em outra data segue o seu movimento próprio e a sua velocidade radial em linha reta a velocidade constante: um bom modelo ao longo de séculos, pior ao longo de milênios, em que o potencial galáctico e as estrelas companheiras não são modelados. O brilho continua sendo o de hoje. As estrelas se apagam sob um céu de dia. Se o arquivo não puder ser lido, o aplicativo recorre a uma dispersão de pontos ao acaso e registra isso. A Via Láctea atrás delas é uma textura (veja a tabela de texturas), girada para coordenadas galácticas.',
      })}</p>`
    )
  );

  const mdc = link(METEORS.source.url, escapeHtml(METEORS.source.name));
  const meteorCount = escapeHtml(String(METEORS.count));
  const meteorDropped = escapeHtml(
    String(METEORS.dropped.notAnnual + METEORS.dropped.noCompleteSolution)
  );
  sections.push(
    docSection(
      'meteors',
      L({
        en: 'Meteor showers',
        fr: 'Les pluies de météores',
        es: 'Las lluvias de meteoros',
        'pt-BR': 'As chuvas de meteoros',
      }),
      `<p>${L({
        en: `The optional meteor-shower layer (off by default) draws the radiants of ${meteorCount} annual showers, from ${mdc}, file last updated by the Data Center on ${escapeHtml(METEORS.source.updated)} and read on ${escapeHtml(METEORS.source.retrieved)}. The file holds several solutions per shower; each shower keeps its most recently added solution that carries everything needed to place and date it: the beginning and end of its activity, its mean solar longitude (inside that window), its radiant and its geocentric velocity. ${meteorDropped} showers of the file are left out: those the source does not call annual, and any without a consistent solution. The Data Center states no licence on the pages read; it asks to cite Jenniskens et al. (2020) and Jopek and Kanuchova (2017), which the help window and the third-party notices below do.`,
        fr: `La couche optionnelle des pluies de météores (éteinte par défaut) dessine les radiants de ${meteorCount} pluies annuelles, d’après ${mdc}, fichier mis à jour pour la dernière fois par le Centre le ${escapeHtml(METEORS.source.updated)} et lu le ${escapeHtml(METEORS.source.retrieved)}. Le fichier contient plusieurs solutions par pluie ; chaque pluie garde sa solution la plus récemment ajoutée qui porte tout ce qu’il faut pour la placer et la dater : début et fin de son activité, longitude solaire moyenne (comprise dans cette fenêtre), radiant et vitesse géocentrique. ${meteorDropped} pluies du fichier sont écartées : celles que la source ne dit pas annuelles, et celles sans solution cohérente. Le Centre ne déclare aucune licence sur les pages lues ; il demande de citer Jenniskens et al. (2020) et Jopek et Kanuchova (2017), ce que font la fenêtre d’aide et les mentions tierces plus bas.`,
        es: `La capa opcional de lluvias de meteoros (apagada por defecto) dibuja los radiantes de ${meteorCount} lluvias anuales, según ${mdc}, archivo actualizado por última vez por el Centro el ${escapeHtml(METEORS.source.updated)} y leído el ${escapeHtml(METEORS.source.retrieved)}. El archivo contiene varias soluciones por lluvia; cada lluvia conserva su solución añadida más recientemente que lleva todo lo necesario para situarla y fecharla: inicio y fin de su actividad, longitud solar media (dentro de esa ventana), radiante y velocidad geocéntrica. Quedan fuera ${meteorDropped} lluvias del archivo: las que la fuente no llama anuales y las que no tienen una solución coherente. El Centro no declara ninguna licencia en las páginas leídas; pide citar a Jenniskens et al. (2020) y a Jopek y Kanuchova (2017), lo que hacen la ventana de ayuda y los avisos de terceros más abajo.`,
        'pt-BR': `A camada opcional de chuvas de meteoros (desligada por padrão) desenha os radiantes de ${meteorCount} chuvas anuais, segundo ${mdc}, arquivo atualizado pela última vez pelo Centro em ${escapeHtml(METEORS.source.updated)} e lido em ${escapeHtml(METEORS.source.retrieved)}. O arquivo contém várias soluções por chuva; cada chuva guarda a sua solução adicionada mais recentemente que traz tudo o que é preciso para posicioná-la e datá-la: início e fim da sua atividade, longitude solar média (dentro dessa janela), radiante e velocidade geocêntrica. Ficam de fora ${meteorDropped} chuvas do arquivo: as que a fonte não chama de anuais e as sem solução coerente. O Centro não declara nenhuma licença nas páginas lidas; pede para citar Jenniskens et al. (2020) e Jopek e Kanuchova (2017), o que fazem a janela de ajuda e os avisos de terceiros abaixo.`,
      })}</p><p>${L({
        en: `A radiant is a direction only: the point of the sky the meteors seem to come from. It has no distance and no size in the scene, and the source gives no hourly rate, so none is shown. A shower is drawn only while the solar longitude of the scene date (J2000, computed by Astronomy Engine) lies inside its activity window, and its radiant moves with the daily drift the source publishes, never beyond the window. Every date of the year has at least one active shower. Names are those of the source, written the same way in every language.`,
        fr: `Un radiant n’est qu’une direction : le point du ciel d’où les météores semblent venir. Il n’a ni distance ni taille dans la scène, et la source ne donne aucun taux horaire, donc aucun n’est affiché. Une pluie n’est dessinée que tant que la longitude solaire de la date de la scène (J2000, calculée par Astronomy Engine) tombe dans sa fenêtre d’activité, et son radiant suit la dérive quotidienne que publie la source, sans jamais dépasser la fenêtre. Chaque date de l’année a au moins une pluie active. Les noms sont ceux de la source, écrits de la même façon dans toutes les langues.`,
        es: `Un radiante es solo una dirección: el punto del cielo de donde parecen venir los meteoros. No tiene distancia ni tamaño en la escena, y la fuente no da ninguna tasa horaria, así que no se muestra ninguna. Una lluvia solo se dibuja mientras la longitud solar de la fecha de la escena (J2000, calculada por Astronomy Engine) está dentro de su ventana de actividad, y su radiante sigue la deriva diaria que publica la fuente, sin pasar nunca de la ventana. Cada fecha del año tiene al menos una lluvia activa. Los nombres son los de la fuente, escritos igual en todos los idiomas.`,
        'pt-BR': `Um radiante é apenas uma direção: o ponto do céu de onde os meteoros parecem vir. Não tem distância nem tamanho na cena, e a fonte não dá nenhuma taxa horária, então nenhuma é exibida. Uma chuva só é desenhada enquanto a longitude solar da data da cena (J2000, calculada pelo Astronomy Engine) estiver dentro da sua janela de atividade, e o seu radiante segue a deriva diária que a fonte publica, sem jamais passar da janela. Cada data do ano tem pelo menos uma chuva ativa. Os nomes são os da fonte, escritos igual em todos os idiomas.`,
      })}</p>`
    )
  );

  const eot20 = link('https://doi.org/10.17882/79489', 'EOT20');
  const tideWaves = TIDES.waves.map((wave) => wave.name).join(', ');
  const tideLimit = String(TIDES.maxLatitude);
  const tideYears = [TIDE_FROM_MS, TIDE_TO_MS - 1].map((ms) =>
    String(new Date(ms).getUTCFullYear())
  );
  sections.push(
    docSection(
      'tides',
      L({
        en: 'Tides',
        fr: 'Les marées',
        es: 'Las mareas',
        'pt-BR': 'As marés',
      }),
      `<p>${L({
        en: `The optional tide layer (off by default) calculates the height of the tide for the time of the scene, from ${tideYears[0]} to ${tideYears[1]}, without any network request once its file is read. The height and delay of each wave come from ${eot20} (Hart-Davis et al. 2021, DGFI-TUM, CC BY 4.0), a model derived from satellite altimetry; Galaxy keeps ${TIDES.waves.length} waves (${tideWaves}), averaged on half-degree cells, between ${tideLimit} degrees south and ${tideLimit} degrees north, and leaves out a few estuary points where the model gives implausible values. The positions of the Moon and the Sun then give the height at any date.`,
        fr: `La couche optionnelle des marées (éteinte par défaut) calcule la hauteur de la marée à l’heure de la scène, de ${tideYears[0]} à ${tideYears[1]}, sans aucune requête une fois son fichier lu. La hauteur et le retard de chaque onde viennent d’${eot20} (Hart-Davis et al. 2021, DGFI-TUM, CC BY 4.0), un modèle tiré de l’altimétrie par satellite ; Galaxy en garde ${TIDES.waves.length} ondes (${tideWaves}), moyennées par cases d’un demi-degré, entre ${tideLimit} degrés sud et ${tideLimit} degrés nord, et écarte quelques points d’estuaires où le modèle donne des valeurs invraisemblables. La position de la Lune et du Soleil donne ensuite la hauteur à n’importe quelle date.`,
        es: `La capa opcional de mareas (apagada por defecto) calcula la altura de la marea a la hora de la escena, de ${tideYears[0]} a ${tideYears[1]}, sin ninguna petición de red una vez leído su archivo. La altura y el retraso de cada onda proceden de ${eot20} (Hart-Davis et al. 2021, DGFI-TUM, CC BY 4.0), un modelo obtenido de la altimetría por satélite; Galaxy conserva ${TIDES.waves.length} ondas (${tideWaves}), promediadas en celdas de medio grado, entre ${tideLimit} grados sur y ${tideLimit} grados norte, y descarta algunos puntos de estuarios donde el modelo da valores inverosímiles. La posición de la Luna y del Sol da después la altura en cualquier fecha.`,
        'pt-BR': `A camada opcional de marés (desligada por padrão) calcula a altura da maré na hora da cena, de ${tideYears[0]} a ${tideYears[1]}, sem nenhuma requisição de rede depois de ler o seu arquivo. A altura e o atraso de cada onda vêm do ${eot20} (Hart-Davis et al. 2021, DGFI-TUM, CC BY 4.0), um modelo obtido da altimetria por satélite; o Galaxy mantém ${TIDES.waves.length} ondas (${tideWaves}), em médias por células de meio grau, entre ${tideLimit} graus sul e ${tideLimit} graus norte, e descarta alguns pontos de estuários onde o modelo dá valores implausíveis. A posição da Lua e do Sol fornece então a altura em qualquer data.`,
      })}</p><p>${L({
        en: 'This is the astronomical tide of the open sea: no wind, no pressure, no seasonal change, and no detail of bays and harbours, where the real tide can be much higher and come at another time. It is not a tide table and must not be used for navigation.',
        fr: 'C’est la marée astronomique du large : ni vent, ni pression, ni variation de saison, ni détail des baies et des ports, où la marée réelle peut être bien plus haute et arriver à une autre heure. Ce n’est pas un annuaire des marées, et il ne faut pas s’en servir pour naviguer.',
        es: 'Es la marea astronómica de mar abierto: sin viento, ni presión, ni variación estacional, ni detalle de bahías y puertos, donde la marea real puede ser mucho mayor y llegar a otra hora. No es una tabla de mareas y no debe usarse para navegar.',
        'pt-BR':
          'É a maré astronômica de mar aberto: sem vento, nem pressão, nem variação sazonal, nem detalhe de baías e portos, onde a maré real pode ser muito maior e chegar em outra hora. Não é uma tábua de marés e não deve ser usada para navegar.',
      })}</p>`
    )
  );

  const greenwich = link(
    'https://solarscience.msfc.nasa.gov/greenwch.shtml',
    'NASA Marshall Space Flight Center'
  );
  const regions = link(
    'https://www.swpc.noaa.gov/products/solar-region-summary',
    'NOAA'
  );
  const spotCount = (value: number): string =>
    new Intl.NumberFormat(INTL_LOCALE[locale]).format(value);
  const spotGroups = spotCount(SUN_SPOTS.groups);
  const spotDays = spotCount(SUN_SPOTS.days);
  const spotGaps = spotCount(SUN_SPOTS.daysWithoutRecord);
  const spotRedated = spotCount(SUN_SPOTS.daysRedated);
  const umbra = String(Math.round(SUN_SPOTS.umbraShare * 100));
  const [spotFrom, spotSwitch] = [SUN_SPOTS.first, SUN_SPOTS.firstBulletin].map(
    (iso) => iso.slice(0, 4)
  );
  sections.push(
    docSection(
      'sunspots',
      L({
        en: 'Sunspots',
        fr: 'Les taches du Soleil',
        es: 'Las manchas del Sol',
        'pt-BR': 'As manchas do Sol',
      }),
      `<p>${L({
        en: `The Sun’s card draws the spots recorded on the day of the scene, since ${spotFrom}: ${spotGroups} positions of groups over ${spotDays} days. Until ${spotSwitch} they come from the daily photographs of the Royal Observatory, Greenwich, then of the US Air Force and NOAA, gathered in one format by the ${greenwich}; since then, from the daily bulletin of the ${regions}. Both are United States government records in the public domain. For ${spotGaps} days nobody recorded the Sun, and the card says so.`,
        fr: `La fiche du Soleil dessine les taches relevées le jour de la scène, depuis ${spotFrom} : ${spotGroups} positions de groupes sur ${spotDays} jours. Jusqu’en ${spotSwitch}, elles viennent des photographies quotidiennes de l’observatoire royal de Greenwich, puis de l’armée de l’air américaine et de la NOAA, réunies au même format par le ${greenwich} ; depuis, du bulletin quotidien de la ${regions}. Ce sont des relevés publics américains, dans le domaine public. Pour ${spotGaps} jours, personne n’a relevé le Soleil, et la fiche le dit.`,
        es: `La ficha del Sol dibuja las manchas registradas el día de la escena, desde ${spotFrom}: ${spotGroups} posiciones de grupos en ${spotDays} días. Hasta ${spotSwitch} proceden de las fotografías diarias del Real Observatorio de Greenwich y después de la Fuerza Aérea de Estados Unidos y la NOAA, reunidas en un mismo formato por el ${greenwich}; desde entonces, del boletín diario de la ${regions}. Son registros del gobierno de Estados Unidos, de dominio público. En ${spotGaps} días nadie registró el Sol, y la ficha lo dice.`,
        'pt-BR': `A ficha do Sol desenha as manchas registradas no dia da cena, desde ${spotFrom}: ${spotGroups} posições de grupos em ${spotDays} dias. Até ${spotSwitch} elas vêm das fotografias diárias do Observatório Real de Greenwich, depois da Força Aérea dos Estados Unidos e da NOAA, reunidas em um mesmo formato pelo ${greenwich}; desde então, do boletim diário da ${regions}. São registros do governo dos Estados Unidos, em domínio público. Em ${spotGaps} dias ninguém registrou o Sol, e a ficha diz isso.`,
      })}</p><p>${L({
        en: `The record gives the place and the area of a group, not its shape: Galaxy draws one round spot of the same area, with a dark core taking ${umbra}% of it when the core was not measured, the average share of the groups where it was. For ${spotRedated} days the published time is half a day or a day off, which the longitudes of that same day show; it was put right. Only the side facing the Earth is recorded. The plain disc, darker at the edge, follows the limb darkening of visible light given in Allen’s Astrophysical Quantities; its orange tint is a choice of display, as the Sun is white.`,
        fr: `Le relevé donne la place et l’aire d’un groupe, pas sa forme : Galaxy dessine une seule tache ronde de même aire, dont le cœur sombre occupe ${umbra} % quand il n’a pas été mesuré, la part moyenne des groupes où il l’a été. Pour ${spotRedated} jours, l’heure publiée est fausse d’une demi-journée ou d’une journée, ce que montrent les longitudes du même jour ; elle a été rétablie. Seule la face tournée vers la Terre est relevée. Le disque uni, plus sombre au bord, suit l’assombrissement de la lumière visible que donne le livre Allen’s Astrophysical Quantities ; sa teinte orangée est un choix d’affichage, car le Soleil est blanc.`,
        es: `El registro da el lugar y el área de un grupo, no su forma: Galaxy dibuja una sola mancha redonda de la misma área, con un núcleo oscuro que ocupa el ${umbra} % cuando no se midió, la parte media de los grupos en que sí se midió. En ${spotRedated} días la hora publicada está equivocada en medio día o un día, como muestran las longitudes del mismo día; se ha corregido. Solo se registra la cara vuelta hacia la Tierra. El disco uniforme, más oscuro en el borde, sigue el oscurecimiento de la luz visible que da el libro Allen’s Astrophysical Quantities; su tono anaranjado es una elección de presentación, pues el Sol es blanco.`,
        'pt-BR': `O registro dá o lugar e a área de um grupo, não a sua forma: o Galaxy desenha uma única mancha redonda de mesma área, com um núcleo escuro que ocupa ${umbra}% quando não foi medido, a parte média dos grupos em que foi. Em ${spotRedated} dias a hora publicada está errada em meio dia ou um dia, como mostram as longitudes do mesmo dia; ela foi corrigida. Só a face voltada para a Terra é registrada. O disco uniforme, mais escuro na borda, segue o escurecimento da luz visível dado no livro Allen’s Astrophysical Quantities; seu tom alaranjado é uma escolha de exibição, pois o Sol é branco.`,
      })}</p>`
    )
  );

  const flareLink = link(
    FLARE_FILE.source.readme,
    `${escapeHtml(FLARE_FILE.source.title)}, ${escapeHtml(FLARE_FILE.source.publisher)}`
  );
  const flareRead = formatIsoDay(
    FLARE_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const flareCount = spotCount(FLARE_FILE.flares.length);
  const [flareGround, flareGroup, flareSatellite, flareNone] = [
    FLARE_FILE.placed.ground,
    FLARE_FILE.placed.group,
    FLARE_FILE.placed.satellite,
    FLARE_FILE.placed.none,
  ].map(spotCount);
  sections.push(
    docSection(
      'solar-flares',
      L({
        en: 'Solar flares',
        fr: 'Les éruptions du Soleil',
        es: 'Las erupciones del Sol',
        'pt-BR': 'As erupções do Sol',
      }),
      `<p>${L({
        en: `The Sun’s card lists the strong flares of the day, classes M and X, since 1995: ${flareCount} of them, from the ${flareLink}, which may be used without restriction, read on ${flareRead}. Their strength is the X-ray light measured by the GOES satellites. NOAA corrected an old scaling error in this list: the classes published at the time by the older satellites were 30% too low, so the numbers found in books are smaller. ${flareGround} flares are placed where an observatory on the ground saw them; ${flareGroup} on the group of spots that NOAA gives them, when nobody recorded the exact place; ${flareSatellite} where the satellite measured them, to about 6 degrees; ${flareNone} have no known place, and the card says so. The size of a flare is not published: the mark grows with its strength and claims nothing more.`,
        fr: `La fiche du Soleil donne les éruptions fortes du jour, classes M et X, depuis 1995 : ${flareCount} en tout, tirées du ${flareLink}, utilisable sans restriction, lu le ${flareRead}. Leur force est la lumière en rayons X mesurée par les satellites GOES. La NOAA a corrigé dans cette liste une ancienne erreur d’échelle : les classes publiées à l’époque des anciens satellites étaient trop basses de 30 %, et les nombres des livres sont donc plus petits. ${flareGround} éruptions sont placées là où un observatoire au sol les a vues ; ${flareGroup} sur le groupe de taches que la NOAA leur attribue, quand personne n’a relevé l’endroit exact ; ${flareSatellite} là où le satellite les a mesurées, à 6 degrés près environ ; ${flareNone} n’ont pas de place connue, et la fiche le dit. La taille d’une éruption n’est pas publiée : le repère grandit avec sa force, sans rien prétendre de plus.`,
        es: `La ficha del Sol muestra las erupciones fuertes del día, clases M y X, desde 1995: ${flareCount} en total, tomadas del ${flareLink}, utilizable sin restricciones, leído el ${flareRead}. Su fuerza es la luz en rayos X medida por los satélites GOES. La NOAA corrigió en esta lista un antiguo error de escala: las clases publicadas en la época de los satélites antiguos eran un 30 % demasiado bajas, y por eso los números de los libros son menores. ${flareGround} erupciones están situadas donde las vio un observatorio en tierra; ${flareGroup}, en el grupo de manchas que les atribuye la NOAA, cuando nadie registró el lugar exacto; ${flareSatellite}, donde las midió el satélite, con unos 6 grados de margen; ${flareNone} no tienen lugar conocido, y la ficha lo dice. El tamaño de una erupción no se publica: la marca crece con su fuerza y no pretende nada más.`,
        'pt-BR': `A ficha do Sol mostra as erupções fortes do dia, classes M e X, desde 1995: ${flareCount} no total, tiradas do ${flareLink}, utilizável sem restrição, lido em ${flareRead}. A força delas é a luz em raios X medida pelos satélites GOES. A NOAA corrigiu nesta lista um antigo erro de escala: as classes publicadas na época dos satélites antigos eram 30% baixas demais, e por isso os números dos livros são menores. ${flareGround} erupções estão onde um observatório no solo as viu; ${flareGroup}, no grupo de manchas que a NOAA lhes atribui, quando ninguém registrou o lugar exato; ${flareSatellite}, onde o satélite as mediu, com margem de cerca de 6 graus; ${flareNone} não têm lugar conhecido, e a ficha diz isso. O tamanho de uma erupção não é publicado: a marca cresce com a força e não pretende nada mais.`,
      })}</p>`
    )
  );

  const dustSet = link(
    DUST_FILE.source,
    'OpenMARS, The Open University (Holmes, Lewis, Patel)'
  );
  const dustLicence = link(
    'https://creativecommons.org/licenses/by/4.0/',
    DUST_FILE.licence
  );
  const [dustFrom, dustTo, dustRead] = [
    DUST_FILE.first,
    DUST_FILE.last,
    DUST_FILE.asOf,
  ].map((iso) => formatIsoDay(iso, locale, INTL_LOCALE[locale]));
  const [dustDays, dustBlind] = [DUST_FILE.days, DUST_FILE.unobservedDays].map(
    spotCount
  );
  sections.push(
    docSection(
      'mars-dust',
      L({
        en: 'The dust in the air of Mars',
        fr: 'La poussière dans l’air de Mars',
        es: 'El polvo en el aire de Marte',
        'pt-BR': 'A poeira no ar de Marte',
      }),
      `<p>${L({
        en: `The card of Mars draws the dust in the air on the day of the scene, from ${dustFrom} to ${dustTo}: ${dustDays} Martian days, one map each. They come from ${dustSet}, shared under ${dustLicence} and read on ${dustRead}. It is a reanalysis: the readings of the Mars Climate Sounder, aboard the Mars Reconnaissance Orbiter, are given to a computer model of the atmosphere, which fills in between them. It is therefore not a photograph. On ${dustBlind} of those days the instrument recorded nothing, the map is the model’s alone, and the card says so.`,
        fr: `La fiche de Mars dessine la poussière dans l’air le jour de la scène, du ${dustFrom} au ${dustTo} : ${dustDays} jours martiens, une carte chacun. Elles viennent du jeu ${dustSet}, partagé sous licence ${dustLicence} et lu le ${dustRead}. C’est une réanalyse : les relevés de l’instrument Mars Climate Sounder, à bord de la sonde Mars Reconnaissance Orbiter, sont donnés à un modèle informatique de l’atmosphère, qui comble entre eux. Ce n’est donc pas une photographie. Pour ${dustBlind} de ces jours, l’instrument n’a rien relevé, la carte est celle du modèle seul, et la fiche le dit.`,
        es: `La ficha de Marte dibuja el polvo en el aire el día de la escena, del ${dustFrom} al ${dustTo}: ${dustDays} días marcianos, un mapa cada uno. Proceden de ${dustSet}, compartido con licencia ${dustLicence} y leído el ${dustRead}. Es un reanálisis: los registros del instrumento Mars Climate Sounder, a bordo de la sonda Mars Reconnaissance Orbiter, se entregan a un modelo informático de la atmósfera, que rellena entre ellos. No es, por tanto, una fotografía. En ${dustBlind} de esos días el instrumento no registró nada, el mapa es solo del modelo, y la ficha lo dice.`,
        'pt-BR': `A ficha de Marte desenha a poeira no ar no dia da cena, de ${dustFrom} a ${dustTo}: ${dustDays} dias marcianos, um mapa para cada um. Eles vêm de ${dustSet}, compartilhado sob licença ${dustLicence} e lido em ${dustRead}. É uma reanálise: os registros do instrumento Mars Climate Sounder, a bordo da sonda Mars Reconnaissance Orbiter, são dados a um modelo de computador da atmosfera, que preenche entre eles. Não é, portanto, uma fotografia. Em ${dustBlind} desses dias o instrumento não registrou nada, o mapa é só do modelo, e a ficha diz isso.`,
      })}</p><p>${L({
        en: 'We averaged the twelve maps of each Martian day and kept one value per point, each about 300 km across. The veil hides the ground all the more as the air is loaded, counted from a calm sky: the map of the ground was made through one. Its colour and its height are choices of display, and it fades out when the camera comes down close. On 10 June 2018 the Opportunity rover measured air more than twice as thick as our map gives there: the densest part of a cloud is smaller than one point.',
        fr: 'Nous avons fait la moyenne des douze cartes de chaque jour martien et gardé une valeur par point, large de 300 km environ. Le voile cache d’autant plus le sol que l’air est chargé, compté à partir d’un ciel calme : la carte du sol a été faite à travers un tel ciel. Sa couleur et sa hauteur sont des choix d’affichage, et il s’efface quand la caméra descend tout près. Le 10 juin 2018, le rover Opportunity a mesuré un air plus de deux fois plus épais que ce que donne notre carte à cet endroit : le cœur d’un nuage est plus petit qu’un point.',
        es: 'Hicimos la media de los doce mapas de cada día marciano y guardamos un valor por punto, de unos 300 km de ancho. El velo oculta más el suelo cuanto más cargado está el aire, contado a partir de un cielo en calma: el mapa del suelo se hizo a través de uno así. Su color y su altura son elecciones de presentación, y se desvanece cuando la cámara baja muy cerca. El 10 de junio de 2018, el róver Opportunity midió un aire más de dos veces más denso que el que da nuestro mapa en ese lugar: el corazón de una nube es más pequeño que un punto.',
        'pt-BR':
          'Fizemos a média dos doze mapas de cada dia marciano e guardamos um valor por ponto, com cerca de 300 km de largura. O véu esconde mais o solo quanto mais carregado está o ar, contado a partir de um céu calmo: o mapa do solo foi feito através de um céu assim. Sua cor e sua altura são escolhas de exibição, e ele desaparece quando a câmera desce bem perto. Em 10 de junho de 2018, o jipe Opportunity mediu um ar mais de duas vezes mais denso do que o nosso mapa indica naquele lugar: o coração de uma nuvem é menor do que um ponto.',
      })}</p>`
    )
  );

  const comets = Object.values(COMET_TAILS as Record<string, CometTailFacts>);
  const cometReadings = comets.flatMap((c) => c.observed ?? []);
  const [cometCount, seenCount] = [comets.length, cometReadings.length].map(
    String
  );
  const readings = cometReadings
    .map(({ url, label }) => link(url, label))
    .join(', ');
  const dustPaper = link(
    'https://arxiv.org/abs/2309.12759',
    'Agarwal et al., Comets III'
  );
  const lengthLaw = link(
    'https://www.projectpluto.com/update7b.htm',
    'Project Pluto'
  );
  const wind = String(SOLAR_WIND_KM_S);
  const waterLimit = String(WATER_LIMIT_AU);
  sections.push(
    docSection(
      'comet-tails',
      L({
        en: 'The tails of comets',
        fr: 'Les queues des comètes',
        es: 'Las colas de los cometas',
        'pt-BR': 'As caudas dos cometas',
      }),
      `<p>${L({
        en: `The card of ${cometCount} comets draws their tails on the date of the scene, within ${waterLimit} astronomical units of the Sun, where the water of the nucleus evaporates. Their direction is calculated. Each grain of the dust tail follows its own orbit, with gravity weakened by the push of sunlight (${dustPaper}); the gas tail points where a solar wind of ${wind} km/s, an average value, carries it from a moving comet. Tests compare the result with the angles astronomers published for Hale-Bopp, Hyakutake, Halley, Swift-Tuttle and Tsuchinshan-ATLAS: the gas tail falls within a few degrees.`,
        fr: `La fiche de ${cometCount} comètes dessine leurs queues à la date de la scène, à moins de ${waterLimit} unités astronomiques du Soleil, là où l’eau du noyau s’évapore. Leur direction est calculée. Chaque grain de la queue de poussière suit sa propre orbite, sous une gravité affaiblie par la poussée de la lumière (${dustPaper}) ; la queue de gaz pointe là où un vent solaire de ${wind} km/s, valeur moyenne, l’emporte depuis une comète en mouvement. Des tests comparent le résultat aux angles publiés par les astronomes pour Hale-Bopp, Hyakutake, Halley, Swift-Tuttle et Tsuchinshan-ATLAS : la queue de gaz tombe à quelques degrés près.`,
        es: `La ficha de ${cometCount} cometas dibuja sus colas en la fecha de la escena, a menos de ${waterLimit} unidades astronómicas del Sol, donde el agua del núcleo se evapora. Su dirección se calcula. Cada grano de la cola de polvo sigue su propia órbita, con la gravedad debilitada por el empuje de la luz (${dustPaper}); la cola de gas apunta hacia donde un viento solar de ${wind} km/s, valor medio, la lleva desde un cometa en movimiento. Unas pruebas comparan el resultado con los ángulos publicados por los astrónomos para Hale-Bopp, Hyakutake, Halley, Swift-Tuttle y Tsuchinshan-ATLAS: la cola de gas cae a unos pocos grados.`,
        'pt-BR': `A ficha de ${cometCount} cometas desenha as suas caudas na data da cena, a menos de ${waterLimit} unidades astronômicas do Sol, onde a água do núcleo evapora. A direção delas é calculada. Cada grão da cauda de poeira segue a sua própria órbita, com a gravidade enfraquecida pelo empurrão da luz (${dustPaper}); a cauda de gás aponta para onde um vento solar de ${wind} km/s, valor médio, a leva a partir de um cometa em movimento. Testes comparam o resultado com os ângulos publicados pelos astrônomos para o Hale-Bopp, o Hyakutake, o Halley, o Swift-Tuttle e o Tsuchinshan-ATLAS: a cauda de gás fica a poucos graus.`,
      })}</p><p>${L({
        en: `Their length is an estimate: an empirical law by Andreas Kammerer, published by ${lengthLaw}, reads it from the brightness of the comet. For ${seenCount} comets the brightness is set by one dated reading of the tail (${readings}); for the others it is the total magnitude published by JPL, and the tail can be much too short. Brightness, colours and the fine rays of the gas tail are a choice of drawing. Sudden outbursts, jets and the pieces of a broken comet are not drawn.`,
        fr: `Leur longueur est une estimation : une loi empirique d’Andreas Kammerer, publiée par ${lengthLaw}, la lit dans l’éclat de la comète. Pour ${seenCount} comètes, l’éclat est réglé par un relevé daté de la queue (${readings}) ; pour les autres, c’est la magnitude totale publiée par le JPL, et la queue peut être bien trop courte. L’éclat, les couleurs et les fins rayons de la queue de gaz sont un choix de dessin. Les sursauts, les jets et les morceaux d’une comète brisée ne sont pas dessinés.`,
        es: `Su longitud es una estimación: una ley empírica de Andreas Kammerer, publicada por ${lengthLaw}, la lee en el brillo del cometa. Para ${seenCount} cometas, el brillo se ajusta con una medida fechada de la cola (${readings}); para los demás es la magnitud total publicada por el JPL, y la cola puede quedar demasiado corta. El brillo, los colores y los rayos finos de la cola de gas son una elección de dibujo. Los estallidos, los chorros y los trozos de un cometa roto no se dibujan.`,
        'pt-BR': `O comprimento delas é uma estimativa: uma lei empírica de Andreas Kammerer, publicada pelo ${lengthLaw}, o lê no brilho do cometa. Para ${seenCount} cometas, o brilho é ajustado por uma medida datada da cauda (${readings}); para os outros, é a magnitude total publicada pelo JPL, e a cauda pode ficar curta demais. O brilho, as cores e os raios finos da cauda de gás são uma escolha de desenho. As explosões de brilho, os jatos e os pedaços de um cometa partido não são desenhados.`,
      })}</p>`
    )
  );

  const celestrak = link('https://celestrak.org/', 'CelesTrak');
  const satelliteDays = String(ELEMENT_VALIDITY_DAYS);
  sections.push(
    docSection(
      'satellites',
      L({
        en: 'Satellites in orbit',
        fr: 'Les satellites en orbite',
        es: 'Los satélites en órbita',
        'pt-BR': 'Os satélites em órbita',
      }),
      `<p>${L({
        en: `The optional satellite layer (off by default) draws the space stations and the brightest satellites listed by ${celestrak} (the <code>stations</code> and <code>visual</code> groups), as points: a satellite measures a few metres to a hundred metres, far less than a pixel at any distance where the Earth can be seen, so no size is ever added. The orbital elements are CelesTrak’s GP data (OMM format), which CelesTrak builds from the data of the 18th Space Defense Squadron distributed by Space-Track. CelesTrak states that it updates them once every 2 hours and asks not to read them more often: Galaxy’s own data service reads them at a slower pace and serves the same file to everyone, so your browser never contacts CelesTrak. CelesTrak publishes no licence text on the pages read on 2026-11-03; the source is credited in the help window and in the third-party notices below. Positions are computed with the SGP4 model (library satellite.js, MIT licence). Mean elements are only valid around their epoch: an element set is used within ${satelliteDays} days either side of it and never extrapolated further, so at a date beyond that no satellite is drawn and the Settings panel says so, rather than showing one in the wrong place. Satellites are not clickable and carry no data sheet.`,
        fr: `La couche optionnelle des satellites (éteinte par défaut) dessine les stations spatiales et les satellites les plus brillants listés par ${celestrak} (les groupes <code>stations</code> et <code>visual</code>), sous forme de points : un satellite mesure de quelques mètres à une centaine de mètres, bien moins qu’un pixel à toute distance où l’on voit la Terre, donc aucune taille n’est jamais ajoutée. Les éléments orbitaux sont les données GP de CelesTrak (format OMM), que CelesTrak construit à partir des données du 18th Space Defense Squadron diffusées par Space-Track. CelesTrak indique les mettre à jour une fois toutes les 2 heures et demande de ne pas les lire plus souvent : le service de données de Galaxy les lit à un rythme plus lent et sert le même fichier à tous, si bien que votre navigateur ne contacte jamais CelesTrak. CelesTrak ne publie aucun texte de licence sur les pages lues le 2026-11-03 ; la source est créditée dans la fenêtre d’aide et dans les mentions tierces plus bas. Les positions sont calculées avec le modèle SGP4 (bibliothèque satellite.js, licence MIT). Des éléments moyens ne valent qu’autour de leur époque : un jeu d’éléments sert à ${satelliteDays} jours de part et d’autre et n’est jamais extrapolé plus loin, si bien qu’à une date au-delà aucun satellite n’est dessiné et que le panneau Réglages le dit, au lieu d’en montrer un au mauvais endroit. Les satellites ne sont pas cliquables et n’ont pas de fiche.`,
        es: `La capa opcional de satélites (apagada por defecto) dibuja las estaciones espaciales y los satélites más brillantes listados por ${celestrak} (los grupos <code>stations</code> y <code>visual</code>), como puntos: un satélite mide de unos metros a un centenar de metros, mucho menos que un píxel a cualquier distancia desde la que se ve la Tierra, así que nunca se añade ningún tamaño. Los elementos orbitales son los datos GP de CelesTrak (formato OMM), que CelesTrak construye a partir de los datos del 18th Space Defense Squadron distribuidos por Space-Track. CelesTrak indica que los actualiza una vez cada 2 horas y pide no leerlos con más frecuencia: el servicio de datos de Galaxy los lee a un ritmo más lento y sirve el mismo archivo a todos, de modo que su navegador nunca contacta con CelesTrak. CelesTrak no publica ningún texto de licencia en las páginas leídas el 2026-11-03; la fuente se acredita en la ventana de ayuda y en los avisos de terceros más abajo. Las posiciones se calculan con el modelo SGP4 (biblioteca satellite.js, licencia MIT). Los elementos medios solo valen en torno a su época: un juego de elementos se usa hasta ${satelliteDays} días a cada lado y nunca se extrapola más allá, de modo que en una fecha posterior no se dibuja ningún satélite y el panel de Ajustes lo dice, en lugar de mostrar uno en el sitio equivocado. Los satélites no se pueden pulsar y no tienen ficha.`,
        'pt-BR': `A camada opcional de satélites (desligada por padrão) desenha as estações espaciais e os satélites mais brilhantes listados pela ${celestrak} (os grupos <code>stations</code> e <code>visual</code>), como pontos: um satélite mede de alguns metros a uma centena de metros, muito menos que um pixel em qualquer distância de onde se vê a Terra, então nenhum tamanho é jamais acrescentado. Os elementos orbitais são os dados GP da CelesTrak (formato OMM), que a CelesTrak constrói a partir dos dados do 18th Space Defense Squadron distribuídos pelo Space-Track. A CelesTrak indica atualizá-los uma vez a cada 2 horas e pede para não lê-los com mais frequência: o serviço de dados da Galaxy os lê num ritmo mais lento e serve o mesmo arquivo a todos, de modo que o seu navegador nunca contata a CelesTrak. A CelesTrak não publica nenhum texto de licença nas páginas lidas em 2026-11-03; a fonte é creditada na janela de ajuda e nos avisos de terceiros abaixo. As posições são calculadas com o modelo SGP4 (biblioteca satellite.js, licença MIT). Elementos médios só valem em torno da sua época: um conjunto de elementos é usado até ${satelliteDays} dias de cada lado e nunca é extrapolado além, de modo que numa data posterior nenhum satélite é desenhado e o painel de Ajustes diz isso, em vez de mostrar um no lugar errado. Os satélites não são clicáveis e não têm ficha.`,
      })}</p>`
    )
  );

  const fireballCount = (n: number): string =>
    new Intl.NumberFormat(locale).format(n);
  const [fireballAll, fireballPlaced, fireballPaths] = [
    FIREBALL_FILE.records,
    FIREBALL_FILE.events.length,
    FIREBALL_FILE.events.filter((row) => row.length > 6 && row[4] !== null)
      .length,
  ].map(fireballCount);
  const fireballLink = link(
    FIREBALL_FILE.source.url,
    escapeHtml(FIREBALL_FILE.source.publisher)
  );
  const fireballRead = escapeHtml(FIREBALL_FILE.retrieved);
  sections.push(
    docSection(
      'fireballs',
      L({
        en: 'Fireballs',
        fr: 'Les boules de feu',
        es: 'Las bolas de fuego',
        'pt-BR': 'As bolas de fogo',
      }),
      `<p>${L({
        en: `An optional layer of the Earth events, off by default. The meteors come from ${fireballLink}, which publishes what US government sensors detected since 1988: ${fireballAll} events read on ${fireballRead}, of which the ${fireballPlaced} with a known place are kept. The centre warns that it does not verify these events itself and that not all fireballs are reported. The layer draws those of the year before the date of the scene; after the day of our reading, it shows the last known year. The energy is the one the source works out from the light received. The mass is worked out by Galaxy from the energy and the speed. For ${fireballPaths} events the source also gives the direction and the altitude: the line then goes, in a straight line, from 100 km up to the brightest point.`,
        fr: `Une couche facultative des événements terrestres, éteinte par défaut. Les météores viennent de ${fireballLink}, qui publie ce que les capteurs du gouvernement américain ont détecté depuis 1988 : ${fireballAll} événements lus le ${fireballRead}, dont les ${fireballPlaced} au lieu connu sont gardés. Le centre prévient qu’il ne vérifie pas lui-même ces événements et que toutes les boules de feu ne sont pas signalées. La couche dessine celles de l’année qui précède la date de la scène ; après le jour de notre lecture, elle montre la dernière année connue. L’énergie est celle que la source calcule d’après la lumière reçue. La masse est calculée par Galaxy d’après l’énergie et la vitesse. Pour ${fireballPaths} événements, la source donne aussi la direction et l’altitude : le trait va alors, en ligne droite, de 100 km de haut au point le plus brillant.`,
        es: `Una capa opcional de los eventos terrestres, apagada por defecto. Los meteoros proceden de ${fireballLink}, que publica lo que los sensores del gobierno de Estados Unidos han detectado desde 1988: ${fireballAll} sucesos leídos el ${fireballRead}, de los que se conservan los ${fireballPlaced} con lugar conocido. El centro advierte de que no verifica él mismo estos sucesos y de que no se comunican todas las bolas de fuego. La capa dibuja las del año anterior a la fecha de la escena; después del día de nuestra lectura, muestra el último año conocido. La energía es la que la fuente calcula a partir de la luz recibida. La masa la calcula Galaxy a partir de la energía y la velocidad. Para ${fireballPaths} sucesos la fuente da también la dirección y la altitud: la línea va entonces, recta, desde 100 km de altura hasta el punto más brillante.`,
        'pt-BR': `Uma camada opcional dos eventos terrestres, desligada por padrão. Os meteoros vêm de ${fireballLink}, que publica o que os sensores do governo dos Estados Unidos detectaram desde 1988: ${fireballAll} eventos lidos em ${fireballRead}, dos quais são mantidos os ${fireballPlaced} com lugar conhecido. O centro avisa que não verifica ele mesmo esses eventos e que nem todas as bolas de fogo são informadas. A camada desenha as do ano anterior à data da cena; depois do dia da nossa leitura, mostra o último ano conhecido. A energia é a que a fonte calcula a partir da luz recebida. A massa é calculada pelo Galaxy a partir da energia e da velocidade. Para ${fireballPaths} eventos a fonte também dá a direção e a altitude: a linha vai então, reta, de 100 km de altura até o ponto mais brilhante.`,
      })}</p>`
    )
  );

  const [meteoriteAll, meteoriteFalls, meteoriteFinds] = [
    METEORITE_FILE.valid,
    METEORITE_FILE.falls.length,
    METEORITE_FILE.finds.length,
  ].map(fireballCount);
  const meteoriteLink = link(
    METEORITE_FILE.source.url,
    escapeHtml(
      `${METEORITE_FILE.source.publisher}, ${METEORITE_FILE.source.title}`
    )
  );
  const meteoriteAuthor = escapeHtml(METEORITE_FILE.source.author);
  const meteoriteLicence = link(
    METEORITE_FILE.source.licenceUrl,
    escapeHtml(METEORITE_FILE.source.licence)
  );
  const meteoriteRead = escapeHtml(METEORITE_FILE.retrieved);
  sections.push(
    docSection(
      'meteorites',
      L({
        en: 'Meteorites',
        fr: 'Les météorites',
        es: 'Los meteoritos',
        'pt-BR': 'Os meteoritos',
      }),
      `<p>${L({
        en: `An optional layer of the Earth events, off by default. The stones come from ${meteoriteLink}, by ${meteoriteAuthor}, shared under ${meteoriteLicence} and read on ${meteoriteRead}: ${meteoriteAll} entries, up to June 2002. The layer keeps the ${meteoriteFalls} that were seen falling and have a known place and year, plus ${meteoriteFinds} found by chance: the heaviest (one tonne or more) and those from the Moon and Mars. It draws those known at the date of the scene. Our selection (months as numbers, weights in grams, rounded coordinates) is shared under the same licence. Before 1583 the catalogue mixes two calendars, so only the year is shown. The link between a family of stones and its world comes from NASA: certain for the Moon and Mars, probable for Vesta.`,
        fr: `Une couche facultative des événements terrestres, éteinte par défaut. Les pierres viennent de ${meteoriteLink}, par ${meteoriteAuthor}, partagé sous licence ${meteoriteLicence} et lu le ${meteoriteRead} : ${meteoriteAll} fiches, jusqu’en juin 2002. La couche garde les ${meteoriteFalls} qu’on a vues tomber et dont on connaît le lieu et l’année, plus ${meteoriteFinds} trouvées par hasard : les plus lourdes (une tonne ou plus) et celles de la Lune et de Mars. Elle dessine celles qu’on connaissait à la date de la scène. Notre sélection (mois en nombres, poids en grammes, coordonnées arrondies) est partagée sous la même licence. Avant 1583, le catalogue mêle deux calendriers : seule l’année est affichée. Le lien entre une famille de pierres et son monde vient de la NASA : certain pour la Lune et Mars, probable pour Vesta.`,
        es: `Una capa opcional de los eventos terrestres, apagada por defecto. Las piedras proceden de ${meteoriteLink}, de ${meteoriteAuthor}, compartido con licencia ${meteoriteLicence} y leído el ${meteoriteRead}: ${meteoriteAll} fichas, hasta junio de 2002. La capa conserva las ${meteoriteFalls} que se vieron caer y cuyo lugar y año se conocen, más ${meteoriteFinds} encontradas por azar: las más pesadas (una tonelada o más) y las de la Luna y Marte. Dibuja las que se conocían en la fecha de la escena. Nuestra selección (meses en números, pesos en gramos, coordenadas redondeadas) se comparte con la misma licencia. Antes de 1583 el catálogo mezcla dos calendarios: solo se muestra el año. El vínculo entre una familia de piedras y su mundo viene de la NASA: seguro para la Luna y Marte, probable para Vesta.`,
        'pt-BR': `Uma camada opcional dos eventos terrestres, desligada por padrão. As pedras vêm de ${meteoriteLink}, de ${meteoriteAuthor}, compartilhado sob licença ${meteoriteLicence} e lido em ${meteoriteRead}: ${meteoriteAll} fichas, até junho de 2002. A camada guarda as ${meteoriteFalls} que foram vistas caindo e cujo lugar e ano são conhecidos, mais ${meteoriteFinds} encontradas por acaso: as mais pesadas (uma tonelada ou mais) e as da Lua e de Marte. Ela desenha as que eram conhecidas na data da cena. Nossa seleção (meses em números, pesos em gramas, coordenadas arredondadas) é compartilhada sob a mesma licença. Antes de 1583 o catálogo mistura dois calendários: só o ano é mostrado. O vínculo entre uma família de pedras e seu mundo vem da NASA: certo para a Lua e Marte, provável para Vesta.`,
      })}</p>`
    )
  );

  const [stoneAll, stoneBelt, stoneKnown] = [
    STONE_FILE.stones.length,
    STONES_TO_BELT,
    STONE_FILE.known,
  ].map(fireballCount);
  const stoneLink = link(STONE_FILE.source.url, 'Granvik, Brown 2018');
  const stoneLicence = link(
    'https://creativecommons.org/licenses/by/4.0/',
    STONE_FILE.source.licence
  );
  const stoneOther = link('https://arxiv.org/abs/2508.08409', 'Shober 2025');
  const stoneBeltLink = link(STONE_FILE.belt.url, 'NASA/JPL');
  const stoneRead = formatIsoDay(
    STONE_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const [beltFrom, beltTo] = [STONE_FILE.belt.fromAU, STONE_FILE.belt.toAU].map(
    (au) =>
      new Intl.NumberFormat(INTL_LOCALE[locale], {
        minimumFractionDigits: 1,
      }).format(au)
  );
  sections.push(
    docSection(
      'stone-orbits',
      L({
        en: 'Where filmed meteorites came from',
        fr: 'D’où venaient les météorites filmées',
        es: 'De dónde venían los meteoritos filmados',
        'pt-BR': 'De onde vinham os meteoritos filmados',
      }),
      `<p>${L({
        en: `The card of the Earth draws the path that ${stoneAll} stones followed around the Sun before they fell, ${stoneBelt} of which went as far as the asteroid belt. The orbits come from ${stoneLink}, shared under ${stoneLicence} and read on ${stoneRead}: the authors worked them all out again in the same way, from the measurements published for each fall. Another list, ${stoneOther}, counts ${stoneKnown} falls measured like this and confirms each date and country. We checked that every orbit passes where the Earth was at the time of the fall, which a wrongly copied number would not do. The line is the path before the Earth pulled on the stone; the stone itself is not drawn. The belt is the one defined by ${stoneBeltLink}: average distances of ${beltFrom} to ${beltTo} AU.`,
        fr: `La fiche de la Terre dessine le chemin que ${stoneAll} pierres suivaient autour du Soleil avant de tomber ; ${stoneBelt} allaient jusqu’à la ceinture d’astéroïdes. Les orbites viennent de ${stoneLink}, partagé sous licence ${stoneLicence} et lu le ${stoneRead} : les auteurs les ont toutes recalculées de la même façon, à partir des mesures publiées pour chaque chute. Une autre liste, ${stoneOther}, compte ${stoneKnown} chutes ainsi mesurées et confirme chaque date et chaque pays. Nous avons vérifié que chaque orbite passe là où se trouvait la Terre au moment de la chute, ce qu’un nombre mal recopié ne ferait pas. Le trait est le chemin d’avant l’attraction de la Terre ; la pierre elle-même n’est pas dessinée. La ceinture est celle que définit ${stoneBeltLink} : des distances moyennes de ${beltFrom} à ${beltTo} UA.`,
        es: `La ficha de la Tierra dibuja el camino que ${stoneAll} piedras seguían alrededor del Sol antes de caer; ${stoneBelt} llegaban hasta el cinturón de asteroides. Las órbitas proceden de ${stoneLink}, compartido con licencia ${stoneLicence} y leído el ${stoneRead}: los autores las recalcularon todas del mismo modo, a partir de las medidas publicadas de cada caída. Otra lista, ${stoneOther}, cuenta ${stoneKnown} caídas medidas así y confirma cada fecha y cada país. Comprobamos que cada órbita pasa por donde estaba la Tierra en el momento de la caída, cosa que un número mal copiado no haría. La línea es el camino anterior a la atracción de la Tierra; la piedra en sí no se dibuja. El cinturón es el que define ${stoneBeltLink}: distancias medias de ${beltFrom} a ${beltTo} UA.`,
        'pt-BR': `A ficha da Terra desenha o caminho que ${stoneAll} pedras seguiam ao redor do Sol antes de cair; ${stoneBelt} iam até o cinturão de asteroides. As órbitas vêm de ${stoneLink}, compartilhado sob licença ${stoneLicence} e lido em ${stoneRead}: os autores as recalcularam todas da mesma maneira, a partir das medidas publicadas de cada queda. Outra lista, ${stoneOther}, conta ${stoneKnown} quedas medidas assim e confirma cada data e cada país. Verificamos que cada órbita passa onde a Terra estava no momento da queda, o que um número mal copiado não faria. A linha é o caminho anterior à atração da Terra; a pedra em si não é desenhada. O cinturão é o definido por ${stoneBeltLink}: distâncias médias de ${beltFrom} a ${beltTo} UA.`,
      })}</p>`
    )
  );

  const skyDaysCount = fireballCount(MARS_SKY_DAYS);
  const skyRead = formatIsoDay(MARS_SKY_FILE.asOf, locale, INTL_LOCALE[locale]);
  const pancam = link(MARS_SKY_FILE.sources.mer, 'Pancam (NASA PDS)');
  const mastcam = link(MARS_SKY_FILE.sources.msl, 'Mastcam (Lemmon, 2024)');
  const ccBy = link(
    'https://creativecommons.org/licenses/by/4.0/',
    'CC BY 4.0'
  );
  const team = link(MARS_SKY_FILE.sources.energy, 'The Planetary Society');
  sections.push(
    docSection(
      'mars-sky',
      L({
        en: 'The dust above three Mars rovers',
        fr: 'La poussière au-dessus de trois rovers de Mars',
        es: 'El polvo sobre tres róveres de Marte',
        'pt-BR': 'A poeira acima de três rovers de Marte',
      }),
      `<p>${L({
        en: `Spirit, Opportunity and Curiosity photographed the Sun to measure how thick the air was. Galaxy keeps one value per Martian day, the median of that day, for ${skyDaysCount} days: ${pancam}, public domain, and ${mastcam}, ${ccBy}, read on ${skyRead}. The share of direct sunlight follows from the measurement. The darkness of the sky in the drawing is calculated with a model, and checked against photons drawn at random.`,
        fr: `Spirit, Opportunity et Curiosity ont photographié le Soleil pour mesurer l’épaisseur de l’air. Galaxy garde une valeur par jour martien, la médiane du jour, pour ${skyDaysCount} jours : ${pancam}, domaine public, et ${mastcam}, ${ccBy}, lus le ${skyRead}. La part de Soleil direct se déduit de la mesure. L’obscurité du ciel dans le dessin est calculée par un modèle, comparé à des photons tirés au hasard.`,
        es: `Spirit, Opportunity y Curiosity fotografiaron el Sol para medir el espesor del aire. Galaxy guarda un valor por día marciano, la mediana del día, para ${skyDaysCount} días: ${pancam}, dominio público, y ${mastcam}, ${ccBy}, leídos el ${skyRead}. La parte de Sol directo se deduce de la medición. La oscuridad del cielo en el dibujo se calcula con un modelo, comparado con fotones lanzados al azar.`,
        'pt-BR': `Spirit, Opportunity e Curiosity fotografaram o Sol para medir a espessura do ar. O Galaxy guarda um valor por dia marciano, a mediana do dia, para ${skyDaysCount} dias: ${pancam}, domínio público, e ${mastcam}, ${ccBy}, lidos em ${skyRead}. A parte de Sol direto decorre da medição. A escuridão do céu no desenho é calculada por um modelo, comparado a fótons sorteados ao acaso.`,
      })}</p><p>${L({
        en: `Opportunity’s archive stops on June 5, 2018. The record thickness of 10.8, five days later, and the energy of its panels are the figures its team gave to ${team}.`,
        fr: `L’archive d’Opportunity s’arrête au 5 juin 2018. L’épaisseur record de 10,8, cinq jours plus tard, et l’énergie de ses panneaux sont les nombres que son équipe a donnés à ${team}.`,
        es: `El archivo de Opportunity termina el 5 de junio de 2018. El espesor récord de 10,8, cinco días después, y la energía de sus paneles son las cifras que su equipo dio a ${team}.`,
        'pt-BR': `O arquivo do Opportunity termina em 5 de junho de 2018. A espessura recorde de 10,8, cinco dias depois, e a energia dos seus painéis são os números que a equipe deu a ${team}.`,
      })}</p>`
    )
  );
  const volcanoCount = fireballCount(IO_VOLCANO_FILE.sources.length);
  const { source: volcanoSource, electricity } = IO_VOLCANO_FILE;
  const volcanoLink = link(volcanoSource.url, volcanoSource.title);
  const volcanoLicence = link(volcanoSource.licenceUrl, volcanoSource.licence);
  const emberLink = link(electricity.url, electricity.publisher);
  const emberDemand = fireballCount(electricity.terawattHours);
  const volcanoRead = formatIsoDay(
    IO_VOLCANO_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  sections.push(
    docSection(
      'io-volcanoes',
      L({
        en: 'The active volcanoes of Io',
        fr: 'Les volcans actifs de Io',
        es: 'Los volcanes activos de Ío',
        'pt-BR': 'Os vulcões ativos de Io',
      }),
      `<p>${L({
        en: `The ${volcanoCount} heat sources come from ${volcanoLink} (${volcanoSource.authors}), ${volcanoLicence}, read on ${volcanoRead}. The article counts longitudes westward, Galaxy eastward. To be sure we read the table correctly, we added up the powers by band of longitude and latitude and found the sums printed in the article; named volcanoes were also compared with the places of the same name in the registry of the International Astronomical Union.`,
        fr: `Les ${volcanoCount} sources de chaleur viennent de ${volcanoLink} (${volcanoSource.authors}), ${volcanoLicence}, lu le ${volcanoRead}. L’article compte les longitudes vers l’ouest, Galaxy vers l’est. Pour être sûrs d’avoir bien lu la table, nous avons additionné les puissances par bande de longitude et de latitude et retrouvé les sommes imprimées dans l’article ; les volcans nommés ont aussi été comparés aux lieux du même nom dans le registre de l’Union astronomique internationale.`,
        es: `Las ${volcanoCount} fuentes de calor proceden de ${volcanoLink} (${volcanoSource.authors}), ${volcanoLicence}, leído el ${volcanoRead}. El artículo cuenta las longitudes hacia el oeste, Galaxy hacia el este. Para asegurarnos de haber leído bien la tabla, sumamos las potencias por banda de longitud y de latitud y encontramos las sumas impresas en el artículo; los volcanes con nombre también se compararon con los lugares del mismo nombre en el registro de la Unión Astronómica Internacional.`,
        'pt-BR': `As ${volcanoCount} fontes de calor vêm de ${volcanoLink} (${volcanoSource.authors}), ${volcanoLicence}, lido em ${volcanoRead}. O artigo conta as longitudes para oeste, o Galaxy para leste. Para ter certeza de que lemos a tabela corretamente, somamos as potências por faixa de longitude e de latitude e encontramos as somas impressas no artigo; os vulcões com nome também foram comparados aos lugares de mesmo nome no registro da União Astronômica Internacional.`,
      })}</p><p>${L({
        en: `The comparison with the electricity of the world uses the demand of ${electricity.year}, ${emberDemand} terawatt-hours, published by ${emberLink} (CC BY 4.0), spread evenly over the year.`,
        fr: `La comparaison avec l’électricité du monde prend la demande de ${electricity.year}, ${emberDemand} térawattheures, publiée par ${emberLink} (CC BY 4.0), répartie également sur l’année.`,
        es: `La comparación con la electricidad del mundo toma la demanda de ${electricity.year}, ${emberDemand} teravatios hora, publicada por ${emberLink} (CC BY 4.0), repartida por igual durante el año.`,
        'pt-BR': `A comparação com a eletricidade do mundo usa a demanda de ${electricity.year}, ${emberDemand} terawatts-hora, publicada pela ${emberLink} (CC BY 4.0), distribuída igualmente ao longo do ano.`,
      })}</p>`
    )
  );

  const { counts: flashCounts, sources: flashSources } = MOON_FLASH_FILE;
  const flashNasa = link(flashSources.nasa.url, flashSources.nasa.title);
  const flashAthens = link(flashSources.athens.url, flashSources.athens.title);
  const flashLicence = link(
    flashSources.athens.licenceUrl!,
    flashSources.athens.licence!
  );
  const flashRead = formatIsoDay(
    MOON_FLASH_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const flashPhotos = MOON_FLASH_FILE.craters
    .map(({ url }, i) => link(url, `LROC ${i + 1}`))
    .join(', ');
  sections.push(
    docSection(
      'moon-flashes',
      L({
        en: 'The impact flashes on the Moon',
        fr: 'Les éclairs d’impact sur la Lune',
        es: 'Los destellos de impacto en la Luna',
        'pt-BR': 'Os clarões de impacto na Lua',
      }),
      `<p>${L({
        en: `Two lists, read on ${flashRead}. ${flashNasa}, by NASA: ${flashCounts.nasa} flashes from 2005 to 2020. ${flashCounts.unplaced} have no place, and ${flashCounts.setAside} are left out: in four the printed place contradicts the crater named beside it, and one may have been a satellite. ${flashAthens}, by the Athens observatory (${flashSources.athens.publisher}), ${flashLicence}: ${flashCounts.athens} confirmed flashes, with the mass of the stone and the width of the hole, each between two bounds.`,
        fr: `Deux listes, lues le ${flashRead}. ${flashNasa}, de la NASA : ${flashCounts.nasa} éclairs de 2005 à 2020. ${flashCounts.unplaced} n’ont pas de place, et ${flashCounts.setAside} sont laissés de côté : pour quatre, la place imprimée contredit le cratère nommé à côté, et un était peut-être un satellite. ${flashAthens}, de l’observatoire d’Athènes (${flashSources.athens.publisher}), ${flashLicence} : ${flashCounts.athens} éclairs confirmés, avec la masse du caillou et la largeur du trou, chacune entre deux bornes.`,
        es: `Dos listas, leídas el ${flashRead}. ${flashNasa}, de la NASA: ${flashCounts.nasa} destellos de 2005 a 2020. ${flashCounts.unplaced} no tienen lugar, y ${flashCounts.setAside} se dejan fuera: en cuatro, el lugar impreso contradice el cráter nombrado al lado, y uno quizá fue un satélite. ${flashAthens}, del observatorio de Atenas (${flashSources.athens.publisher}), ${flashLicence}: ${flashCounts.athens} destellos confirmados, con la masa de la piedra y el ancho del agujero, cada uno entre dos límites.`,
        'pt-BR': `Duas listas, lidas em ${flashRead}. ${flashNasa}, da NASA: ${flashCounts.nasa} clarões de 2005 a 2020. ${flashCounts.unplaced} não têm lugar, e ${flashCounts.setAside} ficam de fora: em quatro, o lugar impresso contradiz a cratera citada ao lado, e um talvez tenha sido um satélite. ${flashAthens}, do observatório de Atenas (${flashSources.athens.publisher}), ${flashLicence}: ${flashCounts.athens} clarões confirmados, com a massa da pedra e a largura do buraco, cada uma entre dois limites.`,
      })}</p><p>${L({
        en: `The new craters, their widths and their photographs come from the camera of the LRO probe: ${flashPhotos}.`,
        fr: `Les cratères neufs, leur largeur et leurs photos viennent de l’appareil photo de la sonde LRO : ${flashPhotos}.`,
        es: `Los cráteres nuevos, su ancho y sus fotos proceden de la cámara de la sonda LRO: ${flashPhotos}.`,
        'pt-BR': `As crateras novas, sua largura e suas fotos vêm da câmera da sonda LRO: ${flashPhotos}.`,
      })}</p>`
    )
  );
  const ancientRead = formatIsoDay(
    ANCIENT_EARTH.readOn,
    locale,
    INTL_LOCALE[locale]
  );
  const ancientCount = ANCIENT_EARTH.periods.length;
  const ancientOldest = (ancientCount - 1) * ANCIENT_EARTH.step;
  const ancientRelief = link(
    'https://doi.org/10.5281/zenodo.5460860',
    'Scotese & Wright 2018, PALEOMAP Paleodigital Elevation Models'
  );
  const ancientModel = link(
    'https://doi.org/10.5281/zenodo.10596610',
    'PALEOMAP PaleoAtlas for GPlates'
  );
  const ancientLicence = link(
    'https://creativecommons.org/licenses/by/4.0/',
    'CC BY 4.0'
  );
  const gplates = link('https://gwsdoc.gplates.org/', 'GPlates Web Service');
  const plateModel = link(
    'https://doi.org/10.1029/2001GC000252',
    'Bird 2003, PB2002'
  );
  const plateFile = link(
    'https://github.com/fraxen/tectonicplates',
    'Hugo Ahlenius, Nordpil, Peter Bird'
  );
  const odcBy = link(
    'https://opendatacommons.org/licenses/by/1-0/',
    'Open Data Commons Attribution License'
  );
  sections.push(
    docSection(
      'ancient-earth',
      L({
        en: 'The Earth of long ago, and its plates',
        fr: 'La Terre d’autrefois, et ses plaques',
        es: 'La Tierra de antaño, y sus placas',
        'pt-BR': 'A Terra de antigamente, e suas placas',
      }),
      `<p>${L({
        en: `The ${ancientCount} maps, one every ${ANCIENT_EARTH.step} million years over ${ancientOldest} million years, come from ${ancientRelief}, ${ancientLicence}, read on ${ancientRead}. They give the height of the ground and the depth of the seas, rebuilt from the rocks. Galaxy chose the colours and the shading, and measured on them the share of the globe above water.`,
        fr: `Les ${ancientCount} cartes, une tous les ${ANCIENT_EARTH.step} millions d’années sur ${ancientOldest} millions d’années, viennent de ${ancientRelief}, ${ancientLicence}, lu le ${ancientRead}. Elles donnent la hauteur du sol et la profondeur des mers, reconstituées d’après les roches. Galaxy a choisi les teintes et l’ombrage, et y a mesuré la part du globe hors de l’eau.`,
        es: `Los ${ancientCount} mapas, uno cada ${ANCIENT_EARTH.step} millones de años durante ${ancientOldest} millones de años, proceden de ${ancientRelief}, ${ancientLicence}, leído el ${ancientRead}. Dan la altura del suelo y la profundidad de los mares, reconstruidas a partir de las rocas. Galaxy eligió los colores y el sombreado, y midió en ellos la parte del globo fuera del agua.`,
        'pt-BR': `Os ${ancientCount} mapas, um a cada ${ANCIENT_EARTH.step} milhões de anos ao longo de ${ancientOldest} milhões de anos, vêm de ${ancientRelief}, ${ancientLicence}, lido em ${ancientRead}. Eles dão a altura do solo e a profundidade dos mares, reconstituídas a partir das rochas. O Galaxy escolheu as cores e o sombreado, e mediu neles a parte do globo fora da água.`,
      })}</p><p>${L({
        en: `The places of the ${ANCIENT_EARTH.cities.length} cities and of the named lands are computed by Galaxy with the plate model of the same atlas, ${ancientModel}, ${ancientLicence}. ${ANCIENT_EARTH.witnesses.length} of them were compared with the public ${gplates}: they agree to a tenth of a degree.`,
        fr: `La place des ${ANCIENT_EARTH.cities.length} villes et des terres nommées est calculée par Galaxy avec le modèle de plaques du même atlas, ${ancientModel}, ${ancientLicence}. ${ANCIENT_EARTH.witnesses.length} d’entre elles ont été comparées au service public ${gplates} : l’accord est d’un dixième de degré.`,
        es: `El lugar de las ${ANCIENT_EARTH.cities.length} ciudades y de las tierras nombradas lo calcula Galaxy con el modelo de placas del mismo atlas, ${ancientModel}, ${ancientLicence}. ${ANCIENT_EARTH.witnesses.length} de ellos se compararon con el servicio público ${gplates}: coinciden a una décima de grado.`,
        'pt-BR': `O lugar das ${ANCIENT_EARTH.cities.length} cidades e das terras nomeadas é calculado pelo Galaxy com o modelo de placas do mesmo atlas, ${ancientModel}, ${ancientLicence}. ${ANCIENT_EARTH.witnesses.length} deles foram comparados com o serviço público ${gplates}: eles concordam a um décimo de grau.`,
      })}</p><p>${L({
        en: `The edges of today’s plates and their speeds: ${plateModel}, in the version of ${plateFile}, ${odcBy}.`,
        fr: `Les bords des plaques d’aujourd’hui et leurs vitesses : ${plateModel}, dans la version de ${plateFile}, ${odcBy}.`,
        es: `Los bordes de las placas de hoy y sus velocidades: ${plateModel}, en la versión de ${plateFile}, ${odcBy}.`,
        'pt-BR': `As bordas das placas de hoje e suas velocidades: ${plateModel}, na versão de ${plateFile}, ${odcBy}.`,
      })}</p>`
    )
  );
  const transitRead = formatIsoDay(TRANSITS_READ, locale, INTL_LOCALE[locale]);
  const transitJpl = link(
    'https://ssd.jpl.nasa.gov/horizons/',
    'JPL Horizons (NASA)'
  );
  const transitNasa = `${link(NASA_TRANSITS.venus, 'NASA 1')}, ${link(NASA_TRANSITS.mercury, 'NASA 2')}`;
  const transitOld = Object.values(SOURCES_1769)
    .map(({ url, by }) => link(url, by))
    .join(', ');
  const transitCount = (planet: TransitPlanet): number =>
    SUN_TRANSITS.filter((item) => item.planet === planet).length;
  const [transitVenus, transitMercury, transitEarth] = (
    ['venus', 'mercury', 'earth'] as const
  ).map(transitCount);
  sections.push(
    docSection(
      'sun-transits',
      L({
        en: 'In front of the Sun',
        fr: 'Devant le Soleil',
        es: 'Delante del Sol',
        'pt-BR': 'Na frente do Sol',
      }),
      `<p>${L({
        en: `Galaxy calculates ${transitVenus} crossings of Venus, ${transitMercury} of Mercury and ${transitEarth} of the Earth seen from Mars, from 1600 to 2200. The positions of the planets are those of ${transitJpl}, asked on ${transitRead}. The times match the lists of Fred Espenak (${transitNasa}) to within two minutes up to 2060; after that, the future rotation of the Earth is uncertain by several minutes.`,
        fr: `Galaxy calcule ${transitVenus} passages de Vénus, ${transitMercury} de Mercure et ${transitEarth} de la Terre vue de Mars, de 1600 à 2200. La place des planètes est celle de ${transitJpl}, demandée le ${transitRead}. Les heures retrouvent les listes de Fred Espenak (${transitNasa}) à moins de deux minutes près jusqu’en 2060 ; après, la rotation future de la Terre est incertaine de plusieurs minutes.`,
        es: `Galaxy calcula ${transitVenus} pasos de Venus, ${transitMercury} de Mercurio y ${transitEarth} de la Tierra vista desde Marte, de 1600 a 2200. La posición de los planetas es la de ${transitJpl}, pedida el ${transitRead}. Las horas coinciden con las listas de Fred Espenak (${transitNasa}) con menos de dos minutos de diferencia hasta 2060; después, la rotación futura de la Tierra es incierta en varios minutos.`,
        'pt-BR': `O Galaxy calcula ${transitVenus} passagens de Vênus, ${transitMercury} de Mercúrio e ${transitEarth} da Terra vista de Marte, de 1600 a 2200. A posição dos planetas é a do ${transitJpl}, pedida em ${transitRead}. As horas coincidem com as listas de Fred Espenak (${transitNasa}) com menos de dois minutos de diferença até 2060; depois, a rotação futura da Terra é incerta em vários minutos.`,
      })}</p><p>${L({
        en: `The durations measured in 1769 in Tahiti and in Norway are those published by the observers, quoted from ${transitOld}.`,
        fr: `Les durées mesurées en 1769 à Tahiti et en Norvège sont celles que les observateurs ont publiées, citées d’après ${transitOld}.`,
        es: `Las duraciones medidas en 1769 en Tahití y en Noruega son las que publicaron los observadores, citadas según ${transitOld}.`,
        'pt-BR': `As durações medidas em 1769 no Taiti e na Noruega são as que os observadores publicaram, citadas de ${transitOld}.`,
      })}</p>`
    )
  );
  const { source: waveSource, pages: wavePages } = TSUNAMI_FILE;
  const waveCount = TSUNAMI_FILE.tsunamis.length.toLocaleString(
    INTL_LOCALE[locale]
  );
  const waveTold = TSUNAMI_FILE.told.length.toLocaleString(INTL_LOCALE[locale]);
  const waveQuakes = TSUNAMI_FILE.quakes.length.toLocaleString(
    INTL_LOCALE[locale]
  );
  const waveRead = formatIsoDay(
    TSUNAMI_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const waveBase = link(
    waveSource.tsunamis,
    'NOAA NCEI/WDS, Global Historical Tsunami Database'
  );
  const quakeBase = link(
    waveSource.quakes,
    'Global Significant Earthquake Database'
  );
  const waveDepths = link(waveSource.depths, 'ETOPO1');
  const waveFacts = `${link(wavePages.speed, 'tsunami.gov')}, ${link(wavePages.sumatra, 'USGS 1')}, ${link(wavePages.tonga, 'USGS 2')}, ${link(wavePages.alaska, 'USGS 3')}`;
  const waveToll = link(wavePages.sanFrancisco, 'USGS');
  sections.push(
    docSection(
      'tsunamis',
      L({
        en: 'Tsunamis and great earthquakes',
        fr: 'Les tsunamis et les grands séismes',
        es: 'Los tsunamis y los grandes terremotos',
        'pt-BR': 'Os tsunamis e os grandes terremotos',
      }),
      `<p>${L({
        en: `The ${waveCount} tsunamis, the height of the water on the coasts and the measured hours come from ${waveBase}, the ${waveQuakes} earthquakes from ${quakeBase}, read on ${waveRead}. Doubtful rows are left out. For San Francisco in 1906, the toll is the one given today by the ${waveToll}.`,
        fr: `Les ${waveCount} tsunamis, la hauteur de l’eau sur les côtes et les heures relevées viennent de ${waveBase}, les ${waveQuakes} séismes de ${quakeBase}, lus le ${waveRead}. Les lignes douteuses sont laissées de côté. Pour San Francisco en 1906, le nombre de morts est celui que donne aujourd’hui l’${waveToll}.`,
        es: `Los ${waveCount} tsunamis, la altura del agua en las costas y las horas medidas proceden de ${waveBase}, y los ${waveQuakes} terremotos de ${quakeBase}, leídos el ${waveRead}. Las líneas dudosas se dejan fuera. Para San Francisco en 1906, el número de muertos es el que da hoy el ${waveToll}.`,
        'pt-BR': `Os ${waveCount} tsunamis, a altura da água nas costas e as horas medidas vêm de ${waveBase}, e os ${waveQuakes} terremotos de ${quakeBase}, lidos em ${waveRead}. As linhas duvidosas ficam de fora. Para San Francisco em 1906, o número de mortos é o que o ${waveToll} dá hoje.`,
      })}</p><p>${L({
        en: `For the ${waveTold} tsunamis told one by one, Galaxy calculates the path of the wave from the depth of the sea alone (${waveDepths}), then compares it with the tide gauges; the card of the Earth gives the difference. A measured hour always wins over a calculated one. Other facts: ${waveFacts}.`,
        fr: `Pour les ${waveTold} tsunamis racontés un par un, Galaxy calcule la route de la vague avec la seule profondeur de la mer (${waveDepths}), puis la compare aux marégraphes ; la fiche de la Terre donne l’écart. Une heure relevée passe toujours avant une heure calculée. Autres faits : ${waveFacts}.`,
        es: `Para los ${waveTold} tsunamis contados uno a uno, Galaxy calcula el camino de la ola solo con la profundidad del mar (${waveDepths}) y luego lo compara con los mareógrafos; la ficha de la Tierra da la diferencia. Una hora medida siempre va antes que una calculada. Otros datos: ${waveFacts}.`,
        'pt-BR': `Para os ${waveTold} tsunamis contados um a um, o Galaxy calcula o caminho da onda só com a profundidade do mar (${waveDepths}) e depois o compara com os marégrafos; a ficha da Terra dá a diferença. Uma hora medida sempre vem antes de uma calculada. Outros fatos: ${waveFacts}.`,
      })}</p>`
    )
  );
  const [launchRead, launchLast] = [
    LAUNCH_FILE.retrieved,
    LAUNCH_FILE.last,
  ].map((day) => formatIsoDay(day, locale, INTL_LOCALE[locale]));
  const [launchTotal, launchFailed, launchSites] = [
    LAUNCH_FILE.total,
    LAUNCH_FILE.failed,
    LAUNCH_FILE.sites.length,
  ].map((count) => count.toLocaleString(INTL_LOCALE[locale]));
  const launchCatalogue = link(
    LAUNCH_FILE.source,
    'GCAT (J. McDowell, planet4589.org/space/gcat)'
  );
  const launchPages = [
    link(LAUNCH_FILE.pages.south, 'The Planetary Society'),
    link(LAUNCH_FILE.pages.platform, 'ASI'),
  ] as const;
  sections.push(
    docSection(
      'launches',
      L({
        en: 'Where rockets leave from',
        fr: 'D’où partent les fusées',
        es: 'De dónde salen los cohetes',
        'pt-BR': 'De onde partem os foguetes',
      }),
      `<p>${L({
        en: `Every launch meant for orbit or deep space since ${LAUNCH_FILE.firstYear}, from the catalogue ${launchCatalogue}, CC BY, in its edition of ${launchRead}: ${launchTotal} launches up to ${launchLast}, ${launchFailed} of them failed, from ${launchSites} places. Galaxy groups the successive names of one place, and puts it at the middle of the launch pads used. A rocket that blew up before leaving the ground is not counted. The speed of the ground is computed from the latitude. The way south from Vandenberg is described by ${launchPages[0]}, the platforms off Kenya by ${launchPages[1]}.`,
        fr: `Tous les départs vers une orbite ou vers l’espace lointain depuis ${LAUNCH_FILE.firstYear}, dans le catalogue ${launchCatalogue}, CC BY, édition du ${launchRead} : ${launchTotal} lancements jusqu’au ${launchLast}, dont ${launchFailed} ratés, depuis ${launchSites} endroits. Galaxy réunit les noms successifs d’un même endroit, et le place au milieu des pas de tir utilisés. Une fusée qui a explosé avant de quitter le sol n’est pas comptée. La vitesse du sol est calculée d’après la latitude. Le départ vers le sud depuis Vandenberg est décrit par ${launchPages[0]}, les plateformes au large du Kenya par l’${launchPages[1]}.`,
        es: `Todos los lanzamientos hacia una órbita o hacia el espacio lejano desde ${LAUNCH_FILE.firstYear}, en el catálogo ${launchCatalogue}, CC BY, edición del ${launchRead}: ${launchTotal} lanzamientos hasta el ${launchLast}, ${launchFailed} de ellos fallidos, desde ${launchSites} lugares. Galaxy reúne los nombres sucesivos de un mismo lugar y lo sitúa en el centro de las plataformas usadas. No se cuenta un cohete que explotó antes de dejar el suelo. La velocidad del suelo se calcula según la latitud. La salida hacia el sur desde Vandenberg la describe ${launchPages[0]}; las plataformas frente a Kenia, la ${launchPages[1]}.`,
        'pt-BR': `Todos os lançamentos rumo a uma órbita ou ao espaço distante desde ${LAUNCH_FILE.firstYear}, no catálogo ${launchCatalogue}, CC BY, edição de ${launchRead}: ${launchTotal} lançamentos até ${launchLast}, dos quais ${launchFailed} falharam, a partir de ${launchSites} lugares. O Galaxy reúne os nomes sucessivos de um mesmo lugar e o coloca no meio das plataformas usadas. Um foguete que explodiu antes de sair do chão não é contado. A velocidade do solo é calculada pela latitude. A partida para o sul a partir de Vandenberg é descrita pela ${launchPages[0]}; as plataformas diante do Quênia, pela ${launchPages[1]}.`,
      })}</p>`
    )
  );
  const beltRead = formatIsoDay(
    BELT_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const beltCount = BELT_FILE.objects.toLocaleString(INTL_LOCALE[locale]);
  const [gapsFrom, gapsTo] = beltYears(BELT_FILE);
  const beltSpan = BELT_FILE.rangeAu.map((au) =>
    au.toLocaleString(INTL_LOCALE[locale])
  );
  const beltData = link(BELT_FILE.source, 'JPL Small-Body Database');
  const beltJpl = link(BELT_FILE.pages['gaps']!, 'JPL');
  const beltNasa = link(BELT_FILE.pages['mass']!, 'NASA');
  const beltDawn = link(BELT_FILE.pages['empty']!, 'NASA, Dawn');
  const beltMore = `${link(BELT_FILE.pages['kirkwood']!, 'Kirkwood gap')}, ${link(BELT_FILE.pages['hildas']!, 'Hilda asteroid')}, ${link(BELT_FILE.pages['trojans']!, 'Jupiter trojan')}`;
  sections.push(
    docSection(
      'belt-gaps',
      L({
        en: 'The asteroid belt and its gaps',
        fr: 'La ceinture d’astéroïdes et ses trous',
        es: 'El cinturón de asteroides y sus huecos',
        'pt-BR': 'O cinturão de asteroides e suas lacunas',
      }),
      `<p>${L({
        en: `The orbits of ${beltCount} asteroids, all those of magnitude ${BELT_FILE.faintest} or brighter between ${beltSpan[0]} and ${beltSpan[1]} times the distance from the Earth to the Sun: ${beltData}, read on ${beltRead}. Each one is a simple ellipse, the one it followed on a single day; Jupiter slowly bends it. Compared with nine paths computed by JPL Horizons, the places drawn are good to ${BELT_FILE.driftDeg} degrees from ${gapsFrom} to ${gapsTo}; Galaxy draws nothing outside those years. The cause of the gaps comes from ${beltJpl}, the total mass and the role of the young Jupiter from ${beltNasa}, the distance between asteroids from ${beltDawn}, the names and the dates from Wikipedia (${beltMore}).`,
        fr: `Les orbites de ${beltCount} astéroïdes, tous ceux de magnitude ${BELT_FILE.faintest} ou plus brillants entre ${beltSpan[0]} et ${beltSpan[1]} fois la distance de la Terre au Soleil : ${beltData}, lu le ${beltRead}. Chacune est une ellipse simple, celle d’un seul jour ; Jupiter la déforme peu à peu. Comparées à neuf trajectoires calculées par JPL Horizons, les places dessinées sont justes à ${BELT_FILE.driftDeg} degrés près de ${gapsFrom} à ${gapsTo} ; hors de ces années, Galaxy ne dessine rien. La cause des vides vient du ${beltJpl}, la masse totale et le rôle de Jupiter jeune de la ${beltNasa}, la distance entre astéroïdes de la ${beltDawn}, les noms et les dates de Wikipédia (${beltMore}).`,
        es: `Las órbitas de ${beltCount} asteroides, todos los de magnitud ${BELT_FILE.faintest} o más brillantes entre ${beltSpan[0]} y ${beltSpan[1]} veces la distancia de la Tierra al Sol: ${beltData}, leído el ${beltRead}. Cada una es una elipse simple, la de un solo día; Júpiter la deforma poco a poco. Comparados con nueve trayectorias calculadas por JPL Horizons, los lugares dibujados son correctos con un margen de ${BELT_FILE.driftDeg} grados de ${gapsFrom} a ${gapsTo}; fuera de esos años, Galaxy no dibuja nada. La causa de los huecos viene del ${beltJpl}, la masa total y el papel del joven Júpiter de la ${beltNasa}, la distancia entre asteroides de la ${beltDawn}, los nombres y las fechas de Wikipedia (${beltMore}).`,
        'pt-BR': `As órbitas de ${beltCount} asteroides, todos os de magnitude ${BELT_FILE.faintest} ou mais brilhantes entre ${beltSpan[0]} e ${beltSpan[1]} vezes a distância da Terra ao Sol: ${beltData}, lido em ${beltRead}. Cada uma é uma elipse simples, a de um único dia; Júpiter a deforma pouco a pouco. Comparados com nove trajetórias calculadas pelo JPL Horizons, os lugares desenhados são corretos com margem de ${BELT_FILE.driftDeg} graus de ${gapsFrom} a ${gapsTo}; fora desses anos, o Galaxy não desenha nada. A causa das lacunas vem do ${beltJpl}, a massa total e o papel do jovem Júpiter da ${beltNasa}, a distância entre asteroides da ${beltDawn}, os nomes e as datas da Wikipedia (${beltMore}).`,
      })}</p>`
    )
  );
  const forestRead = formatIsoDay(
    FOREST_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const forestMap = link(
    FOREST_FILE.source,
    'Global drivers of forest loss at 1 km resolution'
  );
  const forestPaper = link(
    FOREST_FILE.paper,
    'Sims et al. 2025, Environmental Research Letters'
  );
  const forestTable = link(FOREST_FILE.table, 'Our World in Data');
  const forestWri = link(
    FOREST_FILE.pages['causes']!,
    'World Resources Institute'
  );
  sections.push(
    docSection(
      'forest-loss',
      L({
        en: 'Vanishing forests, and why',
        fr: 'Les forêts qui disparaissent, et pourquoi',
        es: 'Los bosques que desaparecen, y por qué',
        'pt-BR': 'As florestas que desaparecem, e por quê',
      }),
      `<p>${L({
        en: `The main cause of the trees lost from ${FOREST_FILE.first} to ${FOREST_FILE.mapLast}, square kilometer by square kilometer: ${forestMap}, World Resources Institute and Google DeepMind, CC BY 4.0 (${forestPaper}), read on ${forestRead}. Galaxy groups these squares five by five, or eight by eight on a phone, and keeps the most common cause. A computer names the cause, after training on places that people checked by eye: it can be wrong in one spot and right for a region. The areas lost by each country, year by year until ${FOREST_FILE.last}, come from ${forestTable}, based on Global Forest Watch, CC BY 4.0. The sentences about places come from the ${forestWri}. Lost trees are not always a lost forest: after logging, a fire or a small field later abandoned, trees can grow back, and this regrowth is not counted.`,
        fr: `La cause principale des arbres perdus de ${FOREST_FILE.first} à ${FOREST_FILE.mapLast}, kilomètre carré par kilomètre carré : ${forestMap}, World Resources Institute et Google DeepMind, CC BY 4.0 (${forestPaper}), lu le ${forestRead}. Galaxy regroupe ces carrés cinq par cinq, ou huit par huit sur un téléphone, et garde la cause la plus fréquente. C’est un ordinateur qui nomme la cause, entraîné sur des endroits vérifiés à l’œil : il peut se tromper en un point et avoir raison pour une région. Les surfaces perdues par chaque pays, année par année jusqu’en ${FOREST_FILE.last}, viennent d’${forestTable}, d’après Global Forest Watch, CC BY 4.0. Ce qui est dit des endroits vient du ${forestWri}. Des arbres perdus ne sont pas toujours une forêt perdue : après une coupe, un feu ou un petit champ abandonné, les arbres peuvent repousser, et cette repousse n’est pas comptée.`,
        es: `La causa principal de los árboles perdidos de ${FOREST_FILE.first} a ${FOREST_FILE.mapLast}, kilómetro cuadrado a kilómetro cuadrado: ${forestMap}, World Resources Institute y Google DeepMind, CC BY 4.0 (${forestPaper}), leído el ${forestRead}. Galaxy agrupa esos cuadrados de cinco en cinco, o de ocho en ocho en un teléfono, y conserva la causa más frecuente. Una computadora nombra la causa, entrenada con lugares revisados a simple vista: puede equivocarse en un punto y acertar en una región. Las superficies perdidas por cada país, año tras año hasta ${FOREST_FILE.last}, vienen de ${forestTable}, según Global Forest Watch, CC BY 4.0. Lo que se dice de los lugares viene del ${forestWri}. Perder árboles no siempre es perder un bosque: después de una tala, un incendio o un campo pequeño abandonado, los árboles pueden volver a crecer, y eso no se cuenta.`,
        'pt-BR': `A causa principal das árvores perdidas de ${FOREST_FILE.first} a ${FOREST_FILE.mapLast}, quilômetro quadrado a quilômetro quadrado: ${forestMap}, World Resources Institute e Google DeepMind, CC BY 4.0 (${forestPaper}), lido em ${forestRead}. O Galaxy agrupa esses quadrados de cinco em cinco, ou de oito em oito em um telefone, e guarda a causa mais frequente. Um computador nomeia a causa, treinado com lugares verificados a olho: ele pode errar em um ponto e acertar em uma região. As áreas perdidas por cada país, ano após ano até ${FOREST_FILE.last}, vêm de ${forestTable}, com base no Global Forest Watch, CC BY 4.0. O que se diz dos lugares vem do ${forestWri}. Perder árvores nem sempre é perder uma floresta: depois de um corte, de um incêndio ou de uma pequena roça abandonada, as árvores podem voltar a crescer, e isso não é contado.`,
      })}</p>`
    )
  );
  const ozoneRead = formatIsoDay(
    OZONE_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const ozoneData = link(OZONE_FILE.source, 'NASA Ozone Watch');
  const ozoneTable = link(OZONE_FILE.table, 'NASA');
  const ozoneWmo = link(
    OZONE_FILE.pages['recovery']!,
    L({ en: 'WMO', fr: 'OMM', es: 'OMM', 'pt-BR': 'OMM' })
  );
  const ozoneEpa = link(OZONE_FILE.pages['everyone']!, 'EPA');
  sections.push(
    docSection(
      'ozone-hole',
      L({
        en: 'The hole in the ozone layer',
        fr: 'Le trou dans la couche d’ozone',
        es: 'El agujero de la capa de ozono',
        'pt-BR': 'O buraco na camada de ozônio',
      }),
      `<p>${L({
        en: `The ozone above every point of the Earth, day after day since ${OZONE_FILE.first}, measured by five satellites in turn: ${ozoneData}, public data, read on ${ozoneRead}. Galaxy averages the days from September 7 to October 13 of each year, the season NASA uses to compare one year with another. The size of the hole, where less than 220 Dobson units remain, is the one published by ${ozoneTable}; Galaxy measures it again on its own maps and refuses a difference of more than 1.5 million km². For September 24, 2002, the size is computed by Galaxy. In 1995, no satellite was measuring. The expected end of the hole comes from the ${ozoneWmo}, the signature of the treaty by every country from the ${ozoneEpa}.`,
        fr: `L’ozone au-dessus de chaque point de la Terre, jour après jour depuis ${OZONE_FILE.first}, mesuré par cinq satellites qui se sont relayés : ${ozoneData}, données publiques, lues le ${ozoneRead}. Galaxy fait la moyenne des jours du 7 septembre au 13 octobre de chaque année, la saison que la NASA retient pour comparer les années. La taille du trou, là où il reste moins de 220 unités Dobson, est celle que publie la ${ozoneTable} ; Galaxy la remesure sur ses propres cartes et refuse un écart de plus de 1,5 million de km². Pour le 24 septembre 2002, elle est calculée par Galaxy. En 1995, aucun satellite ne mesurait. La fin attendue du trou vient de l’${ozoneWmo}, la signature du traité par tous les pays de l’${ozoneEpa}.`,
        es: `El ozono sobre cada punto de la Tierra, día tras día desde ${OZONE_FILE.first}, medido por cinco satélites que se relevaron: ${ozoneData}, datos públicos, leídos el ${ozoneRead}. Galaxy promedia los días del 7 de septiembre al 13 de octubre de cada año, la temporada que la NASA usa para comparar los años. El tamaño del agujero, donde quedan menos de 220 unidades Dobson, es el que publica la ${ozoneTable}; Galaxy lo vuelve a medir en sus propios mapas y rechaza una diferencia de más de 1,5 millones de km². Para el 24 de septiembre de 2002, lo calcula Galaxy. En 1995, ningún satélite medía. El final previsto del agujero viene de la ${ozoneWmo}; la firma del tratado por todos los países, de la ${ozoneEpa}.`,
        'pt-BR': `O ozônio acima de cada ponto da Terra, dia após dia desde ${OZONE_FILE.first}, medido por cinco satélites que se revezaram: ${ozoneData}, dados públicos, lidos em ${ozoneRead}. O Galaxy faz a média dos dias de 7 de setembro a 13 de outubro de cada ano, a temporada que a NASA usa para comparar os anos. O tamanho do buraco, onde restam menos de 220 unidades Dobson, é o publicado pela ${ozoneTable}; o Galaxy o mede de novo em seus próprios mapas e recusa uma diferença de mais de 1,5 milhão de km². Para 24 de setembro de 2002, ele é calculado pelo Galaxy. Em 1995, nenhum satélite media. O fim esperado do buraco vem da ${ozoneWmo}; a assinatura do tratado por todos os países, da ${ozoneEpa}.`,
      })}</p>`
    )
  );
  const crowdRead = formatIsoDay(
    ORBIT_CROWD_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const crowdCount = ORBIT_CROWD_FILE.objects.toLocaleString(
    INTL_LOCALE[locale]
  );
  const crowdData = link(
    ORBIT_CROWD_FILE.source,
    'GCAT (J. McDowell, planet4589.org/space/gcat)'
  );
  const crowdNasa = link(ORBIT_CROWD_FILE.pages.breakups, 'NASA');
  const crowdEsa = link(ORBIT_CROWD_FILE.pages.small, 'ESA');
  sections.push(
    docSection(
      'orbit-crowd',
      L({
        en: 'The crowd around the Earth',
        fr: 'La foule autour de la Terre',
        es: 'La multitud alrededor de la Tierra',
        'pt-BR': 'A multidão ao redor da Terra',
      }),
      `<p>${L({
        en: `Every object known in orbit since 1957, from the catalogue ${crowdData}, CC BY, in its edition of ${crowdRead}: ${crowdCount} objects that stayed up past the month they arrived. The catalogue gives one height and one tilt per object, those of the start of its life; it does not give the direction of the orbit or the place along it, which Galaxy draws at random. For the three great break-ups, the pieces leave from the same plane, and Galaxy computes how the bulge of the Earth then spreads them. An object that changes name or docks with another above 600 km is still counted. The break-ups are described by ${crowdNasa}, the number of small pieces by ${crowdEsa}.`,
        fr: `Tout objet connu en orbite depuis 1957, dans le catalogue ${crowdData}, CC BY, édition du ${crowdRead} : ${crowdCount} objets restés là-haut au-delà du mois de leur arrivée. Le catalogue donne une hauteur et une inclinaison par objet, celles du début de sa vie ; il ne donne ni la direction de l’orbite ni la place le long du trajet, que Galaxy tire au hasard. Pour les trois grandes casses, les morceaux partent du même plan, et Galaxy calcule comment le renflement de la Terre les étale ensuite. Un objet qui change de nom ou s’amarre à un autre au-dessus de 600 km reste compté. Les casses sont décrites par la ${crowdNasa}, le nombre de petits morceaux par l’${crowdEsa}.`,
        es: `Todo objeto conocido en órbita desde 1957, en el catálogo ${crowdData}, CC BY, edición del ${crowdRead}: ${crowdCount} objetos que siguieron arriba más allá del mes de su llegada. El catálogo da una altura y una inclinación por objeto, las del comienzo de su vida; no da ni la dirección de la órbita ni el lugar a lo largo del recorrido, que Galaxy sortea al azar. En las tres grandes roturas, los trozos parten del mismo plano, y Galaxy calcula cómo los extiende después el abultamiento de la Tierra. Un objeto que cambia de nombre o se acopla a otro por encima de 600 km sigue contándose. Las roturas las describe la ${crowdNasa}; el número de trozos pequeños, la ${crowdEsa}.`,
        'pt-BR': `Todo objeto conhecido em órbita desde 1957, no catálogo ${crowdData}, CC BY, edição de ${crowdRead}: ${crowdCount} objetos que continuaram lá em cima além do mês de sua chegada. O catálogo dá uma altura e uma inclinação por objeto, as do início de sua vida; não dá nem a direção da órbita nem o lugar ao longo do percurso, que o Galaxy sorteia ao acaso. Nas três grandes quebras, os pedaços partem do mesmo plano, e o Galaxy calcula como a saliência do equador da Terra os espalha depois. Um objeto que muda de nome ou se acopla a outro acima de 600 km continua contado. As quebras são descritas pela ${crowdNasa}; o número de pedaços pequenos, pela ${crowdEsa}.`,
      })}</p>`
    )
  );
  const lightsRead = formatIsoDay(
    NIGHT_LIGHTS_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const lightsData = link(
    NIGHT_LIGHTS_FILE.source,
    'Harmonized Nighttime Lights, 1992-2025'
  );
  const lightsPaper = link(
    NIGHT_LIGHTS_FILE.paper,
    'Chiovelli, Michalopoulos, Papaioannou, Regan, The Economic Journal, 2026'
  );
  const lightsOther = link(NIGHT_LIGHTS_FILE.pages['blue']!, 'Exeter, 2021');
  const lightsFrance = link(NIGHT_LIGHTS_FILE.pages['france']!, 'SDES');
  sections.push(
    docSection(
      'night-lights',
      L({
        en: 'The lights of the night since 1992',
        fr: 'Les lumières de la nuit depuis 1992',
        es: 'Las luces de la noche desde 1992',
        'pt-BR': 'As luzes da noite desde 1992',
      }),
      `<p>${L({
        en: `${lightsData} (CC BY 4.0; ${lightsPaper}). The authors matched two families of satellites, and corrected halos and saturated city centres. Galaxy changed the data: each map is the average of three years (four for the last one), reduced from about 1 km to 9 km. Country borders: Natural Earth; Crimea is not counted in any country. For France, these maps give about 20% less light between 2013-2015 and 2022-2025; with another method, the ${lightsFrance} gives 19% less exposure to strong light pollution between 2014 and 2023. For the whole world, teams disagree: ${lightsOther} finds at least 49% more light in 25 years, this record about twice as much. Read on ${lightsRead}.`,
        fr: `${lightsData} (CC BY 4.0 ; ${lightsPaper}). Les auteurs ont raccordé deux familles de satellites, et corrigé les halos et les centres-villes saturés. Galaxy a modifié ces données : chaque carte est la moyenne de trois années (quatre pour la dernière), ramenée d’environ 1 km à 9 km. Frontières : Natural Earth ; la Crimée n’est comptée dans aucun pays. Pour la France, ces cartes donnent environ 20 % de lumière en moins entre 2013-2015 et 2022-2025 ; avec une autre méthode, le ${lightsFrance} donne 19 % d’exposition en moins à une forte pollution lumineuse entre 2014 et 2023. Pour le monde entier, les équipes ne sont pas d’accord : ${lightsOther} trouve au moins 49 % de lumière en plus en 25 ans, ce relevé environ deux fois plus de lumière. Lu le ${lightsRead}.`,
        es: `${lightsData} (CC BY 4.0; ${lightsPaper}). Los autores unieron dos familias de satélites y corrigieron los halos y los centros urbanos saturados. Galaxy modificó estos datos: cada mapa es la media de tres años (cuatro en el último), reducida de aproximadamente 1 km a 9 km. Fronteras: Natural Earth; Crimea no se cuenta en ningún país. Para Francia, estos mapas dan cerca de un 20 % menos de luz entre 2013-2015 y 2022-2025; con otro método, el ${lightsFrance} da un 19 % menos de exposición a una contaminación lumínica fuerte entre 2014 y 2023. Para el mundo entero, los equipos no están de acuerdo: ${lightsOther} encuentra al menos un 49 % más de luz en 25 años, este registro cerca del doble. Leído el ${lightsRead}.`,
        'pt-BR': `${lightsData} (CC BY 4.0; ${lightsPaper}). Os autores ligaram duas famílias de satélites e corrigiram os halos e os centros urbanos saturados. O Galaxy modificou esses dados: cada mapa é a média de três anos (quatro no último), reduzida de cerca de 1 km para 9 km. Fronteiras: Natural Earth; a Crimeia não é contada em nenhum país. Para a França, esses mapas dão cerca de 20% menos luz entre 2013-2015 e 2022-2025; com outro método, o ${lightsFrance} dá 19% menos exposição a uma poluição luminosa forte entre 2014 e 2023. Para o mundo inteiro, as equipes não concordam: ${lightsOther} encontra pelo menos 49% mais luz em 25 anos, este registro cerca do dobro. Lido em ${lightsRead}.`,
      })}</p>`
    )
  );
  const spotRead = formatIsoDay(
    RED_SPOT.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const spotSizes = link(RED_SPOT.pages.sizes, 'NASA, 2014');
  const spotStory = link(RED_SPOT.pages.story, 'NASA, 2018');
  const spotMaps = link(RED_SPOT.pages.maps, 'OPAL (Hubble)');
  sections.push(
    docSection(
      'red-spot',
      L({
        en: 'The Great Red Spot is shrinking',
        fr: 'La Grande Tache rouge rétrécit',
        es: 'La Gran Mancha Roja se encoge',
        'pt-BR': 'A Grande Mancha Vermelha encolhe',
      }),
      `<p>${L({
        en: `The widths from the late 1800s, 1979, 1995 and 2009 are the ones given by ${spotSizes}. Galaxy measured those of 2015, 2020 and 2025 itself, on the maps of the ${spotMaps} programme that it shows: the edge is where the red falls halfway between the inside of the Spot and the pale ring around it, and the result is rounded to 500 km. In January 2015, this method gives less than 6% away from the width NASA published for April 2014. What is said about its height comes from ${spotStory}. The Spot in the app is turned towards the Sun: its place on Jupiter is not tied to the date. Pages read on ${spotRead}.`,
        fr: `Les largeurs de la fin du XIXe siècle, de 1979, de 1995 et de 2009 sont celles que donne la ${spotSizes}. Galaxy a mesuré lui-même celles de 2015, 2020 et 2025, sur les cartes du programme ${spotMaps} qu’il montre : le bord est l’endroit où le rouge tombe à mi-chemin entre l’intérieur de la Tache et l’anneau pâle qui l’entoure, et le résultat est arrondi à 500 km. Pour janvier 2015, cette méthode tombe à moins de 6 % de la largeur que la NASA publie pour avril 2014. Ce qui est dit de sa hauteur vient de la ${spotStory}. Dans l’application, la Tache est tournée vers le Soleil : sa place sur Jupiter n’est pas calée sur la date. Pages lues le ${spotRead}.`,
        es: `Los anchos de finales del siglo XIX, de 1979, de 1995 y de 2009 son los que da la ${spotSizes}. Galaxy midió por su cuenta los de 2015, 2020 y 2025, en los mapas del programa ${spotMaps} que muestra: el borde está donde el rojo cae a medio camino entre el interior de la Mancha y el anillo pálido que la rodea, y el resultado se redondea a 500 km. Para enero de 2015, este método queda a menos del 6 % del ancho que la NASA publica para abril de 2014. Lo que se dice de su altura viene de la ${spotStory}. En la aplicación, la Mancha está girada hacia el Sol: su lugar en Júpiter no depende de la fecha. Páginas leídas el ${spotRead}.`,
        'pt-BR': `As larguras do fim do século XIX, de 1979, de 1995 e de 2009 são as dadas pela ${spotSizes}. O próprio Galaxy mediu as de 2015, 2020 e 2025, nos mapas do programa ${spotMaps} que mostra: a borda fica onde o vermelho cai à metade do caminho entre o interior da Mancha e o anel claro que a cerca, e o resultado é arredondado a 500 km. Para janeiro de 2015, esse método fica a menos de 6% da largura que a NASA publica para abril de 2014. O que se diz de sua altura vem da ${spotStory}. No aplicativo, a Mancha está voltada para o Sol: seu lugar em Júpiter não depende da data. Páginas lidas em ${spotRead}.`,
      })}</p>`
    )
  );
  const oceanRead = formatIsoDay(
    OCEAN_FLOOR_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const oceanRelief = link(OCEAN_FLOOR_FILE.relief, 'ETOPO1 (NOAA)');
  const oceanDrain = link(OCEAN_FLOOR_FILE.pages['drain']!, 'NASA SVS');
  const oceanMean = link(OCEAN_FLOOR_FILE.pages['depth']!, 'NOAA');
  const oceanWhy = [
    link(OCEAN_FLOOR_FILE.pages['ridge']!, 'NOAA Ocean Exploration'),
    link(OCEAN_FLOOR_FILE.pages['hawaii']!, 'NOAA (Mauna Kea)'),
    link(OCEAN_FLOOR_FILE.pages['mapped']!, 'NOAA (sea floor mapping)'),
    link(OCEAN_FLOOR_FILE.pages['mediterranean']!, 'Wikipedia (Messinian)'),
    link(OCEAN_FLOOR_FILE.pages['zealandia']!, 'Wikipedia (Zealandia)'),
    link(OCEAN_FLOOR_FILE.pages['tower']!, 'Wikipedia (Eiffel Tower)'),
  ].join(', ');
  sections.push(
    docSection(
      'ocean-floor',
      L({
        en: 'Empty the oceans',
        fr: 'Vider les océans',
        es: 'Vaciar los océanos',
        'pt-BR': 'Esvaziar os oceanos',
      }),
      `<p>${L({
        en: `The depth of the sea comes from ${oceanRelief}, in the public domain, one point every 9 km. Galaxy lowers the sea by the same amount everywhere, and works out how much of the sea floor is dry and how much water is left. Slopes are drawn nine times steeper than they are. The mean depth found here is less than 2% away from the one published by ${oceanMean}, and the sea floor appears at the same levels as in the animation of ${oceanDrain}. Seas with no way to the ocean, such as the Caspian, are not emptied. Pages read on ${oceanRead}: ${oceanWhy}.`,
        fr: `La profondeur de la mer vient de ${oceanRelief}, du domaine public, un point tous les 9 km. Galaxy baisse la mer d’autant partout, et calcule la part du fond à sec et l’eau qui reste. Les pentes sont dessinées neuf fois plus raides qu’en vrai. La profondeur moyenne trouvée ici est à moins de 2 % de celle que publie la ${oceanMean}, et le fond apparaît aux mêmes niveaux que dans l’animation de ${oceanDrain}. Les mers sans passage vers l’océan, comme la Caspienne, ne sont pas vidées. Pages lues le ${oceanRead} : ${oceanWhy}.`,
        es: `La profundidad del mar viene de ${oceanRelief}, de dominio público, un punto cada 9 km. Galaxy baja el mar lo mismo en todas partes, y calcula qué parte del fondo queda seca y cuánta agua queda. Las pendientes se dibujan nueve veces más empinadas de lo que son. La profundidad media hallada aquí está a menos del 2 % de la que publica la ${oceanMean}, y el fondo aparece a los mismos niveles que en la animación de ${oceanDrain}. Los mares sin paso al océano, como el Caspio, no se vacían. Páginas leídas el ${oceanRead}: ${oceanWhy}.`,
        'pt-BR': `A profundidade do mar vem do ${oceanRelief}, de domínio público, um ponto a cada 9 km. O Galaxy baixa o mar igualmente em toda parte, e calcula a parte do fundo que fica seca e a água que resta. As encostas são desenhadas nove vezes mais íngremes do que são. A profundidade média encontrada aqui fica a menos de 2% da publicada pela ${oceanMean}, e o fundo aparece nos mesmos níveis que na animação da ${oceanDrain}. Os mares sem passagem para o oceano, como o Cáspio, não são esvaziados. Páginas lidas em ${oceanRead}: ${oceanWhy}.`,
      })}</p>`
    )
  );
  const riversRead = formatIsoDay(
    RIVERS_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const riversSource = link(
    RIVERS_FILE.source,
    'MERIT Hydro IHU (Eilander et al.)'
  );
  const riversLicence = link(
    RIVERS_FILE.licence,
    'Open Database License (ODbL) v1.0'
  );
  const riversFolder = link('/assets/rivers/NOTICE.txt', '/assets/rivers/');
  const riversNames = link(RIVERS_FILE.names, 'Natural Earth');
  const riversWhy = [
    link(RIVERS_FILE.pages.alps, 'About Switzerland'),
    link(RIVERS_FILE.pages.montana, 'Glacier National Park'),
    link(RIVERS_FILE.pages.mississippi, 'Mississippi National River'),
    link(RIVERS_FILE.pages.amazon, 'Wikipedia (Amazon)'),
    link(RIVERS_FILE.pages.closed, 'Wikipedia (endorheic basins)'),
  ].join(', ');
  sections.push(
    docSection(
      'rivers',
      L({
        en: 'A raindrop’s way to the sea',
        fr: 'Une goutte de pluie jusqu’à la mer',
        es: 'Una gota de lluvia hasta el mar',
        'pt-BR': 'Uma gota de chuva até o mar',
      }),
      `<p>${L({
        en: `The way water runs, square by square, is that of ${riversSource}, read on ${riversRead} and used under the ${riversLicence}. It is worked out from the height of the ground, in squares of about 9 km. Galaxy follows the squares one after another, adds up the land that drains into each of them, and lengthens the path by the bends measured inside the squares. The adapted file is published in ${riversFolder}, under the same license. The names of rivers and seas come from ${riversNames}. Small streams, dams and canals are not in it. The explanations come from: ${riversWhy}.`,
        fr: `Le chemin de l’eau, carré par carré, est celui de ${riversSource}, lu le ${riversRead} et utilisé sous la licence ${riversLicence}. Il est calculé d’après la hauteur du sol, par carrés d’environ 9 km. Galaxy suit les carrés l’un après l’autre, additionne les terres qui se vident dans chacun, et allonge le trajet des détours mesurés à l’intérieur des carrés. Le fichier adapté est publié dans ${riversFolder}, sous la même licence. Les noms des fleuves et des mers viennent de ${riversNames}. Les petits ruisseaux, les barrages et les canaux n’y sont pas. Les explications viennent de : ${riversWhy}.`,
        es: `El camino del agua, cuadrado por cuadrado, es el de ${riversSource}, leído el ${riversRead} y usado con la licencia ${riversLicence}. Está calculado según la altura del suelo, en cuadrados de unos 9 km. Galaxy sigue los cuadrados uno tras otro, suma las tierras que desaguan en cada uno, y alarga el trayecto con las curvas medidas dentro de los cuadrados. El archivo adaptado se publica en ${riversFolder}, con la misma licencia. Los nombres de los ríos y de los mares vienen de ${riversNames}. Los arroyos pequeños, las presas y los canales no están. Las explicaciones vienen de: ${riversWhy}.`,
        'pt-BR': `O caminho da água, quadrado por quadrado, é o do ${riversSource}, lido em ${riversRead} e usado com a licença ${riversLicence}. Ele é calculado pela altura do solo, em quadrados de cerca de 9 km. O Galaxy segue os quadrados um após o outro, soma as terras que escoam para cada um, e alonga o trajeto com as curvas medidas dentro dos quadrados. O arquivo adaptado é publicado em ${riversFolder}, com a mesma licença. Os nomes dos rios e dos mares vêm do ${riversNames}. Os riachos, as barragens e os canais não estão nele. As explicações vêm de: ${riversWhy}.`,
      })}</p>`
    )
  );
  const peopleRead = formatIsoDay(
    POPULATION_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const peopleSource = link(
    POPULATION_FILE.source,
    'HYDE 3.3 (Klein Goldewijk et al., Utrecht University)'
  );
  const peopleCopy = link(POPULATION_FILE.mirror, 'Zenodo');
  const peopleCheck = link(POPULATION_FILE.pages.americas, 'Koch et al., 2019');
  const peopleWhy = [
    link(POPULATION_FILE.pages.farming, 'National Geographic Education'),
    link(POPULATION_FILE.pages.growth, 'Our World in Data'),
    link(POPULATION_FILE.pages.circle, 'Wikipedia'),
  ].join(', ');
  sections.push(
    docSection(
      'population',
      L({
        en: 'The Earth fills up',
        fr: 'La Terre se remplit',
        es: 'La Tierra se llena',
        'pt-BR': 'A Terra se enche',
      }),
      `<p>${L({
        en: `The number of people at each place and time is that of ${peopleSource}, licensed CC BY, read on ${peopleRead} in the copy kept on ${peopleCopy}. Galaxy turns it into one dot per million people, placed at random inside the quarter-degree square that gets it, and into the number of people less than 100 km from a place. Before the first censuses these numbers are reconstructions: another team, ${peopleCheck}, finds 60.5 million people in the Americas in 1492, where HYDE gives 60 million for 1500. The circle that holds half of humanity is computed here from the same file. The explanations come from: ${peopleCheck}, ${peopleWhy}.`,
        fr: `Le nombre de personnes à chaque endroit et à chaque époque est celui de ${peopleSource}, sous licence CC BY, lu le ${peopleRead} dans la copie gardée sur ${peopleCopy}. Galaxy en fait un point par million de personnes, posé au hasard dans le carré d’un quart de degré qui le reçoit, et le nombre de personnes à moins de 100 km d’un endroit. Avant les premiers recensements, ces nombres sont des reconstitutions : une autre équipe, ${peopleCheck}, trouve 60,5 millions de personnes dans les Amériques en 1492, là où HYDE en donne 60 millions pour 1500. Le cercle qui contient la moitié de l’humanité est calculé ici, sur le même fichier. Les explications viennent de : ${peopleCheck}, ${peopleWhy}.`,
        es: `El número de personas en cada lugar y en cada época es el de ${peopleSource}, con licencia CC BY, leído el ${peopleRead} en la copia guardada en ${peopleCopy}. Galaxy lo convierte en un punto por cada millón de personas, colocado al azar dentro del cuadrado de un cuarto de grado que lo recibe, y en el número de personas a menos de 100 km de un lugar. Antes de los primeros censos, estos números son reconstrucciones: otro equipo, ${peopleCheck}, encuentra 60,5 millones de personas en América en 1492, donde HYDE da 60 millones para 1500. El círculo que contiene la mitad de la humanidad se calcula aquí, con el mismo archivo. Las explicaciones vienen de: ${peopleCheck}, ${peopleWhy}.`,
        'pt-BR': `O número de pessoas em cada lugar e em cada época é o de ${peopleSource}, com licença CC BY, lido em ${peopleRead} na cópia guardada no ${peopleCopy}. O Galaxy o transforma em um ponto por milhão de pessoas, colocado ao acaso dentro do quadrado de um quarto de grau que o recebe, e no número de pessoas a menos de 100 km de um lugar. Antes dos primeiros censos, esses números são reconstruções: outra equipe, ${peopleCheck}, encontra 60,5 milhões de pessoas nas Américas em 1492, onde o HYDE dá 60 milhões para 1500. O círculo que contém metade da humanidade é calculado aqui, com o mesmo arquivo. As explicações vêm de: ${peopleCheck}, ${peopleWhy}.`,
      })}</p>`
    )
  );
  const travelRead = formatIsoDay(
    TRAVELLERS_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const travelLinks = (licence: string): string =>
    [
      ...new Set(
        TRAVELLERS_FILE.travellers
          .filter(({ credit }) => credit === licence)
          .map(({ doi }) => doi)
      ),
    ]
      .map((doi) => link(`https://doi.org/${doi}`, doi))
      .join(', ');
  const travelStories = [
    ...new Set(
      TRAVELLERS_FILE.travellers.flatMap(({ page, also }) =>
        also ? [page, also] : [page]
      )
    ),
  ]
    .map((page) => link(page, new URL(page).hostname.replace(/^www\./, '')))
    .join(', ');
  const travelHome = link(TRAVELLERS_FILE.source, 'Movebank Data Repository');
  const travelFree = travelLinks('CC0');
  const travelCredit = travelLinks('CC BY 4.0');
  sections.push(
    docSection(
      'travellers',
      L({
        en: 'The great travellers',
        fr: 'Les grands voyageurs',
        es: 'Los grandes viajeros',
        'pt-BR': 'Os grandes viajantes',
      }),
      `<p>${L({
        en: `The journeys of ten tracked animals come from the ${travelHome} (read on ${travelRead}): CC0 for ${travelFree}; CC BY 4.0 for ${travelCredit}. From each study Galaxy keeps one animal and one place a day, the middle of that day’s positions, drops the places that would ask for an impossible speed, and joins what is left by the shortest way: the distances are therefore the least it can have travelled. The places of the gulls and of the godwit were worked out from the hours of sunrise and sunset: they can be wrong by about 200 km. The stories come from: ${travelStories}.`,
        fr: `Les voyages de dix animaux suivis viennent du ${travelHome} (lu le ${travelRead}) : CC0 pour ${travelFree} ; CC BY 4.0 pour ${travelCredit}. De chaque étude, Galaxy garde un animal et une place par jour, le milieu des positions de la journée, écarte les places qui demanderaient une vitesse impossible, et relie le reste par le plus court chemin : les distances sont donc le moins qu’il ait pu parcourir. Les places des mouettes et de la barge ont été calculées d’après les heures du lever et du coucher du Soleil : elles peuvent se tromper d’environ 200 km. Les histoires viennent de : ${travelStories}.`,
        es: `Los viajes de diez animales seguidos vienen del ${travelHome} (leído el ${travelRead}): CC0 para ${travelFree}; CC BY 4.0 para ${travelCredit}. De cada estudio, Galaxy conserva un animal y un lugar por día, el punto medio de las posiciones de esa jornada, descarta los lugares que exigirían una velocidad imposible y une el resto por el camino más corto: las distancias son, pues, lo mínimo que pudo recorrer. Los lugares de las gaviotas y de la aguja se calcularon a partir de las horas de salida y puesta del Sol: pueden tener un error de unos 200 km. Las historias vienen de: ${travelStories}.`,
        'pt-BR': `As viagens de dez animais seguidos vêm do ${travelHome} (lido em ${travelRead}): CC0 para ${travelFree}; CC BY 4.0 para ${travelCredit}. De cada estudo, o Galaxy guarda um animal e um lugar por dia, o meio das posições daquele dia, descarta os lugares que exigiriam uma velocidade impossível e liga o resto pelo caminho mais curto: as distâncias são, portanto, o mínimo que ele pode ter percorrido. Os lugares das gaivotas e do fuselo foram calculados a partir das horas do nascer e do pôr do Sol: podem ter um erro de cerca de 200 km. As histórias vêm de: ${travelStories}.`,
      })}</p>`
    )
  );
  const pullRead = formatIsoDay(
    GRAVITY_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const { moon: moonPull, mars: marsPull } = GRAVITY_FILE.worlds;
  const pullMoon = link(
    moonPull.source,
    'NASA PDS, GRAIL, GRGM660PRIM (Lemoine et al., 2013)'
  );
  const pullMars = link(
    marsPull.source,
    'NASA Goddard, GMM-3 (Genova et al., 2016)'
  );
  const pullWhy = [
    link(moonPull.places[0]!.page, 'NASA, 2006'),
    link(moonPull.places[2]!.page, 'MIT'),
    link(marsPull.places[2]!.page, 'Purdue University'),
    link(marsPull.places[0]!.page, 'NASA Scientific Visualization Studio'),
  ].join(', ');
  sections.push(
    docSection(
      'gravity',
      L({
        en: 'The pull of the Moon and of Mars',
        fr: 'L’attraction de la Lune et de Mars',
        es: 'La atracción de la Luna y de Marte',
        'pt-BR': 'A atração da Lua e de Marte',
      }),
      `<p>${L({
        en: `The maps of where the Moon and Mars pull harder are the free-air gravity anomalies of the NASA Planetary Data System (public domain, read on ${pullRead}): ${pullMoon}, measured in ${moonPull.first}, and ${pullMars}, measured from ${marsPull.first} to ${marsPull.last}. Galaxy averages them over squares of half a degree and turns them into what a scale set for that world would show under a person of 70 kg. These values are brought back to one altitude: they include the mountains and the hidden masses, but not the height you stand at, which changes your real weight on the ground too, often by more. The explanations come from: ${pullWhy}.`,
        fr: `Les cartes des endroits où la Lune et Mars attirent plus fort sont les anomalies de pesanteur à l’air libre du Planetary Data System de la NASA (domaine public, lu le ${pullRead}) : ${pullMoon}, mesurée en ${moonPull.first}, et ${pullMars}, mesurée de ${marsPull.first} à ${marsPull.last}. Galaxy en fait la moyenne par carré d’un demi-degré et la traduit en ce que marquerait, sous une personne de 70 kg, une balance réglée pour ce monde. Ces valeurs sont ramenées à une même altitude : elles comptent les montagnes et les masses cachées, mais pas la hauteur où l’on se tient, qui change elle aussi le vrai poids au sol, et souvent davantage. Les explications viennent de : ${pullWhy}.`,
        es: `Los mapas de los lugares donde la Luna y Marte atraen más son las anomalías de gravedad al aire libre del Planetary Data System de la NASA (dominio público, leído el ${pullRead}): ${pullMoon}, medida en ${moonPull.first}, y ${pullMars}, medida de ${marsPull.first} a ${marsPull.last}. Galaxy calcula la media por cuadrados de medio grado y la traduce en lo que marcaría, bajo una persona de 70 kg, una báscula ajustada para ese mundo. Estos valores se llevan a una misma altitud: cuentan las montañas y las masas ocultas, pero no la altura a la que uno está, que también cambia el peso real en el suelo, y a menudo más. Las explicaciones vienen de: ${pullWhy}.`,
        'pt-BR': `Os mapas dos lugares onde a Lua e Marte atraem mais são as anomalias de gravidade ao ar livre do Planetary Data System da NASA (domínio público, lido em ${pullRead}): ${pullMoon}, medida em ${moonPull.first}, e ${pullMars}, medida de ${marsPull.first} a ${marsPull.last}. O Galaxy tira a média por quadrados de meio grau e a traduz no que marcaria, sob uma pessoa de 70 kg, uma balança ajustada para esse mundo. Esses valores são levados a uma mesma altitude: contam as montanhas e as massas escondidas, mas não a altura em que a pessoa está, que também muda o peso real no chão, e muitas vezes mais. As explicações vêm de: ${pullWhy}.`,
      })}</p>`
    )
  );
  const driftRead = formatIsoDay(
    DRIFT_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const driftNumber = (value: number): string =>
    value.toLocaleString(INTL_LOCALE[locale]);
  const buoys = driftNumber(DRIFT_FILE.buoys);
  const driftHops = driftNumber(DRIFT_FILE.hops.measured);
  const { first: driftFirst } = DRIFT_FILE;
  const { kept: driftKept, days: driftDays } = DRIFT_FILE.hops;
  const driftSource = link(
    DRIFT_FILE.source,
    'Lumpkin &amp; Centurioni, NOAA Global Drifter Program (CC BY 4.0)'
  );
  const driftLands = link('https://www.naturalearthdata.com/', 'Natural Earth');
  const driftTales = DRIFT_FILE.places
    .map(({ id, page }) =>
      link(
        page,
        {
          florida: 'WSVN',
          ducks: 'Wikipedia',
          paula: 'Western Australian Museum',
          patch: 'NOAA Marine Debris Program',
        }[id]
      )
    )
    .join(', ');
  sections.push(
    docSection(
      'drift',
      L({
        en: 'The bottles in the sea',
        fr: 'Les bouteilles à la mer',
        es: 'Las botellas en el mar',
        'pt-BR': 'As garrafas no mar',
      }),
      `<p>${L({
        en: `The voyages of the bottles are made from the tracks of ${buoys} drifting buoys followed by satellite since ${driftFirst}: ${driftSource}, read on ${driftRead}. Galaxy cut these tracks into ${driftHops} hops of ${driftDays} days and keeps ${driftKept} for each square of one degree of sea, first those of buoys that had lost the sea anchor holding them to the water below. A bottle draws one hop after another, and washes ashore as often as the buoys did there. The result shows what may happen, not what will: the hops of one voyage come from different buoys and different years, and a real bottle catches the wind in its own way. Coasts and countries: ${driftLands} (public domain). The stories come from: ${driftTales}.`,
        fr: `Les voyages des bouteilles sont faits avec les trajets de ${buoys} bouées dérivantes suivies par satellite depuis ${driftFirst} : ${driftSource}, lu le ${driftRead}. Galaxy a coupé ces trajets en ${driftHops} bonds de ${driftDays} jours et en garde ${driftKept} par carré de mer d’un degré, d’abord ceux des bouées qui avaient perdu l’ancre flottante qui les tenait à l’eau du dessous. Une bouteille tire un bond après l’autre, et s’échoue aussi souvent que les bouées à cet endroit. Le résultat montre ce qui peut arriver, pas ce qui arrivera : les bonds d’un même voyage viennent de bouées et d’années différentes, et une vraie bouteille prend le vent à sa façon. Côtes et pays : ${driftLands} (domaine public). Les histoires viennent de : ${driftTales}.`,
        es: `Los viajes de las botellas se hacen con los trayectos de ${buoys} boyas a la deriva seguidas por satélite desde ${driftFirst}: ${driftSource}, leído el ${driftRead}. Galaxy cortó esos trayectos en ${driftHops} saltos de ${driftDays} días y guarda ${driftKept} por cada cuadrado de mar de un grado, primero los de las boyas que habían perdido el ancla flotante que las sujetaba al agua de abajo. Una botella saca un salto tras otro, y llega a la costa tan a menudo como las boyas en ese lugar. El resultado muestra lo que puede pasar, no lo que pasará: los saltos de un mismo viaje vienen de boyas y años distintos, y una botella de verdad toma el viento a su manera. Costas y países: ${driftLands} (dominio público). Las historias vienen de: ${driftTales}.`,
        'pt-BR': `As viagens das garrafas são feitas com os trajetos de ${buoys} boias à deriva seguidas por satélite desde ${driftFirst}: ${driftSource}, lido em ${driftRead}. O Galaxy cortou esses trajetos em ${driftHops} saltos de ${driftDays} dias e guarda ${driftKept} para cada quadrado de mar de um grau, primeiro os das boias que tinham perdido a âncora flutuante que as prendia à água de baixo. Uma garrafa sorteia um salto depois do outro, e chega à costa tantas vezes quanto as boias naquele lugar. O resultado mostra o que pode acontecer, não o que vai acontecer: os saltos de uma mesma viagem vêm de boias e anos diferentes, e uma garrafa de verdade pega o vento do seu jeito. Costas e países: ${driftLands} (domínio público). As histórias vêm de: ${driftTales}.`,
      })}</p>`
    )
  );
  const poleRead = formatIsoDay(
    MAGNETIC_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const { first: poleFirst, fieldFirst } = MAGNETIC_FILE;
  const polePath = link(MAGNETIC_FILE.pages.source, 'NOAA NCEI');
  const poleField = link(
    MAGNETIC_FILE.pages.igrf,
    'International Geomagnetic Reference Field, IGRF-14 (IAGA)'
  );
  const poleWhy = [
    link(MAGNETIC_FILE.pages.cause, 'ESA'),
    link(MAGNETIC_FILE.pages.greenwich, 'British Geological Survey'),
    link(MAGNETIC_FILE.pages.fairbanks, 'NOAA NCEI'),
    link(MAGNETIC_FILE.pages.resolute, 'Natural Resources Canada'),
    link(MAGNETIC_FILE.pages.reversal, 'USGS'),
  ].join(', ');
  sections.push(
    docSection(
      'magnetic-pole',
      L({
        en: 'The magnetic pole and the compasses',
        fr: 'Le pôle magnétique et les boussoles',
        es: 'El polo magnético y las brújulas',
        'pt-BR': 'O polo magnético e as bússolas',
      }),
      `<p>${L({
        en: `The path of the two magnetic poles, year by year since ${poleFirst}, is calculated by ${polePath} from models of the field (public domain, read on ${poleRead}). Where a compass points is calculated here, with the ${poleField}, known since ${fieldFirst}: this model gives the large-scale field of the Earth and leaves out magnetic rocks and solar storms, which can turn a real compass aside. At the places where NOAA puts the poles, the calculation finds a needle that no longer has any direction, as it should. The explanations come from: ${poleWhy}.`,
        fr: `Le chemin des deux pôles magnétiques, année par année depuis ${poleFirst}, est calculé par ${polePath} d’après des modèles du champ (domaine public, lu le ${poleRead}). La direction d’une boussole est calculée ici, avec l’${poleField}, connu depuis ${fieldFirst} : ce modèle donne le champ de la Terre à grande échelle, et laisse de côté les roches aimantées et les tempêtes solaires, qui peuvent dévier une vraie boussole. Là où la NOAA place les pôles, le calcul trouve une aiguille qui n’a plus aucune direction, comme il se doit. Les explications viennent de : ${poleWhy}.`,
        es: `El camino de los dos polos magnéticos, año por año desde ${poleFirst}, lo calcula ${polePath} a partir de modelos del campo (dominio público, leído el ${poleRead}). La dirección de una brújula se calcula aquí, con el ${poleField}, conocido desde ${fieldFirst}: este modelo da el campo de la Tierra a gran escala y deja de lado las rocas imantadas y las tormentas solares, que pueden desviar una brújula de verdad. Donde la NOAA sitúa los polos, el cálculo encuentra una aguja que ya no tiene ninguna dirección, como debe ser. Las explicaciones vienen de: ${poleWhy}.`,
        'pt-BR': `O caminho dos dois polos magnéticos, ano a ano desde ${poleFirst}, é calculado por ${polePath} a partir de modelos do campo (domínio público, lido em ${poleRead}). A direção de uma bússola é calculada aqui, com o ${poleField}, conhecido desde ${fieldFirst}: este modelo dá o campo da Terra em grande escala e deixa de lado as rochas magnéticas e as tempestades solares, que podem desviar uma bússola de verdade. Onde a NOAA coloca os polos, o cálculo encontra uma agulha que já não tem nenhuma direção, como deve ser. As explicações vêm de: ${poleWhy}.`,
      })}</p>`
    )
  );
  const iceRead = formatIsoDay(
    SEA_ICE_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const iceFirst = SEA_ICE_FILE.first;
  const iceData = link(
    'https://doi.org/10.7265/a98x-0f50',
    'Sea Ice Index, Version 4 (G02135), National Snow and Ice Data Center'
  );
  const iceWhy = [
    link(SEA_ICE_FILE.pages.threshold, 'NSIDC'),
    link(SEA_ICE_FILE.pages.poles, 'NOAA Climate.gov'),
    link(SEA_ICE_FILE.pages.level, 'NASA Earth Observatory'),
  ].join(', ');
  sections.push(
    docSection(
      'sea-ice',
      L({
        en: 'Sea ice at the two poles',
        fr: 'La banquise aux deux pôles',
        es: 'El hielo marino en los dos polos',
        'pt-BR': 'O gelo marinho nos dois polos',
      }),
      `<p>${L({
        en: `The monthly maps come from the ${iceData}, a work of the United States government, read on ${iceRead}. Since ${iceFirst}, satellites have measured how much of the sea is covered with ice, on squares of 25 km; a square counts once ice covers 15% of it. The extent given is the one published, the average of the days of the month. The map is that of the whole month: in autumn, when the ice spreads fast, it shows up to 1.2 million square kilometers more. Two months are missing, December 1987 and January 1988. The coast is drawn finer than the measurement. The explanations come from: ${iceWhy}.`,
        fr: `Les cartes de chaque mois viennent du ${iceData}, œuvre du gouvernement des États-Unis, lues le ${iceRead}. Depuis ${iceFirst}, des satellites mesurent quelle part de la mer est couverte de glace, par cases de 25 km ; une case compte dès que la glace en couvre 15 %. L’étendue donnée est celle qui est publiée, la moyenne des jours du mois. La carte est celle du mois entier : en automne, quand la glace gagne vite, elle en montre jusqu’à 1,2 million de kilomètres carrés de plus. Il manque deux mois, décembre 1987 et janvier 1988. La côte est dessinée plus finement que la mesure. Les explications viennent de : ${iceWhy}.`,
        es: `Los mapas de cada mes vienen del ${iceData}, obra del gobierno de Estados Unidos, leídos el ${iceRead}. Desde ${iceFirst}, unos satélites miden qué parte del mar está cubierta de hielo, en casillas de 25 km; una casilla cuenta en cuanto el hielo cubre el 15 %. La extensión indicada es la publicada, la media de los días del mes. El mapa es el del mes entero: en otoño, cuando el hielo avanza rápido, muestra hasta 1,2 millones de kilómetros cuadrados más. Faltan dos meses, diciembre de 1987 y enero de 1988. La costa está dibujada con más detalle que la medición. Las explicaciones vienen de: ${iceWhy}.`,
        'pt-BR': `Os mapas de cada mês vêm do ${iceData}, obra do governo dos Estados Unidos, lidos em ${iceRead}. Desde ${iceFirst}, satélites medem que parte do mar está coberta de gelo, em quadrados de 25 km; um quadrado conta assim que o gelo cobre 15% dele. A extensão indicada é a publicada, a média dos dias do mês. O mapa é o do mês inteiro: no outono, quando o gelo avança rápido, ele mostra até 1,2 milhão de quilômetros quadrados a mais. Faltam dois meses, dezembro de 1987 e janeiro de 1988. A costa é desenhada com mais detalhe do que a medição. As explicações vêm de: ${iceWhy}.`,
      })}</p>`
    )
  );
  const warmRead = formatIsoDay(
    WARMING_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const warmFirst = WARMING_FILE.first;
  const warmData = link(
    WARMING_FILE.source,
    'GISTEMP Team, GISS Surface Temperature Analysis (GISTEMP), version 4, NASA Goddard Institute for Space Studies'
  );
  const warmPaper = link(
    'https://doi.org/10.1029/2023JD040179',
    'Lenssen et al. 2024'
  );
  const [warmArctic, warmCold, warmNino] = (
    [
      ['arctic', 'NASA Earth Observatory'],
      ['cold-spot', 'Penn State'],
      ['el-nino', 'NOAA'],
    ] as const
  ).map(([place, name]) =>
    link(WARMING_FILE.places.find(({ id }) => id === place)!.page, name)
  );
  sections.push(
    docSection(
      'warming-earth',
      L({
        en: 'The warming of the Earth',
        fr: 'Le réchauffement de la Terre',
        es: 'El calentamiento de la Tierra',
        'pt-BR': 'O aquecimento da Terra',
      }),
      `<p>${L({
        en: `The map and the average of the globe come from ${warmData} (${warmPaper}), read on ${warmRead}. NASA gives, month by month since ${warmFirst}, the difference between the temperature of each place and its average from 1951 to 1980. Galaxy averages the months of each year, when at least nine were measured, and rounds to a tenth of a degree. As a check, the average of the globe computed again from this map falls within 0.04 °C of the one NASA publishes, every year. The explanations come from ${warmArctic}, ${warmCold} and ${warmNino}.`,
        fr: `La carte et la moyenne du globe viennent de ${warmData} (${warmPaper}), lues le ${warmRead}. La NASA donne, mois par mois depuis ${warmFirst}, l’écart entre la température de chaque endroit et sa moyenne de 1951 à 1980. Galaxy fait la moyenne des mois de chaque année, quand au moins neuf ont été mesurés, et arrondit au dixième de degré. Comme contrôle, la moyenne du globe recalculée sur cette carte tombe chaque année à moins de 0,04 °C de celle que publie la NASA. Les explications viennent de ${warmArctic}, ${warmCold} et ${warmNino}.`,
        es: `El mapa y la media del globo vienen de ${warmData} (${warmPaper}), leídos el ${warmRead}. La NASA da, mes a mes desde ${warmFirst}, la diferencia entre la temperatura de cada lugar y su media de 1951 a 1980. Galaxy promedia los meses de cada año, cuando se midieron al menos nueve, y redondea a la décima de grado. Como control, la media del globo calculada de nuevo sobre este mapa queda cada año a menos de 0,04 °C de la que publica la NASA. Las explicaciones vienen de ${warmArctic}, ${warmCold} y ${warmNino}.`,
        'pt-BR': `O mapa e a média do globo vêm de ${warmData} (${warmPaper}), lidos em ${warmRead}. A NASA dá, mês a mês desde ${warmFirst}, a diferença entre a temperatura de cada lugar e a sua média de 1951 a 1980. O Galaxy faz a média dos meses de cada ano, quando pelo menos nove foram medidos, e arredonda para um décimo de grau. Como controle, a média do globo recalculada neste mapa fica todo ano a menos de 0,04 °C da que a NASA publica. As explicações vêm de ${warmArctic}, ${warmCold} e ${warmNino}.`,
      })}</p>`
    )
  );
  const heatRead = formatIsoDay(
    MOON_HEAT_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const { from: heatFrom, to: heatTo } = MOON_HEAT_FILE;
  const heatData = link(MOON_HEAT_FILE.source, 'NASA PDS, LRO Diviner');
  const heatTeam = link(MOON_HEAT_FILE.team, 'UCLA');
  const [heatPit, heatHermite, heatHaworth] = (
    [
      ['pit', 'NASA'],
      ['hermite', 'NASA'],
      ['haworth', 'CU Boulder'],
    ] as const
  ).map(([place, name]) =>
    link(MOON_HEAT_FILE.places.find(({ id }) => id === place)!.page!, name)
  );
  sections.push(
    docSection(
      'moon-heat',
      L({
        en: 'The temperature of the Moon',
        fr: 'La température de la Lune',
        es: 'La temperatura de la Luna',
        'pt-BR': 'A temperatura da Lua',
      }),
      `<p>${L({
        en: `The map comes from the averages published by the team of the Diviner instrument (${heatTeam}) on the LRO probe, public domain, read on ${heatRead} (${heatData}). They bring together the measurements made from ${heatFrom} to ${heatTo}, by half degrees and quarters of a lunar hour. Galaxy keeps the average day of each latitude in full, and the difference of each place every two lunar hours: half of the night values stay within 1 degree of the original table, and half of the day values within 3. The hour of a place is computed from the true positions of the Sun and the Moon. The temperature of the pit (${heatPit}), the record of Hermite (${heatHermite}) and the shadow of Haworth (${heatHaworth}) come from the pages named here.`,
        fr: `La carte vient des moyennes publiées par l’équipe de l’instrument Diviner (${heatTeam}) de la sonde LRO, domaine public, lues le ${heatRead} (${heatData}). Elles réunissent les mesures faites de ${heatFrom} à ${heatTo}, par demi-degré et par quart d’heure lunaire. Galaxy garde entière la journée moyenne de chaque latitude, et l’écart de chaque endroit toutes les deux heures lunaires : la moitié des valeurs de nuit restent à moins de 1 degré de la table d’origine, et la moitié des valeurs de jour à moins de 3. L’heure d’un endroit est calculée avec les vraies positions du Soleil et de la Lune. La température du puits (${heatPit}), le record de Hermite (${heatHermite}) et l’ombre de Haworth (${heatHaworth}) viennent des pages citées ici.`,
        es: `El mapa viene de las medias publicadas por el equipo del instrumento Diviner (${heatTeam}) de la sonda LRO, dominio público, leídas el ${heatRead} (${heatData}). Reúnen las mediciones hechas de ${heatFrom} a ${heatTo}, por medio grado y por cuarto de hora lunar. Galaxy conserva entero el día medio de cada latitud, y la diferencia de cada lugar cada dos horas lunares: la mitad de los valores de noche quedan a menos de 1 grado de la tabla original, y la mitad de los de día a menos de 3. La hora de un lugar se calcula con las posiciones reales del Sol y de la Luna. La temperatura del pozo (${heatPit}), el récord de Hermite (${heatHermite}) y la sombra de Haworth (${heatHaworth}) vienen de las páginas citadas aquí.`,
        'pt-BR': `O mapa vem das médias publicadas pela equipe do instrumento Diviner (${heatTeam}) da sonda LRO, domínio público, lidas em ${heatRead} (${heatData}). Elas reúnem as medições feitas de ${heatFrom} a ${heatTo}, por meio grau e por quarto de hora lunar. O Galaxy guarda inteiro o dia médio de cada latitude, e a diferença de cada lugar a cada duas horas lunares: metade dos valores da noite fica a menos de 1 grau da tabela original, e metade dos valores do dia a menos de 3. A hora de um lugar é calculada com as posições reais do Sol e da Lua. A temperatura do poço (${heatPit}), o recorde de Hermite (${heatHermite}) e a sombra de Haworth (${heatHaworth}) vêm das páginas citadas aqui.`,
      })}</p>`
    )
  );
  const devilRead = formatIsoDay(
    DUST_DEVIL_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const [devilSeen, devilDots] = [
    DUST_DEVIL_FILE.seen,
    DUST_DEVIL_FILE.devils.length,
  ].map((count) => count.toLocaleString(INTL_LOCALE[locale]));
  const devilWinds = DUST_DEVIL_FILE.told.filter(
    ({ tallM }) => tallM === undefined
  ).length;
  const devilPaper = link(
    DUST_DEVIL_FILE.source,
    'Bickel et al. 2025, Science Advances'
  );
  const devilSound = link(
    DUST_DEVIL_FILE.told.find(({ id }) => id === 'sound')!.page,
    'Murdoch et al. 2022, Nature Communications'
  );
  sections.push(
    docSection(
      'dust-devils',
      L({
        en: 'The dust devils of Mars',
        fr: 'Les tourbillons de poussière de Mars',
        es: 'Los remolinos de polvo de Marte',
        'pt-BR': 'Os redemoinhos de poeira de Marte',
      }),
      `<p>${L({
        en: `The map comes from the study by ${devilPaper}, CC BY, read on ${devilRead}. It shows ${devilSeen} dust devils; Galaxy read the dots on the published image, and ${devilDots} can be told apart where they do not hide one another. The share of Amazonis is measured on the bar chart printed above that map. The day, hour, place and speed of ${devilWinds} others are those written on its figures, and their direction is read from the arrow, within about 5 degrees. Galaxy computed the season of Mars on each of those days and found the one the study gives. The heights come from NASA pages and from ${devilSound}. The comparison with a wind on Earth uses the density of the air that Perseverance measured.`,
        fr: `La carte vient de l’étude de ${devilPaper}, CC BY, lue le ${devilRead}. Elle montre ${devilSeen} tourbillons ; Galaxy a lu les points sur l’image publiée, et on en distingue ${devilDots}, là où ils ne se cachent pas les uns les autres. La part d’Amazonis est mesurée sur l’histogramme imprimé au-dessus de cette carte. Le jour, l’heure, le lieu et la vitesse de ${devilWinds} autres sont ceux écrits sur ses figures, et leur direction est lue sur la flèche, à environ 5 degrés près. Galaxy a calculé la saison de Mars à chacun de ces jours et retrouvé celle que donne l’étude. Les hauteurs viennent de pages de la NASA et de ${devilSound}. La comparaison avec un vent de la Terre prend la masse de l’air mesurée par Perseverance.`,
        es: `El mapa viene del estudio de ${devilPaper}, CC BY, leído el ${devilRead}. Muestra ${devilSeen} remolinos; Galaxy leyó los puntos en la imagen publicada, y se distinguen ${devilDots}, donde no se tapan unos a otros. La parte de Amazonis se mide en el histograma impreso encima de ese mapa. El día, la hora, el lugar y la velocidad de otros ${devilWinds} son los escritos en sus figuras, y su dirección se lee en la flecha, con unos 5 grados de margen. Galaxy calculó la estación de Marte en cada uno de esos días y encontró la que da el estudio. Las alturas vienen de páginas de la NASA y de ${devilSound}. La comparación con un viento de la Tierra usa la densidad del aire medida por Perseverance.`,
        'pt-BR': `O mapa vem do estudo de ${devilPaper}, CC BY, lido em ${devilRead}. Ele mostra ${devilSeen} redemoinhos; o Galaxy leu os pontos na imagem publicada, e distinguem-se ${devilDots}, onde eles não se escondem uns aos outros. A parte de Amazonis é medida no histograma impresso acima desse mapa. O dia, a hora, o lugar e a velocidade de outros ${devilWinds} são os escritos nas figuras, e a direção é lida na seta, com cerca de 5 graus de margem. O Galaxy calculou a estação de Marte em cada um desses dias e encontrou a que o estudo dá. As alturas vêm de páginas da NASA e de ${devilSound}. A comparação com um vento da Terra usa a densidade do ar medida pelo Perseverance.`,
      })}</p>`
    )
  );
  const seaPages = SEA_LEVEL_FILE.pages;
  const seaRead = formatIsoDay(
    SEA_LEVEL_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const [seaYears, seaSpread, seaLow, seaHigh, seaGain, seaLoss] = [
    Math.round((SEA_LEVEL_FILE.history.length - 1) / 100) * 100_000,
    SEA_LEVEL_FILE.spreadM,
    -SEA_LEVEL_FILE.iceAge.metres,
    SEA_LEVEL_FILE.allMelted,
    landChange(SEA_LEVEL_FILE, SEA_LEVEL_FILE.iceAge.metres),
    -landChange(SEA_LEVEL_FILE, SEA_LEVEL_FILE.allMelted),
  ].map((count) => count.toLocaleString(INTL_LOCALE[locale]));
  const seaRelief = link(SEA_LEVEL_FILE.sources.relief, 'ETOPO1');
  const seaCurve = link(
    SEA_LEVEL_FILE.sources.history,
    'Spratt & Lisiecki, 2016'
  );
  const seaIce = link(
    SEA_LEVEL_FILE.sources.ice,
    'Nature Communications 10, 3713, fig. 3'
  );
  const seaUsgs = [
    link(seaPages['iceAge']!, 'USGS 1'),
    link(seaPages['future']!, 'USGS 2'),
  ] as const;
  const seaFacts = (
    [
      ['doggerland', 'University of Texas'],
      ['bridge', 'National Park Service'],
      ['sahul', 'Griffith University'],
      ['cosquer', 'CNRS'],
      ['rebound', 'NOAA 1'],
      ['today', 'NOAA 2'],
    ] as const
  )
    .map(([name, text]) => link(seaPages[name]!, text))
    .join(', ');
  sections.push(
    docSection(
      'sea-level',
      L({
        en: 'When the sea rises and falls',
        fr: 'La mer qui monte et qui descend',
        es: 'El mar que sube y baja',
        'pt-BR': 'O mar que sobe e desce',
      }),
      `<p>${L({
        en: `The sea floor, the land and the ground under the ice come from ${seaRelief} (NOAA, public domain), read on ${seaRead}, one point every 9 km. Galaxy moves the sea over today’s ground: ${seaLow} m lower 20,000 years ago (${seaUsgs[0]}) uncovers ${seaGain} million km², and ${seaHigh} m higher if all the ice melted (${seaUsgs[1]}) covers ${seaLoss} million km², Greenland and Antarctica left out. Water only enters a hollow once the sea is higher than the pass that leads to it. The ground pushed down by the weight of the ice is not computed.`,
        fr: `Le fond des mers, les terres et le sol sous la glace viennent d’${seaRelief} (NOAA, domaine public), lu le ${seaRead}, un point tous les 9 km. Galaxy déplace la mer sur le sol d’aujourd’hui : ${seaLow} m plus bas il y a 20 000 ans (${seaUsgs[0]}), elle découvre ${seaGain} millions de km² ; ${seaHigh} m plus haut si toute la glace fondait (${seaUsgs[1]}), elle couvre ${seaLoss} millions de km², Groenland et Antarctique non comptés. L’eau n’entre dans un creux que si la mer dépasse le passage qui y mène. Le sol enfoncé par le poids de la glace n’est pas calculé.`,
        es: `El fondo del mar, las tierras y el suelo bajo el hielo proceden de ${seaRelief} (NOAA, dominio público), leído el ${seaRead}, un punto cada 9 km. Galaxy mueve el mar sobre el suelo de hoy: ${seaLow} m más bajo hace 20 000 años (${seaUsgs[0]}), descubre ${seaGain} millones de km²; ${seaHigh} m más alto si todo el hielo se derritiera (${seaUsgs[1]}), cubre ${seaLoss} millones de km², sin contar Groenlandia ni la Antártida. El agua solo entra en una hondonada cuando el mar supera el paso que lleva a ella. No se calcula el suelo hundido por el peso del hielo.`,
        'pt-BR': `O fundo do mar, as terras e o solo sob o gelo vêm do ${seaRelief} (NOAA, domínio público), lido em ${seaRead}, um ponto a cada 9 km. O Galaxy move o mar sobre o solo de hoje: ${seaLow} m mais baixo há 20.000 anos (${seaUsgs[0]}), ele descobre ${seaGain} milhões de km²; ${seaHigh} m mais alto se todo o gelo derretesse (${seaUsgs[1]}), ele cobre ${seaLoss} milhões de km², sem contar a Groenlândia e a Antártida. A água só entra numa baixada quando o mar passa do caminho que leva a ela. O solo afundado pelo peso do gelo não é calculado.`,
      })}</p><p>${L({
        en: `The level over ${seaYears} years is the average of several records read in mud from the sea floor (${seaCurve}), good to about ${seaSpread} m; the last 5,000 years are drawn flat. The ice of 20,000 years ago is read on a printed map (${seaIce}, CC BY 4.0), which shows only the north of the Earth. Other facts: ${seaFacts}.`,
        fr: `Le niveau sur ${seaYears} ans est la moyenne de plusieurs relevés lus dans la boue du fond des mers (${seaCurve}), bonne à ${seaSpread} m près environ ; les 5 000 dernières années sont dessinées plates. La glace d’il y a 20 000 ans est lue sur une carte imprimée (${seaIce}, CC BY 4.0), qui ne montre que le nord de la Terre. Autres faits : ${seaFacts}.`,
        es: `El nivel en ${seaYears} años es la media de varios registros leídos en el barro del fondo del mar (${seaCurve}), fiable con un margen de unos ${seaSpread} m; los últimos 5000 años se dibujan planos. El hielo de hace 20 000 años se lee en un mapa impreso (${seaIce}, CC BY 4.0), que solo muestra el norte de la Tierra. Otros datos: ${seaFacts}.`,
        'pt-BR': `O nível em ${seaYears} anos é a média de vários registros lidos na lama do fundo do mar (${seaCurve}), boa com margem de uns ${seaSpread} m; os últimos 5.000 anos são desenhados planos. O gelo de 20.000 anos atrás é lido num mapa impresso (${seaIce}, CC BY 4.0), que só mostra o norte da Terra. Outros fatos: ${seaFacts}.`,
      })}</p>`
    )
  );
  const ashPages = ERUPTION_FILE.pages;
  const ashBase = link(
    ERUPTION_FILE.source,
    'Significant Volcanic Eruptions Database'
  );
  const [ashCount, ashVolcanoes, ashNear, ashKm, ashTold, ashMeasured] = [
    ERUPTION_FILE.eruptions,
    ERUPTION_FILE.volcanoes.length,
    ERUPTION_FILE.nearEdge,
    ERUPTION_FILE.edgeKm,
    ERUPTION_FILE.told.length,
    ERUPTION_FILE.told.filter(({ plumeKm }) => plumeKm !== null).length,
  ].map((count) => count.toLocaleString(INTL_LOCALE[locale]));
  const ashRead = formatIsoDay(
    ERUPTION_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const ashToll = link(ashPages['deadliest']!, 'USGS');
  const ashHeights = (
    [
      ['tonga', 'NASA'],
      ['pinatubo', 'USGS 1'],
      ['helens', 'USGS 2'],
      ['katmai', 'National Park Service'],
      ['santorini', 'Oregon State University 1'],
      ['vesuvius', 'Oregon State University 2'],
      ['tambora', 'Natural Hazards, 2023'],
      ['eyjafjallajokull', 'Bulletin of Volcanology, 2023'],
    ] as const
  )
    .map(([name, text]) => link(ashPages[name]!, text))
    .join(', ');
  const ashFacts = (
    [
      ['summer', 'UCAR'],
      ['caldera', 'NASA'],
      ['pelee', 'Oregon State University 3'],
      ['ruiz', 'Oregon State University 4'],
      ['century', 'USGS 3'],
      ['everest', 'NOAA'],
    ] as const
  )
    .map(([name, text]) => link(ashPages[name]!, text))
    .join(', ');
  sections.push(
    docSection(
      'eruptions',
      L({
        en: 'The great eruptions',
        fr: 'Les grandes éruptions',
        es: 'Las grandes erupciones',
        'pt-BR': 'As grandes erupções',
      }),
      `<p>${L({
        en: `The ${ashCount} eruptions of ${ashVolcanoes} volcanoes come from the ${ashBase} of NOAA, read on ${ashRead}. Galaxy finds ${ashNear} of these volcanoes less than ${ashKm} km from an edge where two plates move towards each other. For the eruptions told one by one, the number of dead is the one given by the ${ashToll} when it gives one.`,
        fr: `Les ${ashCount} éruptions de ${ashVolcanoes} volcans viennent de la ${ashBase} de la NOAA, lue le ${ashRead}. Galaxy trouve ${ashNear} de ces volcans à moins de ${ashKm} km d’un bord où deux plaques se rapprochent. Pour les éruptions racontées une par une, le nombre de morts est celui de l’${ashToll} quand il en donne un.`,
        es: `Las ${ashCount} erupciones de ${ashVolcanoes} volcanes proceden de la ${ashBase} de la NOAA, leída el ${ashRead}. Galaxy encuentra ${ashNear} de estos volcanes a menos de ${ashKm} km de un borde donde dos placas se acercan. Para las erupciones contadas una a una, el número de muertos es el del ${ashToll} cuando lo da.`,
        'pt-BR': `As ${ashCount} erupções de ${ashVolcanoes} vulcões vêm da ${ashBase} da NOAA, lida em ${ashRead}. O Galaxy encontra ${ashNear} desses vulcões a menos de ${ashKm} km de uma borda onde duas placas se aproximam. Para as erupções contadas uma a uma, o número de mortos é o do ${ashToll} quando ele o dá.`,
      })}</p><p>${L({
        en: `The height of the ash is published for ${ashMeasured} of the ${ashTold} eruptions told (${ashHeights}). It is drawn at this height above the sea; the shape and the width of the cloud are drawn freely. The others have no cloud. Other facts: ${ashFacts}.`,
        fr: `La hauteur de la cendre est publiée pour ${ashMeasured} des ${ashTold} éruptions racontées (${ashHeights}). Elle est dessinée à cette hauteur au-dessus de la mer ; la forme et la largeur du nuage sont un dessin libre. Les autres n’ont pas de nuage. Autres faits : ${ashFacts}.`,
        es: `La altura de la ceniza está publicada para ${ashMeasured} de las ${ashTold} erupciones contadas (${ashHeights}). Se dibuja a esa altura sobre el mar; la forma y la anchura de la nube son un dibujo libre. Las demás no tienen nube. Otros datos: ${ashFacts}.`,
        'pt-BR': `A altura da cinza está publicada para ${ashMeasured} das ${ashTold} erupções contadas (${ashHeights}). Ela é desenhada a essa altura acima do mar; a forma e a largura da nuvem são um desenho livre. As outras não têm nuvem. Outros fatos: ${ashFacts}.`,
      })}</p>`
    )
  );
  const { source: boltSource, pages: boltPages } = EARTH_LIGHTNING;
  const boltYears = [
    EARTH_LIGHTNING.first,
    EARTH_LIGHTNING.last,
    EARTH_LIGHTNING.satellites,
  ].map(String);
  const boltHeard = Math.round(EARTH_LIGHTNING.perSecond).toLocaleString(
    INTL_LOCALE[locale]
  );
  const boltRead = formatIsoDay(
    EARTH_LIGHTNING.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const boltBase = `${link(boltSource.url, boltSource.title)} (${boltSource.authors}, ${link(boltSource.licenceUrl, boltSource.licence)})`;
  const boltRate = link(boltPages.satellites, 'UAH');
  const boltFacts = `${link(boltPages.maracaibo, 'NASA 1')}, ${link(boltPages.land, 'NASA 2')}, ${link(boltPages.storm, 'NSSL')}, ${link(boltPages.safety, 'NWS')}`;
  const { source: junoSource, heard: junoHeard } = JUPITER_LIGHTNING;
  const junoBase = `${link(junoSource.url, junoSource.title)} (${junoSource.authors}, ${link(junoSource.licenceUrl, junoSource.licence)})`;
  const junoCounts = [junoHeard.whistlers, junoHeard.sferics].map((count) =>
    count.toLocaleString(INTL_LOCALE[locale])
  );
  const junoPage = link(JUPITER_LIGHTNING.page, 'NASA');
  sections.push(
    docSection(
      'lightning',
      L({
        en: 'Lightning, on Earth and on Jupiter',
        fr: 'La foudre, sur Terre et sur Jupiter',
        es: 'Los rayos, en la Tierra y en Júpiter',
        'pt-BR': 'Os raios, na Terra e em Júpiter',
      }),
      `<p>${L({
        en: `The map of the Earth is the average of ${boltYears[0]} to ${boltYears[1]} in ${boltBase}, read on ${boltRead}: the flashes heard by radio antennas on the ground, both those that strike the ground and those that stay in the clouds. They miss some: about ${boltHeard} a second, against ${boltYears[2]} seen by satellites (${boltRate}). The sparks are drawn at random from this map. Other facts: ${boltFacts}.`,
        fr: `La carte de la Terre est la moyenne de ${boltYears[0]} à ${boltYears[1]} de ${boltBase}, lu le ${boltRead} : les éclairs entendus par des antennes radio au sol, ceux qui touchent le sol et ceux qui restent dans les nuages. Elles en manquent : environ ${boltHeard} par seconde, contre ${boltYears[2]} vus par les satellites (${boltRate}). Les étincelles sont tirées au hasard d’après cette carte. Autres faits : ${boltFacts}.`,
        es: `El mapa de la Tierra es el promedio de ${boltYears[0]} a ${boltYears[1]} de ${boltBase}, leído el ${boltRead}: los rayos oídos por antenas de radio en el suelo, tanto los que llegan al suelo como los que se quedan en las nubes. Se les escapan algunos: unos ${boltHeard} por segundo, frente a ${boltYears[2]} vistos por los satélites (${boltRate}). Las chispas se dibujan al azar según este mapa. Otros datos: ${boltFacts}.`,
        'pt-BR': `O mapa da Terra é a média de ${boltYears[0]} a ${boltYears[1]} de ${boltBase}, lido em ${boltRead}: os raios ouvidos por antenas de rádio no chão, tanto os que atingem o chão quanto os que ficam nas nuvens. Elas perdem alguns: cerca de ${boltHeard} por segundo, contra ${boltYears[2]} vistos pelos satélites (${boltRate}). As faíscas são sorteadas a partir desse mapa. Outros fatos: ${boltFacts}.`,
      })}</p><p>${L({
        en: `For Jupiter, Juno heard ${junoCounts[0]} whistles and ${junoCounts[1]} crackles. Galaxy reads their places on the map printed in ${junoBase}; where marks overlap, one can stand for several. Lightning there is most often seen near the poles (${junoPage}).`,
        fr: `Pour Jupiter, Juno a entendu ${junoCounts[0]} sifflements et ${junoCounts[1]} craquements. Galaxy lit leurs places sur la carte imprimée dans ${junoBase} ; là où des marques se recouvrent, une seule peut en valoir plusieurs. La foudre s’y voit le plus souvent près des pôles (${junoPage}).`,
        es: `En Júpiter, Juno oyó ${junoCounts[0]} silbidos y ${junoCounts[1]} chasquidos. Galaxy lee sus lugares en el mapa impreso en ${junoBase}; donde las marcas se superponen, una puede valer por varias. Allí los rayos se ven sobre todo cerca de los polos (${junoPage}).`,
        'pt-BR': `Em Júpiter, a Juno ouviu ${junoCounts[0]} assobios e ${junoCounts[1]} estalos. O Galaxy lê seus lugares no mapa impresso em ${junoBase}; onde as marcas se sobrepõem, uma pode valer por várias. Lá os raios são vistos principalmente perto dos polos (${junoPage}).`,
      })}</p>`
    )
  );
  const { pages: jetPages, papers: jetPapers } = ICE_JET_FILE;
  const jetMap = link(jetPages.map, 'PIA17188');
  const jetRead = formatIsoDay(
    ICE_JET_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const jetCount = jetsOf(ICE_JET_FILE).length.toLocaleString(
    INTL_LOCALE[locale]
  );
  const jetFit = ICE_JET_FILE.enceladus.alignmentKm.toLocaleString(
    INTL_LOCALE[locale]
  );
  const jetPulse = link(jetPapers.brightness, 'Sharma et al., 2023');
  const jetTriton = `${link(jetPages.triton, 'NASA/JPL')}, ${link(jetPapers.triton, 'Hofgartner et al., 2022')}`;
  const jetEuropa = `${link(jetPages.hubble, 'NASA/ESA')}, ${link(jetPapers.europa, 'McGrath & Sparks, 2017')}, ${link(jetPages.galileo, 'NASA 1')}, ${link(jetPages.webb, 'NASA 2')}, ${link(jetPages.doubt, 'SwRI, 2026')}`;
  sections.push(
    docSection(
      'ice-jets',
      L({
        en: 'The geysers of the icy worlds',
        fr: 'Les geysers des mondes glacés',
        es: 'Los géiseres de los mundos helados',
        'pt-BR': 'Os gêiseres dos mundos gelados',
      }),
      `<p>${L({
        en: `Enceladus: the places of ${jetCount} geysers are read on NASA’s map ${jetMap} (NASA/JPL-Caltech/Space Science Institute), on ${jetRead}. A script finds each circle on the picture, then fits the map to the image of Enceladus that Galaxy shows; what is left between the two is about ${jetFit} km. The size of a circle is the uncertainty given by the map. The height of the rays is chosen by Galaxy, and the map does not say how the jets lean. That the plume holds about four times more ice when the moon is farthest from Saturn comes from ${jetPulse}.`,
        fr: `Encelade : les places de ${jetCount} geysers sont lues sur la carte ${jetMap} de la NASA (NASA/JPL-Caltech/Space Science Institute), le ${jetRead}. Un script retrouve chaque cercle sur l’image, puis cale la carte sur l’image d’Encelade que montre Galaxy ; il reste environ ${jetFit} km d’écart entre les deux. La taille d’un cercle est l’incertitude donnée par la carte. La hauteur des traits est choisie par Galaxy, et la carte ne dit pas comment les jets penchent. Que le panache contienne environ quatre fois plus de glace quand la lune est au plus loin de Saturne vient de ${jetPulse}.`,
        es: `Encélado: los lugares de ${jetCount} géiseres se leen en el mapa ${jetMap} de la NASA (NASA/JPL-Caltech/Space Science Institute), el ${jetRead}. Un programa encuentra cada círculo en la imagen y luego ajusta el mapa a la imagen de Encélado que muestra Galaxy; entre ambos queda una diferencia de unos ${jetFit} km. El tamaño de un círculo es la incertidumbre que da el mapa. La altura de los rayos la elige Galaxy, y el mapa no dice cómo se inclinan los chorros. Que el penacho contenga unas cuatro veces más hielo cuando la luna está más lejos de Saturno procede de ${jetPulse}.`,
        'pt-BR': `Encélado: os lugares de ${jetCount} gêiseres são lidos no mapa ${jetMap} da NASA (NASA/JPL-Caltech/Space Science Institute), em ${jetRead}. Um programa encontra cada círculo na imagem e depois ajusta o mapa à imagem de Encélado que o Galaxy mostra; resta entre os dois uma diferença de cerca de ${jetFit} km. O tamanho de um círculo é a incerteza dada pelo mapa. A altura dos raios é escolhida pelo Galaxy, e o mapa não diz como os jatos se inclinam. Que a pluma contenha cerca de quatro vezes mais gelo quando a lua está mais longe de Saturno vem de ${jetPulse}.`,
      })}</p><p>${L({
        en: `Triton: the two plumes stand where the IAU names them; their height and the trail come from ${jetTriton}. Europa: nobody has confirmed a geyser there. The two suspected places and what is known of them come from ${jetEuropa}.`,
        fr: `Triton : les deux panaches sont là où l’UAI les nomme ; leur hauteur et la traînée viennent de ${jetTriton}. Europe : personne n’y a confirmé de geyser. Les deux endroits soupçonnés, et ce qu’on en sait, viennent de ${jetEuropa}.`,
        es: `Tritón: los dos penachos están donde la UAI los nombra; su altura y la estela proceden de ${jetTriton}. Europa: nadie ha confirmado allí un géiser. Los dos lugares sospechosos, y lo que se sabe de ellos, proceden de ${jetEuropa}.`,
        'pt-BR': `Tritão: as duas plumas estão onde a UAI as nomeia; sua altura e o rastro vêm de ${jetTriton}. Europa: ninguém confirmou um gêiser ali. Os dois lugares suspeitos, e o que se sabe deles, vêm de ${jetEuropa}.`,
      })}</p>`
    )
  );
  const { counts: bornCounts, source: bornSource } = NEW_CRATER_FILE;
  const bornList = link(bornSource.url, bornSource.title);
  const bornLicence = link(bornSource.licenceUrl, bornSource.licence);
  const bornRate = link(NEW_CRATER_FILE.pages.rate, 'Zenhäusern et al., 2024');
  const bornNasa = `${link(NEW_CRATER_FILE.pages.december, 'NASA 1')}, ${link(NEW_CRATER_FILE.pages.weather, 'NASA 2')}`;
  const bornRead = formatIsoDay(
    NEW_CRATER_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const bornListed = bornCounts.catalogue.toLocaleString(INTL_LOCALE[locale]);
  sections.push(
    docSection(
      'mars-new-craters',
      L({
        en: 'The new craters of Mars',
        fr: 'Les cratères neufs de Mars',
        es: 'Los cráteres nuevos de Marte',
        'pt-BR': 'As crateras novas de Marte',
      }),
      `<p>${L({
        en: `The list is ${bornList} (${bornSource.publisher}), ${bornLicence}, read on ${bornRead}: ${bornListed} places, ${bornCounts.clusters} of them swarms of holes dug by one stone. For a swarm, the width is that of the single hole it would have dug whole. Galaxy corrects one latitude mistyped by one degree, and gives no date to ${bornCounts.undated} craters whose row names photos of another place.`,
        fr: `La liste est ${bornList} (${bornSource.publisher}), ${bornLicence}, lue le ${bornRead} : ${bornListed} lieux, dont ${bornCounts.clusters} essaims de trous creusés par une même pierre. Pour un essaim, la largeur est celle du trou unique qu’elle aurait fait entière. Galaxy corrige une latitude fausse d’un degré par faute de frappe, et ne donne pas de date à ${bornCounts.undated} cratères dont la ligne cite des photos d’un autre endroit.`,
        es: `La lista es ${bornList} (${bornSource.publisher}), ${bornLicence}, leída el ${bornRead}: ${bornListed} lugares, de ellos ${bornCounts.clusters} enjambres de agujeros abiertos por una misma piedra. En un enjambre, el ancho es el del agujero único que habría abierto entera. Galaxy corrige una latitud errónea en un grado por una errata, y no da fecha a ${bornCounts.undated} cráteres cuya fila cita fotos de otro lugar.`,
        'pt-BR': `A lista é ${bornList} (${bornSource.publisher}), ${bornLicence}, lida em ${bornRead}: ${bornListed} lugares, dos quais ${bornCounts.clusters} enxames de buracos abertos por uma mesma pedra. Num enxame, a largura é a do buraco único que ela teria aberto inteira. O Galaxy corrige uma latitude errada em um grau por erro de digitação, e não dá data a ${bornCounts.undated} crateras cuja linha cita fotos de outro lugar.`,
      })}</p><p>${L({
        en: `The crater of 24 December 2021 is not in it: its numbers, and those of the crater of March 2012, come from two pages (${bornNasa}). The number of holes dug each year is that of ${bornRate}. The photos are from the HiRISE camera of the MRO probe, in the public domain; Galaxy read on them the exact place of the craters to see up close.`,
        fr: `Le cratère du 24 décembre 2021 n’y est pas : ses nombres, et ceux du cratère de mars 2012, viennent de deux pages (${bornNasa}). Le nombre de trous creusés par an est celui de ${bornRate}. Les photos sont de l’appareil HiRISE de la sonde MRO, dans le domaine public ; Galaxy y a lu la place exacte des cratères à voir de près.`,
        es: `El cráter del 24 de diciembre de 2021 no figura en ella: sus números, y los del cráter de marzo de 2012, proceden de dos páginas (${bornNasa}). El número de agujeros abiertos cada año es el de ${bornRate}. Las fotos son de la cámara HiRISE de la sonda MRO, de dominio público; Galaxy leyó en ellas el lugar exacto de los cráteres que se ven de cerca.`,
        'pt-BR': `A cratera de 24 de dezembro de 2021 não está nela: seus números, e os da cratera de março de 2012, vêm de duas páginas (${bornNasa}). O número de buracos abertos por ano é o de ${bornRate}. As fotos são da câmera HiRISE da sonda MRO, em domínio público; o Galaxy leu nelas o lugar exato das crateras para ver de perto.`,
      })}</p>`
    )
  );
  const [moonAll, moonShallow, moonNests, moonCrashes, marsAll, marsPlaced] = [
    MOON_QUAKES.counts.all,
    MOON_QUAKES.shallow.length,
    MOON_QUAKES.nests.length,
    MOON_QUAKES.crashes.length,
    MARS_QUAKES.counts.all,
    MARS_QUAKES.quakes.length,
  ].map(fireballCount);
  const [moonLink, marsLink] = [MOON_QUAKES, MARS_QUAKES].map(({ source }) =>
    link(source.url, source.title)
  );
  const [moonRead, marsRead] = [MOON_QUAKES, MARS_QUAKES].map(({ retrieved }) =>
    formatIsoDay(retrieved, locale, INTL_LOCALE[locale])
  );
  const marsCite = escapeHtml(MARS_QUAKES.source.publisher);
  const quakeDepth = MOON_QUAKES.shallowDepthKm;
  sections.push(
    docSection(
      'quakes',
      L({
        en: 'Quakes of the Moon and Mars',
        fr: 'Les séismes de la Lune et de Mars',
        es: 'Los sismos de la Luna y de Marte',
        'pt-BR': 'Os tremores da Lua e de Marte',
      }),
      `<p>${L({
        en: `For the Moon, the record is the ${moonLink} of NASA (public domain, read on ${moonRead}): ${moonAll} tremors. Galaxy draws the ones with a published place: ${moonShallow} shallow quakes, ${moonNests} deep nests and ${moonCrashes} craft dropped on purpose. The depth of the shallow quakes was not measured, the source assumes ${quakeDepth} km, so they are drawn on the ground; the deep nests are drawn at their published depth, with its margin in the card. We checked each dropped craft against the spot later photographed from orbit: none is more than 15 km off.`,
        fr: `Pour la Lune, le relevé est l’${moonLink} de la NASA (domaine public, lu le ${moonRead}) : ${moonAll} secousses. Galaxy dessine celles dont le lieu est publié : ${moonShallow} séismes peu profonds, ${moonNests} foyers profonds et ${moonCrashes} engins lâchés exprès. La profondeur des séismes peu profonds n’a pas été mesurée, la source la suppose de ${quakeDepth} km : ils sont donc dessinés au sol. Les foyers profonds sont dessinés à leur profondeur publiée, et la fiche donne sa marge. Nous avons comparé chaque engin lâché avec l’endroit photographié plus tard depuis l’orbite : aucun n’est à plus de 15 km.`,
        es: `Para la Luna, el registro es el ${moonLink} de la NASA (dominio público, leído el ${moonRead}): ${moonAll} sacudidas. Galaxy dibuja las que tienen un lugar publicado: ${moonShallow} sismos poco profundos, ${moonNests} focos profundos y ${moonCrashes} aparatos lanzados a propósito. La profundidad de los sismos poco profundos no se midió, la fuente la supone de ${quakeDepth} km: por eso se dibujan en el suelo. Los focos profundos se dibujan a su profundidad publicada, y la ficha da su margen. Comparamos cada aparato lanzado con el lugar fotografiado más tarde desde la órbita: ninguno está a más de 15 km.`,
        'pt-BR': `Para a Lua, o registro é o ${moonLink} da NASA (domínio público, lido em ${moonRead}): ${moonAll} tremores. O Galaxy desenha os que têm um lugar publicado: ${moonShallow} tremores pouco profundos, ${moonNests} focos profundos e ${moonCrashes} aparelhos derrubados de propósito. A profundidade dos tremores pouco profundos não foi medida, a fonte a supõe de ${quakeDepth} km: por isso são desenhados no solo. Os focos profundos são desenhados na sua profundidade publicada, e a ficha dá a margem. Comparamos cada aparelho derrubado com o lugar fotografado mais tarde da órbita: nenhum está a mais de 15 km.`,
      })}</p><p>${L({
        en: `For Mars, the record is the ${marsLink} (${marsCite}, 2023; read on ${marsRead}): ${marsAll} tremors, ${marsPlaced} of them with a place. It declares no licence and asks to be cited. When only the direction of a quake is known, the source writes the position of the lander: Galaxy leaves those out. When a probe photographed the crater of a fallen stone, the point is the crater, and the empty circle is where the seismometer had placed it.`,
        fr: `Pour Mars, le relevé est le ${marsLink} (${marsCite}, 2023 ; lu le ${marsRead}) : ${marsAll} secousses, dont ${marsPlaced} ont un lieu. Il ne déclare pas de licence et demande à être cité. Quand on ne connaît que la direction d’un séisme, la source écrit la position de l’atterrisseur : Galaxy ne les dessine pas. Quand une sonde a photographié le cratère d’une pierre tombée, le point est le cratère, et le rond vide l’endroit où le sismomètre l’avait placée.`,
        es: `Para Marte, el registro es el ${marsLink} (${marsCite}, 2023; leído el ${marsRead}): ${marsAll} sacudidas, ${marsPlaced} de ellas con un lugar. No declara licencia y pide que se lo cite. Cuando solo se conoce la dirección de un sismo, la fuente escribe la posición del módulo: Galaxy no los dibuja. Cuando una sonda fotografió el cráter de una piedra caída, el punto es el cráter, y el círculo vacío es donde la había situado el sismómetro.`,
        'pt-BR': `Para Marte, o registro é o ${marsLink} (${marsCite}, 2023; lido em ${marsRead}): ${marsAll} tremores, ${marsPlaced} deles com um lugar. Ele não declara licença e pede para ser citado. Quando só se conhece a direção de um tremor, a fonte escreve a posição do módulo: o Galaxy não os desenha. Quando uma sonda fotografou a cratera de uma pedra caída, o ponto é a cratera, e o círculo vazio é onde o sismômetro a havia situado.`,
      })}</p>`
    )
  );

  const stormLink = link(
    CYCLONE_FILE.source.url,
    `${escapeHtml(CYCLONE_FILE.source.title)}, ${escapeHtml(CYCLONE_FILE.source.publisher)}`
  );
  const stormAgencies = escapeHtml(CYCLONE_FILE.source.agencies);
  const stormCount = fireballCount(CYCLONE_FILE.storms.length);
  const stormRead = formatIsoDay(
    CYCLONE_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  const stormScale = link(CYCLONE_FILE.scale, 'Saffir-Simpson');
  const stormPaper = link(
    'https://doi.org/10.1175/2009BAMS2755.1',
    'Knapp et al. 2010'
  );
  sections.push(
    docSection(
      'cyclones',
      L({
        en: 'Hurricanes, typhoons and cyclones',
        fr: 'Ouragans, typhons et cyclones',
        es: 'Huracanes, tifones y ciclones',
        'pt-BR': 'Furacões, tufões e ciclones',
      }),
      `<p>${L({
        en: `An optional layer of the Earth events, off by default. The ${stormCount} storms that have reached hurricane force since 2000 come from ${stormLink} (Gahtan et al. 2024, ${stormPaper}), in the public domain, read on ${stormRead}. We keep only the values of the American services (${stormAgencies}): their wind is averaged over one minute, and other services average it over ten, which gives lower numbers. Mixing them would make two storms impossible to compare. The category is that of the American ${stormScale} scale, used here for every ocean. The route has one point every six hours; between two points, the position is drawn in a straight line. Storms of the latest seasons are still provisional, and each one says so. The record starts in 2000 because the daily satellite photographs of the clouds start that year.`,
        fr: `Une couche facultative des événements terrestres, éteinte par défaut. Les ${stormCount} tempêtes qui ont atteint la force d’un ouragan depuis 2000 viennent d’${stormLink} (Gahtan et al. 2024, ${stormPaper}), dans le domaine public, lu le ${stormRead}. Nous ne gardons que les valeurs des services américains (${stormAgencies}) : leur vent est une moyenne sur une minute, et d’autres services font la moyenne sur dix, ce qui donne des nombres plus petits. Les mélanger empêcherait de comparer deux tempêtes. La catégorie est celle de l’échelle américaine de ${stormScale}, employée ici pour tous les océans. La route a un point toutes les six heures ; entre deux points, la position est tracée en ligne droite. Les tempêtes des dernières saisons sont encore provisoires, et chacune le dit. Le relevé commence en 2000 parce que les photos quotidiennes des nuages commencent cette année-là.`,
        es: `Una capa opcional de los eventos terrestres, apagada por defecto. Las ${stormCount} tormentas que alcanzaron la fuerza de un huracán desde 2000 proceden de ${stormLink} (Gahtan et al. 2024, ${stormPaper}), de dominio público, leído el ${stormRead}. Solo conservamos los valores de los servicios estadounidenses (${stormAgencies}): su viento es una media de un minuto, y otros servicios hacen la media de diez, lo que da números más bajos. Mezclarlos impediría comparar dos tormentas. La categoría es la de la escala estadounidense de ${stormScale}, usada aquí para todos los océanos. La ruta tiene un punto cada seis horas; entre dos puntos, la posición se traza en línea recta. Las tormentas de las últimas temporadas aún son provisionales, y cada una lo dice. El registro empieza en 2000 porque las fotos diarias de las nubes empiezan ese año.`,
        'pt-BR': `Uma camada opcional dos eventos terrestres, desligada por padrão. As ${stormCount} tempestades que atingiram a força de um furacão desde 2000 vêm de ${stormLink} (Gahtan et al. 2024, ${stormPaper}), em domínio público, lido em ${stormRead}. Mantemos só os valores dos serviços americanos (${stormAgencies}): o vento deles é uma média de um minuto, e outros serviços fazem a média de dez, o que dá números menores. Misturá-los impediria comparar duas tempestades. A categoria é a da escala americana de ${stormScale}, usada aqui para todos os oceanos. A rota tem um ponto a cada seis horas; entre dois pontos, a posição é traçada em linha reta. As tempestades das últimas temporadas ainda são provisórias, e cada uma o diz. O registro começa em 2000 porque as fotos diárias das nuvens começam nesse ano.`,
      })}</p>`
    )
  );

  const craterRows = CRATER_FILE.craters.map(decodeCrater);
  const [craterAll, craterBoth, craterHand, craterAlone, craterCoarse] = [
    craterRows.length,
    CRATER_FILE.confirmed,
    CRATER_FILE.settled,
    CRATER_FILE.alone,
    craterRows.filter(({ coarse }) => coarse).length,
  ].map(fireballCount);
  const craterLink = link(
    CRATER_FILE.source.url,
    escapeHtml(CRATER_FILE.source.publisher)
  );
  const craterLicence = link(
    CRATER_FILE.source.licenceUrl,
    escapeHtml(CRATER_FILE.source.licence)
  );
  const [craterNasa, craterWiki] = CRATER_FILE.positions.map(
    ({ url, publisher }) => link(url, escapeHtml(publisher))
  );
  const craterRead = formatIsoDay(
    CRATER_FILE.retrieved,
    locale,
    INTL_LOCALE[locale]
  );
  sections.push(
    docSection(
      'impact-craters',
      L({
        en: 'Impact craters of the Earth',
        fr: 'Les cratères d’impact de la Terre',
        es: 'Los cráteres de impacto de la Tierra',
        'pt-BR': 'As crateras de impacto da Terra',
      }),
      `<p>${L({
        en: `An optional layer of the Earth events, off by default. The ${craterAll} craters proven to be impacts, with their size, age and rock, come from ${craterLink}, shared under ${craterLicence} and read on ${craterRead}. We checked each position against two other lists, ${craterNasa} and ${craterWiki}: ${craterBoth} are confirmed by two of the three, ${craterHand} were settled one by one (the article swaps two longitudes and misses a digit), and ${craterAlone} rest on the article alone. Seen from close by, the circle has the published diameter of the crater, which is often that of the hole at its birth, before wear. ${craterCoarse} craters under 5 km wide have a position rounded to about two kilometres: we draw a mark there, not their edge. An age marked “to be confirmed” is one the authors themselves doubt.`,
        fr: `Une couche facultative des événements terrestres, éteinte par défaut. Les ${craterAll} cratères dont l’origine est prouvée, avec leur taille, leur âge et leur roche, viennent de ${craterLink}, partagé sous licence ${craterLicence} et lu le ${craterRead}. Nous avons comparé chaque lieu à deux autres listes, ${craterNasa} et ${craterWiki} : ${craterBoth} sont confirmés par deux des trois, ${craterHand} ont été tranchés un par un (l’article échange deux longitudes et oublie un chiffre), et ${craterAlone} reposent sur l’article seul. De près, le cercle a le diamètre publié du cratère, souvent celui du trou à sa naissance, avant l’usure. ${craterCoarse} cratères de moins de 5 km ont un lieu arrondi à deux kilomètres environ : nous y mettons un repère, pas leur bord. Un âge « à confirmer » est un âge dont les auteurs doutent eux-mêmes.`,
        es: `Una capa opcional de los eventos terrestres, apagada por defecto. Los ${craterAll} cráteres cuyo origen está probado, con su tamaño, su edad y su roca, proceden de ${craterLink}, compartido con licencia ${craterLicence} y leído el ${craterRead}. Comparamos cada lugar con otras dos listas, ${craterNasa} y ${craterWiki}: ${craterBoth} están confirmados por dos de las tres, ${craterHand} se decidieron uno por uno (el artículo intercambia dos longitudes y olvida una cifra), y ${craterAlone} se apoyan solo en el artículo. De cerca, el círculo tiene el diámetro publicado del cráter, a menudo el del agujero al nacer, antes del desgaste. ${craterCoarse} cráteres de menos de 5 km tienen un lugar redondeado a unos dos kilómetros: ponemos una marca, no su borde. Una edad «por confirmar» es una edad de la que dudan los propios autores.`,
        'pt-BR': `Uma camada opcional dos eventos terrestres, desligada por padrão. As ${craterAll} crateras cuja origem está comprovada, com seu tamanho, sua idade e sua rocha, vêm de ${craterLink}, compartilhado sob licença ${craterLicence} e lido em ${craterRead}. Comparamos cada lugar com duas outras listas, ${craterNasa} e ${craterWiki}: ${craterBoth} são confirmadas por duas das três, ${craterHand} foram decididas uma a uma (o artigo troca duas longitudes e esquece um algarismo), e ${craterAlone} se apoiam só no artigo. De perto, o círculo tem o diâmetro publicado da cratera, muitas vezes o do buraco ao nascer, antes do desgaste. ${craterCoarse} crateras com menos de 5 km têm um lugar arredondado a cerca de dois quilômetros: colocamos uma marca, não a borda. Uma idade “a confirmar” é uma idade de que os próprios autores duvidam.`,
      })}</p>`
    )
  );

  const routeLinks = [
    ...new Map(
      ROUTES.routes.map((r) => [
        r.source.url,
        link(r.source.url, r.source.label),
      ])
    ).values(),
  ].join(' ; ');
  const walkLinks = [
    ...new Map(
      WALKS.walks.map((walk) => [
        walk.source.url,
        link(walk.source.url, `${walk.mission}, ${walk.source.label}`),
      ])
    ).values(),
  ].join(' ; ');
  const walksRead = escapeHtml(WALKS.walks[0]!.asOf);
  const walkSpeed = new Intl.NumberFormat(locale).format(WALK_MPS);
  const routesRead = escapeHtml(ROUTES.routes[0]!.asOf);
  sections.push(
    docSection(
      'rover-routes',
      L({
        en: 'The routes of the Mars rovers, and the walks and drives on the Moon',
        fr: 'Les routes des rovers sur Mars, les pas et les voitures sur la Lune',
        es: 'Las rutas de los róveres en Marte, los pasos y los coches en la Luna',
        'pt-BR': 'As rotas dos rovers em Marte, os passos e os carros na Lua',
      }),
      `<p>${L({
        en: `An optional layer, off by default. The routes of Spirit, Opportunity, Curiosity, Perseverance and the helicopter Ingenuity are the ones NASA publishes, and that of China’s rover Zhurong comes from a study: ${routeLinks}. Those of Spirit and Opportunity were corrected by their team, which compared the pictures taken on the ground with those taken from orbit. They were read on ${routesRead}; Curiosity and Perseverance keep driving, so their lines stop there. Each line is simplified by one metre at most, and stops at the date of the scene, at the last position known on that day. The distance is the published one for Curiosity, Perseverance and Ingenuity; for Spirit and Opportunity it is the length of the line, a little shorter than what the wheels counted when they slipped. The study gives the place of Zhurong at the end of 34 days, over its first two months, in metres from its lander: Galaxy starts from the lander, visible on the picture taken on 6 June 2021, and joins these places with straight lines. The rest of its route has only been published as a drawing. The rovers themselves are not drawn: they are far too small to be seen from above.`,
        fr: `Une couche facultative, éteinte par défaut. Les routes de Spirit, Opportunity, Curiosity, Perseverance et de l’hélicoptère Ingenuity sont celles que la NASA publie, et celle du rover chinois Zhurong vient d’une étude : ${routeLinks}. Celles de Spirit et d’Opportunity ont été corrigées par leur équipe, qui a comparé les images prises au sol à celles prises depuis l’orbite. Elles ont été lues le ${routesRead} ; Curiosity et Perseverance roulent encore, leurs lignes s’arrêtent donc là. Chaque ligne est simplifiée d’un mètre au plus, et s’arrête à la date de la scène, à la dernière position connue ce jour-là. La distance est celle qui est publiée pour Curiosity, Perseverance et Ingenuity ; pour Spirit et Opportunity, c’est la longueur de la ligne, un peu plus courte que ce que les roues ont compté en patinant. L’étude donne la place de Zhurong à la fin de 34 journées, pendant ses deux premiers mois, en mètres depuis son atterrisseur : Galaxy part de l’atterrisseur, visible sur l’image du 6 juin 2021, et relie ces endroits par des lignes droites. La suite de sa route n’a été publiée que sous forme de dessin. Les rovers eux-mêmes ne sont pas dessinés : ils sont bien trop petits pour être vus d’en haut.`,
        es: `Una capa opcional, apagada por defecto. Las rutas de Spirit, Opportunity, Curiosity, Perseverance y del helicóptero Ingenuity son las que publica la NASA, y la del róver chino Zhurong procede de un estudio: ${routeLinks}. Las de Spirit y Opportunity fueron corregidas por su equipo, que comparó las imágenes tomadas en el suelo con las tomadas desde la órbita. Se leyeron el ${routesRead}; Curiosity y Perseverance siguen rodando, así que sus líneas terminan ahí. Cada línea se simplifica en un metro como máximo y se detiene en la fecha de la escena, en la última posición conocida ese día. La distancia es la publicada para Curiosity, Perseverance e Ingenuity; para Spirit y Opportunity es la longitud de la línea, algo menor que lo que contaron las ruedas al patinar. El estudio da el lugar de Zhurong al final de 34 jornadas, durante sus dos primeros meses, en metros desde su módulo de aterrizaje: Galaxy parte del módulo, visible en la imagen del 6 de junio de 2021, y une esos lugares con líneas rectas. El resto de su ruta solo se ha publicado como dibujo. Los róveres no se dibujan: son demasiado pequeños para verse desde arriba.`,
        'pt-BR': `Uma camada opcional, desligada por padrão. As rotas do Spirit, do Opportunity, do Curiosity, do Perseverance e do helicóptero Ingenuity são as que a NASA publica, e a do rover chinês Zhurong vem de um estudo: ${routeLinks}. As do Spirit e do Opportunity foram corrigidas por sua equipe, que comparou as imagens feitas no solo com as feitas da órbita. Foram lidas em ${routesRead}; o Curiosity e o Perseverance ainda rodam, então suas linhas param ali. Cada linha é simplificada em no máximo um metro e para na data da cena, na última posição conhecida naquele dia. A distância é a publicada para o Curiosity, o Perseverance e o Ingenuity; para o Spirit e o Opportunity é o comprimento da linha, um pouco menor do que as rodas contaram ao patinar. O estudo dá o lugar do Zhurong no fim de 34 dias, durante seus dois primeiros meses, em metros a partir do módulo de pouso: o Galaxy parte do módulo, visível na imagem de 6 de junho de 2021, e une esses lugares com linhas retas. O resto da rota só foi publicado como desenho. Os rovers não são desenhados: são pequenos demais para serem vistos de cima.`,
      })}</p>
<p>${L({
        en: `On the Moon, the same layer shows where the astronauts of the six Apollo landings stood, and when, and where the cars of Apollo 15, 16 and 17 drove: ${walkLinks}. The team of the LROC camera worked it out from the photos, the films and the words of the missions (Gonzales et al., 2019, Lunar and Planetary Science Conference 50, abstract 3089). The times of Jim Irwin on his second outing are missing from what it published. The car has a point every few seconds, and Galaxy keeps those needed to find it again to within 1.5 m. When an astronaut is in the car, only the car is shown. The Soviet Lunokhod rovers and the Chinese Yutu rovers also drove on the Moon; we found no dated table of their positions that could be used, only maps. Mission times become dates with the timelines of NASA’s “Apollo by the Numbers” (SP-4029). Between two places Galaxy draws a straight line, and supposes that each astronaut leaves as late as possible, at ${walkSpeed} m per second: the real path is not known. Read on ${walksRead}.`,
        fr: `Sur la Lune, la même couche montre où se tenaient les astronautes des six missions Apollo qui se sont posées, et quand, et où roulaient les voitures d’Apollo 15, 16 et 17 : ${walkLinks}. L’équipe de la caméra LROC l’a établi d’après les photos, les films et les paroles des missions (Gonzales et al., 2019, Lunar and Planetary Science Conference 50, résumé 3089). Les heures de Jim Irwin pendant sa deuxième sortie manquent dans ce qu’elle a publié. La voiture a un point toutes les quelques secondes, et Galaxy garde ceux qu’il faut pour la retrouver à 1,5 m près. Quand un astronaute est à bord, seule la voiture est montrée. Les Lunokhod soviétiques et les Yutu chinois ont aussi roulé sur la Lune ; nous n’avons trouvé aucun tableau daté et utilisable de leurs positions, seulement des cartes. Les heures de mission deviennent des dates grâce aux chronologies d’« Apollo by the Numbers » de la NASA (SP-4029). Entre deux endroits, Galaxy trace une ligne droite et suppose que chaque astronaute part le plus tard possible, à ${walkSpeed} m par seconde : le vrai chemin n’est pas connu. Lu le ${walksRead}.`,
        es: `En la Luna, la misma capa muestra dónde estaban los astronautas de los seis alunizajes del Apolo, y cuándo, y por dónde rodaron los coches de Apolo 15, 16 y 17: ${walkLinks}. El equipo de la cámara LROC lo estableció a partir de las fotos, las películas y las palabras de las misiones (Gonzales et al., 2019, Lunar and Planetary Science Conference 50, resumen 3089). Las horas de Jim Irwin en su segunda salida faltan en lo que publicó. El coche tiene un punto cada pocos segundos, y Galaxy conserva los necesarios para volver a situarlo con 1,5 m de margen. Cuando un astronauta va a bordo, solo se muestra el coche. Los Lunokhod soviéticos y los Yutu chinos también rodaron por la Luna; no hemos encontrado ninguna tabla fechada y utilizable de sus posiciones, solo mapas. Las horas de misión se convierten en fechas con las cronologías de «Apollo by the Numbers» de la NASA (SP-4029). Entre dos lugares, Galaxy traza una línea recta y supone que cada astronauta sale lo más tarde posible, a ${walkSpeed} m por segundo: el camino real no se conoce. Leído el ${walksRead}.`,
        'pt-BR': `Na Lua, a mesma camada mostra onde estavam os astronautas dos seis pousos da Apollo, e quando, e por onde andaram os carros da Apollo 15, 16 e 17: ${walkLinks}. A equipe da câmera LROC estabeleceu isso a partir das fotos, dos filmes e das falas das missões (Gonzales et al., 2019, Lunar and Planetary Science Conference 50, resumo 3089). Os horários de Jim Irwin na segunda saída faltam no que ela publicou. O carro tem um ponto a cada poucos segundos, e o Galaxy guarda os necessários para reencontrá-lo com 1,5 m de margem. Quando um astronauta está a bordo, só o carro é mostrado. Os Lunokhod soviéticos e os Yutu chineses também andaram na Lua; não encontramos nenhuma tabela datada e utilizável das posições deles, só mapas. Os horários da missão viram datas com as cronologias de “Apollo by the Numbers” da NASA (SP-4029). Entre dois lugares, o Galaxy traça uma linha reta e supõe que cada astronauta sai o mais tarde possível, a ${walkSpeed} m por segundo: o caminho real não é conhecido. Lido em ${walksRead}.`,
      })}</p>`
    )
  );

  // Viking 2 est à part : l'image livrée est voilée, l'engin ne s'y reconnaît pas.
  const moved = (['moon', 'mars'] as const).flatMap((world) =>
    landingSitesOf(world).filter((s) => s.movedM && s.name !== 'Viking 2')
  );
  const metres = (n: number): string => new Intl.NumberFormat(locale).format(n);
  const [nearest, farthest] = [
    Math.min(...moved.map((s) => s.movedM!)),
    Math.max(...moved.map((s) => s.movedM!)),
  ].map(metres);
  const movedNames = escapeHtml(moved.map((s) => s.name).join(', '));
  const landerLinks = [
    ...new Map(
      moved.map((s) => [s.source.url, link(s.source.url, s.source.label)])
    ).values(),
  ].join(' ; ');
  sections.push(
    docSection(
      'landers',
      L({
        en: 'Where the landers stand',
        fr: 'Où sont les engins posés',
        es: 'Dónde están las naves posadas',
        'pt-BR': 'Onde estão as naves pousadas',
      }),
      `<p>${L({
        en: `The landing sites of the Moon and Mars come from tables published by NASA, from the routes of the rovers and from studies; each site names its source on its card. A published point can miss the lander you see in the picture, because the picture was not positioned in quite the same way. For ${moved.length} of them (${movedNames}), we therefore read the position on the picture itself, where a pale body and its shadow stand out, from ${nearest} to ${farthest} m from the published point: ${landerLinks}. For Viking 1 and Mars Pathfinder, a view in which the camera team points to the lander was first matched to our picture. Viking 2 cannot be made out in the hazy picture we show: its place comes from that matching alone, to within about thirty metres. The other landers keep their published point, and some pictures were taken before the landing.`,
        fr: `Les sites d’atterrissage de la Lune et de Mars viennent de tableaux publiés par la NASA, des routes des rovers et d’études ; la fiche de chaque site nomme sa source. Un point publié peut tomber à côté de l’engin qu’on voit sur la photo, parce que la photo n’a pas été calée tout à fait de la même façon. Pour ${moved.length} d’entre eux (${movedNames}), nous avons donc lu la position sur la photo elle-même, où un corps clair et son ombre ressortent, de ${nearest} à ${farthest} m du point publié : ${landerLinks}. Pour Viking 1 et Mars Pathfinder, une vue où l’équipe de la caméra désigne l’engin a d’abord été recalée sur notre photo. Viking 2 ne se distingue pas sur la photo voilée que nous montrons : sa place vient de ce seul recalage, à une trentaine de mètres près. Les autres engins gardent leur point publié, et certaines photos datent d’avant l’atterrissage.`,
        es: `Los lugares de aterrizaje de la Luna y de Marte proceden de tablas publicadas por la NASA, de las rutas de los róveres y de estudios; la ficha de cada lugar nombra su fuente. Un punto publicado puede caer al lado de la nave que se ve en la foto, porque la foto no se situó exactamente de la misma manera. Para ${moved.length} de ellos (${movedNames}), leímos pues la posición en la propia foto, donde destacan un cuerpo claro y su sombra, entre ${nearest} y ${farthest} m del punto publicado: ${landerLinks}. Para Viking 1 y Mars Pathfinder, una vista en la que el equipo de la cámara señala la nave se ajustó primero a nuestra foto. Viking 2 no se distingue en la foto velada que mostramos: su lugar procede solo de ese ajuste, con unos treinta metros de margen. Las demás naves conservan su punto publicado, y algunas fotos son anteriores al aterrizaje.`,
        'pt-BR': `Os locais de pouso da Lua e de Marte vêm de tabelas publicadas pela NASA, das rotas dos rovers e de estudos; a ficha de cada local indica a fonte. Um ponto publicado pode cair ao lado da nave que se vê na foto, porque a foto não foi posicionada exatamente do mesmo modo. Para ${moved.length} deles (${movedNames}), lemos então a posição na própria foto, onde se destacam um corpo claro e a sua sombra, entre ${nearest} e ${farthest} m do ponto publicado: ${landerLinks}. Para a Viking 1 e a Mars Pathfinder, uma vista em que a equipe da câmera aponta a nave foi primeiro ajustada à nossa foto. A Viking 2 não se distingue na foto enevoada que mostramos: o seu lugar vem só desse ajuste, com uns trinta metros de margem. As outras naves mantêm o ponto publicado, e algumas fotos são anteriores ao pouso.`,
      })}</p>`
    )
  );

  const linksOf = (shields: boolean): string =>
    [
      ...new Map(
        FRONTIER_VIEWS.filter((v) => !!shieldPlanet(v) === shields)
          .flatMap((v) => FRONTIER_SOURCES[v])
          .map((s) => [s.url, s])
      ).values(),
    ]
      .map((s) => link(s.url, `${s.publisher}, ${s.title}`))
      .join(' ; ');
  const frontierLinks = linksOf(false);
  const shieldLinks = linksOf(true);
  const au = (n: number): string =>
    new Intl.NumberFormat(locale).format(Math.round(n));
  const [shock, heliopause, inner, outer] = [
    SHOCK_AU,
    HELIOPAUSE_AU,
    OORT_INNER_AU,
    OORT_OUTER_AU,
  ].map(au);
  sections.push(
    docSection(
      'frontiers',
      L({
        en: 'The frontiers of the solar system',
        fr: 'Les frontières du Système solaire',
        es: 'Las fronteras del Sistema Solar',
        'pt-BR': 'As fronteiras do Sistema Solar',
      }),
      `<p>${L({
        en: `An optional layer, off by default. The Lagrange points are computed from the position of the planet and the published masses; checked against the real paths, the James Webb telescope circles around L2 and the SOHO observatory around L1. The Sun’s bubble is drawn from the only four crossings ever measured, those of the two Voyager probes, at the place JPL Horizons gives for the probe on that day. Its termination shock is drawn at ${shock} astronomical units and its heliopause at ${heliopause}, the mean of two crossings each: its true shape is unknown. The Oort cloud has never been observed; the widest limits NASA gives are drawn, ${inner} and ${outer} astronomical units. Sources: ${frontierLinks}.`,
        fr: `Une couche facultative, éteinte par défaut. Les points de Lagrange sont calculés à partir de la position de la planète et des masses publiées ; comparés aux trajectoires réelles, le télescope James Webb tourne bien autour de L2 et l’observatoire SOHO autour de L1. La bulle du Soleil est dessinée d’après les quatre seuls passages jamais mesurés, ceux des deux sondes Voyager, à l’endroit que JPL Horizons donne pour la sonde ce jour-là. Le choc terminal est dessiné à ${shock} unités astronomiques et l’héliopause à ${heliopause}, la moyenne de deux passages chacun : leur vraie forme est inconnue. Le nuage d’Oort n’a jamais été observé ; les limites les plus larges que donne la NASA sont dessinées, ${inner} et ${outer} unités astronomiques. Sources : ${frontierLinks}.`,
        es: `Una capa opcional, apagada por defecto. Los puntos de Lagrange se calculan a partir de la posición del planeta y de las masas publicadas; comparados con las trayectorias reales, el telescopio James Webb gira en torno a L2 y el observatorio SOHO en torno a L1. La burbuja del Sol se dibuja a partir de los únicos cuatro cruces medidos, los de las dos sondas Voyager, en el lugar que JPL Horizons da para la sonda ese día. El choque de terminación se dibuja a ${shock} unidades astronómicas y la heliopausa a ${heliopause}, la media de dos cruces cada uno: su forma real se desconoce. La nube de Oort nunca se ha observado; se dibujan los límites más amplios que da la NASA, ${inner} y ${outer} unidades astronómicas. Fuentes: ${frontierLinks}.`,
        'pt-BR': `Uma camada opcional, desligada por padrão. Os pontos de Lagrange são calculados a partir da posição do planeta e das massas publicadas; comparados com as trajetórias reais, o telescópio James Webb gira em torno de L2 e o observatório SOHO em torno de L1. A bolha do Sol é desenhada a partir das únicas quatro travessias já medidas, as das duas sondas Voyager, no lugar que o JPL Horizons dá para a sonda naquele dia. O choque de terminação é desenhado a ${shock} unidades astronômicas e a heliopausa a ${heliopause}, a média de duas travessias cada: sua forma real é desconhecida. A nuvem de Oort nunca foi observada; são desenhados os limites mais amplos que a NASA dá, ${inner} e ${outer} unidades astronômicas. Fontes: ${frontierLinks}.`,
      })}</p>
<p>${L({
        en: `The same layer draws the magnetic shields of the six planets that make their own magnetic field. The distance of the edge facing the Sun is the published one, measured by spacecraft: two outlines when the study gives two, because the solar wind squeezes or releases the shield. The shape towards the tail was measured around Mercury and around the Earth; the giant planets borrow that of the Earth. The angle between the magnetic axis and the rotation axis comes from NASA’s fact sheets. For Uranus and Neptune only the angle can be trusted, not the side it leans to on a given date. The axis is drawn through the centre, although it misses it. Sources: ${shieldLinks}.`,
        fr: `La même couche dessine les boucliers magnétiques des six planètes qui fabriquent leur propre champ. La distance du bord côté Soleil est celle qui est publiée, mesurée par des sondes : deux contours quand l’étude en donne deux, parce que le vent solaire serre ou relâche le bouclier. La forme vers la queue a été mesurée autour de Mercure et de la Terre ; les planètes géantes empruntent celle de la Terre. L’angle entre l’axe magnétique et l’axe de rotation vient des fiches de la NASA. Pour Uranus et Neptune, seul l’angle est sûr, pas le côté où il penche à une date donnée. L’axe est dessiné par le centre, alors qu’il passe à côté. Sources : ${shieldLinks}.`,
        es: `La misma capa dibuja los escudos magnéticos de los seis planetas que fabrican su propio campo. La distancia del borde del lado del Sol es la publicada, medida por sondas: dos contornos cuando el estudio da dos, porque el viento solar comprime o suelta el escudo. La forma hacia la cola se midió alrededor de Mercurio y de la Tierra; los planetas gigantes toman la de la Tierra. El ángulo entre el eje magnético y el eje de rotación viene de las fichas de la NASA. Para Urano y Neptuno solo el ángulo es seguro, no el lado hacia el que se inclina en una fecha dada. El eje se dibuja por el centro, aunque pasa al lado. Fuentes: ${shieldLinks}.`,
        'pt-BR': `A mesma camada desenha os escudos magnéticos dos seis planetas que fabricam o próprio campo. A distância da borda do lado do Sol é a publicada, medida por sondas: dois contornos quando o estudo dá dois, porque o vento solar comprime ou solta o escudo. A forma em direção à cauda foi medida em volta de Mercúrio e da Terra; os planetas gigantes usam a da Terra. O ângulo entre o eixo magnético e o eixo de rotação vem das fichas da NASA. Para Urano e Netuno só o ângulo é seguro, não o lado para o qual ele se inclina em uma data qualquer. O eixo é desenhado pelo centro, embora passe ao lado. Fontes: ${shieldLinks}.`,
      })}</p>`
    )
  );

  sections.push(
    docSection(
      'notices',
      L({
        en: 'Third-party notices (full text)',
        fr: 'Mentions tierces (texte intégral, en anglais)',
        es: 'Avisos de terceros (texto completo)',
        'pt-BR': 'Avisos de terceiros (texto completo)',
      }),
      `<div class="doc-notices" lang="en">${renderMarkdown(
        // Le titre de premier niveau du fichier doublerait celui de la section.
        // `[^\n]*` et non `.*` : sous Windows le fichier arrive en CRLF, et `.` ne franchit pas
        // le `\r` — le titre restait alors en place, en double.
        input.notices.replace(/^#\s+[^\n]*\n/, ''),
        { repositoryBlobUrl: input.repositoryBlobUrl, headingShift: 1 }
      )}</div>`
    )
  );

  // Dernière section : comment citer ce travail, rendue par le même module que /methodology.
  sections.push(citationSection(input.citation, locale));

  return {
    slug: 'sources',
    locale,
    canonical: `${origin}${docPath('sources', locale)}`,
    title: L({
      en: 'Sources and credits: data, images and licences',
      fr: 'Sources et crédits : données, images et licences',
      es: 'Fuentes y créditos: datos, imágenes y licencias',
      'pt-BR': 'Fontes e créditos: dados, imagens e licenças',
    }),
    description: L({
      en: 'Where every texture, shape model, ephemeris and orbital element in Galaxy comes from, with its licence and credit, read from the project’s own provenance files.',
      fr: 'D’où vient chaque texture, modèle de forme, éphéméride et élément orbital de Galaxy, avec sa licence et son crédit, lus dans les fichiers de provenance du projet.',
      es: 'De dónde viene cada textura, modelo de forma, efeméride y elemento orbital de Galaxy, con su licencia y su crédito, leídos en los propios archivos de procedencia del proyecto.',
      'pt-BR':
        'De onde vem cada textura, modelo de forma, efeméride e elemento orbital da Galaxy, com a sua licença e o seu crédito, lidos nos próprios arquivos de procedência do projeto.',
    }),
    body: sections.join('\n'),
    updated: input.updated,
  };
}
