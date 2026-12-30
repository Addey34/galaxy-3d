/**
 * Fait-il jour, à la date de la scène, à un endroit précis d'un monde ? Et sinon, dans combien de temps y
 * sera-t-on au matin ? Lu sur la pose RENDUE du corps et du Soleil, comme l'éclairage du sol. Sert aux lieux
 * remarquables et aux villes en 3D : plonger de nuit montre un sol noir, et la fiche doit le dire.
 */
import * as THREE from 'three';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { forEachBody } from '@/config/catalog';
import { perCatalogue } from '@/config/worldsOnDemand';
import { iauLongitudeToSceneLongitude } from '@/core/gazetteer';
import {
  DAYLIGHT_MIN_DEG,
  daysUntilMorning,
  solarDayDays,
  sunAltitudeDeg,
} from '@/core/localDaylight';
import type { PublicAPI } from '@/SolarSystemApp';

/** Le jour solaire d'un monde, en jours : sa rotation, et l'année de la planète qui le porte. */
const solarDays = perCatalogue(() => {
  const days = new Map<string, number>();
  forEachBody(CELESTIAL_CONFIG, ({ name, config, parentName }) => {
    const carrier = parentName ? CELESTIAL_CONFIG.bodies[parentName] : config;
    const year = carrier?.realData?.orbitPeriodDays;
    if (!config.rotationSpeed || !year) return;
    const rotation = (2 * Math.PI) / config.rotationSpeed / 86_400;
    days.set(name, solarDayDays(rotation, year));
  });
  return days;
});

/** L'attente, en jours, jusqu'au matin d'un lieu : `0` s'il y fait jour, `null` si le Soleil n'y monte pas. */
export function waitForMorning(
  api: PublicAPI,
  body: string,
  lat: number,
  lon: number
): number | null {
  const object = api.sceneSystem.getBody(body);
  const sun = api.sceneSystem.getBody('sun');
  const day = solarDays().get(body);
  if (!object || !sun || !day) return 0;
  const place = {
    latitudeDeg: lat,
    longitudeDeg: iauLongitudeToSceneLongitude(lon),
  };
  const subsolar = object.worldPointToGeographic(
    sun.group.getWorldPosition(new THREE.Vector3())
  );
  return sunAltitudeDeg(place, subsolar) >= DAYLIGHT_MIN_DEG
    ? 0
    : daysUntilMorning(place, subsolar, day);
}
