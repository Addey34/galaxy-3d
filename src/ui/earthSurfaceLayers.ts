/**
 * LE SOL ET LES MERS À LA DATE DE LA SCÈNE : végétation, neige, banquise, feux (lot 7, 2026-12-30).
 *
 * Quatre configurations fines d'`observedTextureLayer`. Chacune a SA sphère (`addOverlayLayer`) au lieu
 * de partager celle des températures : la neige, la banquise et les feux se lisent ensemble, c'est même
 * leur intérêt. Seules les cartes de couleurs pleines s'excluent (voir les groupes dans
 * `MainSolarSystemApp`).
 *
 * Ce sont des couches d'INSTRUMENT, comme les températures : elles se lisent aussi dans la nuit, sans
 * quoi la banquise de décembre, plongée dans la nuit polaire, serait invisible.
 */
import { DATA_OVERLAY_ORDER } from '@/components/celestial/celestialLayers';
import {
  FIRE_LAYER,
  SEA_ICE_LAYER,
  SNOW_LAYER,
  SURFACE_LAYER_CACHE,
  VEGETATION_LAYER,
} from '@/config/earthSurfaceLayers';
import {
  resolveFireSources,
  resolveSeaIceSources,
  resolveSnowSources,
  resolveVegetationSources,
} from '@/core/earthSurfaceSources';
import { colormapToCss, gibsColormap } from '@/core/gibsLegend';
import type { GibsShareLayer } from '@/core/gibsShares';
import { intlLocale } from '@/i18n';
import type { PublicAPI } from '@/SolarSystemApp';
import { getEarth, type WeatherLayerHandle } from './earthLayer';
import {
  setupObservedTextureLayer,
  type ObservedTextureLayerConfig,
} from './observedTextureLayer';
import { loadShareTexture } from './shareTexture';

type SurfaceLayer = Pick<
  ObservedTextureLayerConfig,
  | 'name'
  | 'id'
  | 'labelKey'
  | 'noteKey'
  | 'resolveSources'
  | 'minTileBytes'
  | 'legendGradient'
  | 'loadTexture'
> & { order: number; opacity: number };

function setupSurfaceLayer(
  api: PublicAPI,
  { order, opacity, ...layer }: SurfaceLayer
): WeatherLayerHandle | null {
  const earth = getEarth(api, layer.name);
  // Le nom de la sphère est celui de la couche : aucune autre ne s'y pose.
  earth?.addOverlayLayer(layer.id, order);
  return setupObservedTextureLayer(api, {
    ...layer,
    enabled: true,
    initial: false,
    earth,
    targetLayer: layer.id,
    maxCachedTextures: SURFACE_LAYER_CACHE,
    apply: (body, texture) =>
      body.setOverlayTexture(layer.id, texture, opacity),
  });
}

const percent = (value: number) => (): string =>
  new Intl.NumberFormat(intlLocale(), { style: 'percent' }).format(value);

/** Une carte de part : la même teinte de 0 à 100 %, son opacité seule change. */
function shareLayer(
  layer: GibsShareLayer,
  settings: {
    tint: readonly [number, number, number];
    minTileBytes: number;
  }
): Pick<SurfaceLayer, 'legendGradient' | 'loadTexture'> {
  const rgb = settings.tint.join(' ');
  return {
    legendGradient: {
      css: `linear-gradient(to right, rgb(${rgb} / 0), rgb(${rgb}))`,
      loText: percent(0),
      hiText: percent(1),
    },
    loadTexture: (url, signal) =>
      loadShareTexture(url, {
        layer,
        tint: settings.tint,
        minBytes: settings.minTileBytes,
        signal,
      }),
  };
}

export const setupVegetationLayer = (
  api: PublicAPI
): WeatherLayerHandle | null =>
  setupSurfaceLayer(api, {
    name: 'VegetationLayer',
    id: 'vegetation',
    labelKey: 'weather.vegetation',
    noteKey: 'weather.vegetation.note',
    order: DATA_OVERLAY_ORDER,
    opacity: VEGETATION_LAYER.opacity,
    minTileBytes: VEGETATION_LAYER.minTileBytes,
    resolveSources: (date, now) =>
      resolveVegetationSources(date, now, VEGETATION_LAYER),
    legendGradient: {
      css: colormapToCss(gibsColormap('MODIS_Terra_L3_NDVI_Monthly')),
      loKey: 'weather.vegetation.lo',
      hiKey: 'weather.vegetation.hi',
    },
  });

export const setupSnowLayer = (api: PublicAPI): WeatherLayerHandle | null =>
  setupSurfaceLayer(api, {
    name: 'SnowLayer',
    id: 'snow',
    labelKey: 'weather.snow',
    noteKey: 'weather.snow.note',
    order: DATA_OVERLAY_ORDER + 1,
    opacity: SNOW_LAYER.opacity,
    minTileBytes: SNOW_LAYER.minTileBytes,
    resolveSources: (date, now) => resolveSnowSources(date, now, SNOW_LAYER),
    ...shareLayer('MODIS_Terra_L3_Snow_Cover_Monthly_Average_Pct', SNOW_LAYER),
  });

export const setupSeaIceLayer = (api: PublicAPI): WeatherLayerHandle | null =>
  setupSurfaceLayer(api, {
    name: 'SeaIceLayer',
    id: 'sea-ice',
    labelKey: 'weather.seaIce',
    noteKey: 'weather.seaIce.note',
    order: DATA_OVERLAY_ORDER + 1,
    opacity: SEA_ICE_LAYER.opacity,
    minTileBytes: SEA_ICE_LAYER.minTileBytes,
    resolveSources: (date, now) =>
      resolveSeaIceSources(date, now, SEA_ICE_LAYER),
    ...shareLayer('GHRSST_L4_MUR_Sea_Ice_Concentration', SEA_ICE_LAYER),
  });

export const setupFireLayer = (api: PublicAPI): WeatherLayerHandle | null =>
  setupSurfaceLayer(api, {
    name: 'FireLayer',
    id: 'fires',
    labelKey: 'weather.fires',
    noteKey: 'weather.fires.note',
    order: DATA_OVERLAY_ORDER + 2,
    opacity: FIRE_LAYER.opacity,
    minTileBytes: FIRE_LAYER.minTileBytes,
    resolveSources: (date, now) => resolveFireSources(date, now, FIRE_LAYER),
  });
