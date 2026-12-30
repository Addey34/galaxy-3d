/**
 * LES ÉVÉNEMENTS DE MISSION QU'UNE ACTIVITÉ CITE (lot 5, 2026-12-30) : le lecteur que `core/activityValues.ts` reçoit en argument.
 * Il vit ici et non dans `config/activityFacts.ts`, parce que les relevés de `src/seo/` ne partent jamais dans l'application.
 */
import type { EventReader } from '@/core/activityValues';
import {
  buildMissionEventIndex,
  resolveMissionEvent,
  type MissionEvent,
  type MissionEventSelector,
} from '@/core/missionEvents';
import contacts from './surfaceContacts.json';
import flybys from './flybyEvents.json';
import insertions from './orbitInsertions.json';
import perihelia from './perihelia.json';
import perijoves from './perijoves.json';

/** Les relevés que les visites lisent, assemblés par la même fonction : l'activité et sa visite parlent du même événement. */
const EVENTS = buildMissionEventIndex({
  flybys,
  insertions,
  contacts,
  perihelia,
  perijoves,
});

/** L'événement de mission que ce sélecteur désigne, s'il est unique. */
export function activityEvent(
  selector: MissionEventSelector
): MissionEvent | undefined {
  const found = resolveMissionEvent(EVENTS, selector);
  return found.status === 'ok' ? found.event : undefined;
}

export const catalogueEventReader: EventReader = (selector) => {
  const detail = activityEvent(selector)?.detail;
  return detail?.distanceKm !== undefined && detail.speedKmS !== undefined
    ? { distanceKm: detail.distanceKm, speedKmS: detail.speedKmS }
    : undefined;
};
