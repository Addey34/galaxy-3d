/**
 * LE MORCEAU DES COUCHES MÉTÉO MODÈLE (GAL-ENGINE-ADAPTIVE-001, AC1). Chargé au premier clic sur l'une d'elles
 * (`ui/lazyWeatherLayer`), jamais au démarrage : voir `ui/modelWeatherSpecs` pour ce que le panneau en sait avant.
 *
 * Un seul morceau pour les six : elles partagent la grille, le client Open-Meteo, la palette et le rendu, donc les
 * séparer dupliquerait le socle ou le ferait sortir en morceau commun de toute façon.
 */
import type { PublicAPI } from '@/SolarSystemApp';
import type { WeatherLayerHandle } from './earthLayer';
import { setupCloudModelLayer } from './cloudModelLayer';
import { setupHumidityModelLayer } from './humidityModelLayer';
import { setupPrecipModelLayer } from './precipModelLayer';
import { setupPressureModelLayer } from './pressureModelLayer';
import { setupThermalModelLayer } from './thermalModelLayer';
import { setupWindLayer } from './windLayer';

const SETUPS: Record<string, (api: PublicAPI) => WeatherLayerHandle | null> = {
  'clouds-model': setupCloudModelLayer,
  'precip-model': setupPrecipModelLayer,
  wind: setupWindLayer,
  'thermal-model': setupThermalModelLayer,
  'pressure-model': setupPressureModelLayer,
  'humidity-model': setupHumidityModelLayer,
};

export function setupModelWeatherLayer(
  id: string,
  api: PublicAPI
): WeatherLayerHandle | null {
  const setup = SETUPS[id];
  if (!setup) throw new Error(`couche météo modèle inconnue : ${id}`);
  return setup(api);
}
