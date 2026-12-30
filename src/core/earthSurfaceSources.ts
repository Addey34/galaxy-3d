/**
 * QUELLE IMAGE DE LA NASA MONTRER pour la végétation, la neige, la banquise et les feux de la date
 * de la scène (lot 7, 2026-12-30). Même contrat que `core/layerSource` (une liste ordonnée de
 * candidats, le premier non vide gagne), dans un module à part parce que `layerSource` part au
 * démarrage avec les nuages et que ces quatre couches ne chargent leur code qu'au premier clic.
 *
 * Périodes lues dans les capacités WMTS de GIBS le 2026-12-30. Un jour ou un mois absent rend une
 * image VIDE en HTTP 200 (8 221 octets pour les palettes, 530 pour les feux) : c'est le seuil
 * d'octets de chaque couche qui passe alors au candidat suivant.
 *
 * Module PUR : dates vers adresses, ni DOM ni réseau.
 */
import {
  gibsCloudDateFor,
  gibsCloudUrl,
  gibsMonthlyDateFor,
} from './gibsClouds';
import type { SourceCandidate } from './layerSource';
import {
  utcDayInterval,
  utcMonthInterval,
  type DatedProduct,
} from './temporal';

/** Une couche GIBS, le nom que le badge affiche et son premier jour publié. */
interface GibsProduct {
  readonly layer: string;
  readonly label: string;
  readonly minDate: string;
}

/** Indice de végétation (NDVI) du mois, 1 km : MOD13A3, MYD13A3, puis son jumeau VIIRS. */
export const VEGETATION_PRODUCTS: readonly GibsProduct[] = [
  {
    layer: 'MODIS_Terra_L3_NDVI_Monthly',
    label: 'MODIS Terra',
    minDate: '2000-03-01',
  },
  {
    layer: 'MODIS_Aqua_L3_NDVI_Monthly',
    label: 'MODIS Aqua',
    minDate: '2002-07-01',
  },
  // Même barème de couleurs que les deux MODIS (capacités du 2026-12-30), donc même légende.
  {
    layer: 'VIIRS_NOAA20_L3_NDVI_Monthly',
    label: 'VIIRS NOAA-20',
    minDate: '2018-01-01',
  },
];

/**
 * Part du sol couverte de neige, moyenne du mois, mailles de 0,05°. La carte du JOUR existe, mais
 * les nuages la trouent partout : la moyenne du mois est la première qui soit complète.
 */
export const SNOW_PRODUCTS: readonly GibsProduct[] = [
  {
    layer: 'MODIS_Terra_L3_Snow_Cover_Monthly_Average_Pct',
    label: 'MODIS Terra',
    minDate: '2000-03-01',
  },
  {
    layer: 'MODIS_Aqua_L3_Snow_Cover_Monthly_Average_Pct',
    label: 'MODIS Aqua',
    minDate: '2003-01-01',
  },
];

/** Part de la mer couverte de glace, analyse du jour (OSI SAF, distribuée dans GHRSST MUR). */
export const SEA_ICE_PRODUCTS: readonly GibsProduct[] = [
  {
    layer: 'GHRSST_L4_MUR_Sea_Ice_Concentration',
    label: 'GHRSST MUR',
    minDate: '2002-06-01',
  },
];

/** Points chauds détectés dans la journée, de jour et de nuit : 375 m par VIIRS, 1 km par MODIS. */
export const FIRE_PRODUCTS: readonly GibsProduct[] = [
  {
    layer: 'VIIRS_NOAA20_Thermal_Anomalies_375m_All',
    label: 'VIIRS NOAA-20',
    minDate: '2020-01-01',
  },
  {
    layer: 'MODIS_Combined_Thermal_Anomalies_All',
    label: 'MODIS Terra + Aqua',
    minDate: '2002-07-04',
  },
];

interface ResolveOptions {
  /** Largeur de l'image équirectangulaire demandée. */
  resolution?: number;
  /** Retard de publication : en mois pour un produit mensuel, en jours pour un quotidien. */
  latency: number;
  /** Mois ou jours à reculer quand l'image la plus récente n'est pas encore servie. */
  stepBack: number;
}

/** La date `iso` reculée de `count` mois ou jours. */
function stepped(iso: string, count: number, unit: 'month' | 'day'): string {
  const [y, m, d] = iso.split('-').map(Number) as [number, number, number];
  const at =
    unit === 'month'
      ? new Date(Date.UTC(y, m - 1 - count, 1))
      : new Date(Date.UTC(y, m - 1, d - count));
  return at.toISOString().slice(0, 10);
}

/**
 * Les candidats, dans l'ordre : la date voulue par chaque satellite, puis une date plus ancienne.
 * Un autre satellite du MÊME mois passe donc avant le mois d'avant.
 */
function resolve(
  products: readonly GibsProduct[],
  unit: 'month' | 'day',
  kind: DatedProduct['kind'],
  simDate: Date,
  now: Date,
  options: ResolveOptions
): SourceCandidate[] {
  const minDate = products.map((p) => p.minDate).sort()[0]!;
  const base =
    unit === 'month'
      ? gibsMonthlyDateFor(simDate, {
          now,
          minDate,
          latencyMonths: options.latency,
        })
      : gibsCloudDateFor(simDate, {
          now,
          minDate,
          latencyDays: options.latency,
        });
  if (base === null) return [];
  const out: SourceCandidate[] = [];
  for (let back = 0; back <= options.stepBack; back++) {
    const date = stepped(base, back, unit);
    for (const product of products) {
      if (date < product.minDate) continue;
      const url = gibsCloudUrl(date, {
        layer: product.layer,
        width: options.resolution,
        format: 'image/png',
      });
      out.push({
        id: `${product.layer}:${date}`,
        label: product.label,
        // Sans `TRANSPARENT`, le service peint le fond des points de feu en blanc opaque.
        url: `${url}&TRANSPARENT=TRUE`,
        realDate: date,
        approx: back > 0,
        product: {
          kind,
          validTime:
            unit === 'month' ? utcMonthInterval(date) : utcDayInterval(date),
        },
      });
    }
  }
  return out;
}

export const resolveVegetationSources = (
  simDate: Date,
  now: Date = new Date(),
  options: ResolveOptions = { latency: 1, stepBack: 3 }
): SourceCandidate[] =>
  resolve(VEGETATION_PRODUCTS, 'month', 'measurement', simDate, now, options);

export const resolveSnowSources = (
  simDate: Date,
  now: Date = new Date(),
  options: ResolveOptions = { latency: 1, stepBack: 3 }
): SourceCandidate[] =>
  resolve(SNOW_PRODUCTS, 'month', 'measurement', simDate, now, options);

/** `analysis` : la glace vient d'un champ sans lacune construit à partir de mesures, pas d'une image. */
export const resolveSeaIceSources = (
  simDate: Date,
  now: Date = new Date(),
  options: ResolveOptions = { latency: 2, stepBack: 3 }
): SourceCandidate[] =>
  resolve(SEA_ICE_PRODUCTS, 'day', 'analysis', simDate, now, options);

export const resolveFireSources = (
  simDate: Date,
  now: Date = new Date(),
  options: ResolveOptions = { latency: 1, stepBack: 2 }
): SourceCandidate[] =>
  resolve(FIRE_PRODUCTS, 'day', 'measurement', simDate, now, options);
