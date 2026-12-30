/**
 * LES AURORES DU MOMENT (lot 7, 2026-12-30) : la prévision OVATION de la NOAA, lue telle quelle.
 *
 * Le centre de météo de l'espace de la NOAA (SWPC) publie, toutes les quelques minutes, une grille
 * mondiale d'un degré : pour chaque point, l'intensité prévue de l'aurore de 0 à 100. La prévision porte
 * à 30 à 90 minutes (le temps que met le vent solaire du point L1 à la Terre), et seule la DERNIÈRE est
 * publiée : aucune archive, aucun futur lointain. Une scène d'un autre jour n'a donc pas d'aurore, et la
 * couche le dit au lieu d'en montrer une.
 *
 * Module PUR : ni DOM, ni réseau, ni three.
 */
import type { SourceCandidate } from './layerSource';

export const AURORA_URL =
  'https://services.swpc.noaa.gov/json/ovation_aurora_latest.json';

/** Grille publiée : longitudes 0 à 359 est, latitudes −90 à 90, un degré. */
export const AURORA_WIDTH = 360;
export const AURORA_HEIGHT = 181;

const MINUTE_MS = 60_000;

/**
 * Écart maximal entre la scène et l'instant prévu. C'est la portée que la NOAA annonce pour sa prévision
 * (« a 30 to 90 minute forecast ») : au-delà, elle ne décrit plus le ciel de la scène.
 */
export const AURORA_WINDOW_MS = 90 * MINUTE_MS;

/** Relecture : le fichier change toutes les quelques minutes, le relire plus souvent ne sert à rien. */
export const AURORA_REFRESH_MS = 5 * MINUTE_MS;

export interface AuroraForecast {
  /** L'instant que la prévision décrit. */
  forecastTime: Date;
  /** Intensité 0 à 100, rangée par latitude croissante puis longitude est croissante. */
  values: Uint8Array;
  /** Plus forte valeur de la grille. */
  peak: number;
}

/** « 2026-12-30T06:27:00Z » : un instant lisible, ou l'erreur dit lequel ne l'est pas. */
function instant(raw: unknown, field: string): Date {
  const date = new Date(typeof raw === 'string' ? raw : NaN);
  if (Number.isNaN(date.getTime()))
    throw new Error(`OVATION : « ${field} » illisible (${String(raw)})`);
  return date;
}

/** Lit la réponse de la NOAA, et refuse une grille d'une autre forme plutôt que d'en peindre une fausse. */
export function parseAurora(json: unknown): AuroraForecast {
  const body = (json ?? {}) as Record<string, unknown>;
  const cells = body['coordinates'];
  if (!Array.isArray(cells) || cells.length !== AURORA_WIDTH * AURORA_HEIGHT)
    throw new Error(
      `OVATION : grille inattendue (${Array.isArray(cells) ? cells.length : 'absente'})`
    );
  const values = new Uint8Array(AURORA_WIDTH * AURORA_HEIGHT);
  let peak = 0;
  for (const cell of cells as [number, number, number][]) {
    const [lon, lat, value] = cell;
    const x = lon;
    const y = lat + 90;
    if (
      !Number.isInteger(x) ||
      !Number.isInteger(y) ||
      x < 0 ||
      x >= AURORA_WIDTH ||
      y < 0 ||
      y >= AURORA_HEIGHT ||
      !Number.isFinite(value)
    )
      throw new Error(`OVATION : cellule illisible (${String(cell)})`);
    const bounded = Math.max(0, Math.min(100, Math.round(value)));
    values[y * AURORA_WIDTH + x] = bounded;
    if (bounded > peak) peak = bounded;
  }
  return {
    forecastTime: instant(body['Forecast Time'], 'Forecast Time'),
    values,
    peak,
  };
}

/** Vrai si une prévision publiée MAINTENANT peut encore décrire la scène : inutile de la demander sinon. */
export function sceneIsNearNow(scene: Date, now: Date): boolean {
  // La prévision vaut pour 30 à 90 minutes après maintenant, et la scène s'en écarte d'autant au plus.
  const gap = scene.getTime() - now.getTime();
  return gap >= -AURORA_WINDOW_MS && gap <= 2 * AURORA_WINDOW_MS;
}

export function describesScene(forecast: AuroraForecast, scene: Date): boolean {
  return (
    Math.abs(scene.getTime() - forecast.forecastTime.getTime()) <=
    AURORA_WINDOW_MS
  );
}

/** Ce que le badge du panneau affiche : la prévision montrée, ou l'absence de prévision pour la scène. */
export function auroraCandidate(
  forecast: AuroraForecast | null,
  scene: Date
): SourceCandidate {
  const at = forecast?.forecastTime ?? scene;
  return {
    id: `ovation:${forecast ? at.toISOString() : 'none'}`,
    label: 'NOAA OVATION',
    url: AURORA_URL,
    realDate: at.toISOString(),
    approx: false,
    product: forecast
      ? {
          kind: 'forecastModel',
          validTime: { from: at.getTime(), to: at.getTime() },
          offsetToleranceMs: AURORA_WINDOW_MS,
        }
      : null,
  };
}
