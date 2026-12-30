/**
 * LE MORCEAU DES COUCHES MÉTÉO SATELLITE ÉTEINTES (GAL-STARTUP-HARDENING-001). Chargé au premier clic sur l'une
 * d'elles (`ui/lazyWeatherLayer`), jamais au démarrage : voir `ui/observedWeatherSpecs`.
 */
import type { PublicAPI } from '@/SolarSystemApp';
import type { WeatherLayerHandle } from './earthLayer';
import { setupAuroraLayer } from './auroraLayer';
import {
  setupFireLayer,
  setupSeaIceLayer,
  setupSnowLayer,
  setupVegetationLayer,
} from './earthSurfaceLayers';
import { setupPrecipLayer } from './precipLayer';
import { setupSeaTemperatureLayer } from './seaTemperatureLayer';
import { setupThermalLayer } from './thermalLayer';
import { setupTideLayer } from './tideLayer';

const SETUPS: Record<string, (api: PublicAPI) => WeatherLayerHandle | null> = {
  precip: setupPrecipLayer,
  thermal: setupThermalLayer,
  'sea-temperature': setupSeaTemperatureLayer,
  vegetation: setupVegetationLayer,
  snow: setupSnowLayer,
  'sea-ice': setupSeaIceLayer,
  tides: setupTideLayer,
  fires: setupFireLayer,
  aurora: setupAuroraLayer,
};

export function setupObservedWeatherLayer(
  id: string,
  api: PublicAPI
): WeatherLayerHandle | null {
  const setup = SETUPS[id];
  if (!setup) throw new Error(`couche météo satellite inconnue : ${id}`);
  return setup(api);
}
