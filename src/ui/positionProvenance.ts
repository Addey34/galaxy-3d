/**
 * Provenance temporelle de la position du corps affiché dans la fiche : quelle source le place
 * à la date de la scène, sa catégorie (`core/temporal.ts`) et l'écart mesuré à JPL Horizons.
 *
 * Recalculée à la cadence de l'interface (pas à chaque image) et seulement pour le corps
 * sélectionné : `OrbitalMechanics.positionSourceOf` refait le calcul de position.
 *
 * Les écarts viennent de `config/horizons-validation-summary.json`, écrit par
 * `pnpm ephemeris:validate` et chargé À LA DEMANDE (import dynamique, morceau séparé) : personne
 * ne le télécharge sans ouvrir une fiche. Tant qu'il n'est pas arrivé, le bloc reste masqué
 * plutôt que d'annoncer « non mesuré » à tort.
 *
 * Hors démarrage depuis le 2026-12-26 : ce module et ses phrases partent avec les blocs de fiche (`ui/cardBlocks.ts`).
 */
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { perCatalogue } from '@/config/worldsOnDemand';
import {
  diametersOff,
  measuredErrorAt,
  measuredWindows,
  positionProduct,
  publishedWindow,
  type AccuracyRow,
  type MeasuredWindow,
  type PositionSource,
} from '@/core/positionProvenance';
import {
  DAY_MS,
  classifyTemporal,
  temporalCategoryLabelKey,
  type TemporalStamp,
} from '@/core/temporal';
import { convertDistanceKm } from '@/core/units';
import { formatIsoDay } from '@/core/dateText';
import { getLocale, intlLocale, t } from '@/i18n';
import Logger from '@/utils/Logger';
import type { PublicAPI } from '@/SolarSystemApp';
import type { BodyInfoPanel, PositionText } from './bodyInfo';

const CONFIGS = perCatalogue(() => flattenBodies(CELESTIAL_CONFIG));
const REFRESH_MS = 500;

// ── Provenance temporelle de la position (source, catégorie, écart mesuré) ──

/** Ce que la fiche affiche de la position du corps à la date de la scène. */
export interface PositionProvenanceView {
  source: PositionSource;
  stamp: TemporalStamp;
  /** Écart moyen mesuré à Horizons sur la fenêtre la plus étroite qui contient la date. */
  error: MeasuredWindow | null;
  /** L'écart est alors mesuré aux positions que donne cet article, entre ces deux jours, pas à Horizons. */
  article?: {
    article: string;
    from: string;
    to: string;
    eclipses?: true;
    photos?: number;
  };
}

/**
 * Fenêtre mesurée affichée en ANNÉES. Le jour exact donnerait une précision que la fenêtre n'a
 * pas (elles tombent à quelques jours d'un 1er janvier : 1900-01-02, 2035-12-31), et aucune des
 * deux bornes ne doit annoncer plus que ce qui a été mesuré :
 *   - début : année la PLUS PROCHE (2015-12-31 → 2016, et non 2015) ;
 *   - fin : année du DERNIER JOUR mesuré (fin stockée exclusive), donc jamais arrondie vers le
 *     haut (2100-12-29 → 2100, et non 2101).
 */
function windowYears(from: number, toExclusive: number): [string, string] {
  const startYear = new Date(from).getUTCFullYear();
  const nextYear = yearStartMs(startYear + 1);
  const start =
    from - yearStartMs(startYear) <= nextYear - from
      ? startYear
      : startYear + 1;
  return [
    yearText(start),
    yearText(new Date(toExclusive - DAY_MS).getUTCFullYear()),
  ];
}

/**
 * Le 1er janvier d'une année, y compris de 0 à 99 et avant l'an 1. `Date.UTC` place les années
 * 0 à 99 en 1900-1999 : la première tranche de l'ère, l'an 1, était comparée à 1901.
 */
function yearStartMs(year: number): number {
  const d = new Date(0);
  d.setUTCFullYear(year, 0, 1);
  return d.getTime();
}

/**
 * Une année ASTRONOMIQUE telle qu'un lecteur l'écrit (front des années avant J.-C., ligne 22.10) :
 * l'année 0 est 1 av. J.-C., l'année -1000 est 1001 av. J.-C. Sans cela la fiche aurait écrit
 * « de -1000 à 0 » pour une tranche que le permalien sait déjà ouvrir.
 */
function yearText(year: number): string {
  return year >= 1
    ? String(year)
    : t('position.yearBeforeEra', { year: 1 - year });
}

/**
 * Deux lignes : « source · catégorie (· confiance) » puis l'écart mesuré, ou le fait qu'il ne
 * l'a pas été à cette date. La catégorie et l'écart sont deux axes : « prédit » ne dit rien de
 * l'exactitude, le chiffre si.
 */
export function formatPositionProvenance(
  view: PositionProvenanceView
): PositionText {
  const parts = [
    t(`position.source.${view.source}`),
    t(temporalCategoryLabelKey(view.stamp.category)),
  ];
  if (view.stamp.confidence === 'reduced')
    parts.push(t('time.confidence.reduced'));
  // Une lune placée sur des photos : le jour où elles ont été prises, et leur nombre.
  const photos = view.article?.photos
    ? {
        photos: view.article.photos,
        day: formatIsoDay(view.article.from, getLocale(), intlLocale()),
      }
    : null;
  if (!view.error)
    return {
      source: parts.join(' · '),
      error: view.article
        ? t(
            photos
              ? 'position.error.photosOutside'
              : view.article.eclipses
                ? 'position.error.eclipsesOutside'
                : 'position.error.publishedOutside',
            {
              ...photos,
              article: view.article.article,
              from: view.article.from.slice(0, 4),
              to: view.article.to.slice(0, 4),
            }
          )
        : t('position.error.none'),
      offset: null,
    };
  const { value, unit } = convertDistanceKm(view.error.meanKm);
  const [from, to] = windowYears(view.error.from, view.error.to);
  const diameters = diametersOff(view.error);
  return {
    source: parts.join(' · '),
    error: t(
      photos
        ? 'position.error.photos'
        : view.article?.eclipses
          ? 'position.error.eclipses'
          : view.article
            ? 'position.error.published'
            : 'position.error',
      {
        ...photos,
        article: view.article?.article ?? '',
        distance: `${value.toLocaleString(intlLocale(), { maximumSignificantDigits: 2 })} ${unit}`,
        from,
        to,
      }
    ),
    offset:
      diameters === null
        ? null
        : t('position.offset', {
            times: diameters.toLocaleString(intlLocale(), {
              maximumSignificantDigits: 2,
            }),
          }),
  };
}

export function setupPositionProvenance(
  api: PublicAPI,
  bodyInfo: BodyInfoPanel
): void {
  let rows: readonly AccuracyRow[] | null = null;
  let loading = false;
  const load = (): void => {
    if (rows || loading) return;
    loading = true;
    import('@/config/horizons-validation-summary.json')
      .then((module) => {
        rows = (module.default as { rows: AccuracyRow[] }).rows;
      })
      .catch((error) => {
        // Hors ligne avant le premier chargement : le bloc reste masqué, rien n'est inventé.
        loading = false;
        Logger.warn(
          '[PositionProvenance] validation summary unavailable',
          error
        );
      });
  };

  let lastCheck = 0;
  api.animationSystem.onFrame(() => {
    const at = performance.now();
    if (at - lastCheck < REFRESH_MS) return;
    lastCheck = at;

    const name = bodyInfo.currentBody();
    const cfg = name ? CONFIGS().get(name) : undefined;
    // Le Soleil est l'origine du repère : sa « position » n'est pas une donnée.
    if (!name || !cfg || cfg.kind === 'star') {
      bodyInfo.updatePosition(null);
      return;
    }
    load();
    const source = api.orbitalMechanics.positionSourceOf(name);
    if (!rows || !source) {
      bodyInfo.updatePosition(null);
      return;
    }
    const date = api.orbitalMechanics.simulationDate;
    const article = source === 'kepler' ? cfg.publishedOrbit : undefined;
    const windows = article
      ? [publishedWindow(article)]
      : measuredWindows(rows, name, source, cfg.frame === 'parentRelative');
    bodyInfo.updatePosition(
      formatPositionProvenance({
        source,
        stamp: classifyTemporal(
          positionProduct(source, date, windows),
          date,
          new Date()
        ),
        error: measuredErrorAt(windows, date),
        article,
      })
    );
  });
}
