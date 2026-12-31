/**
 * LES TACHES DU SOLEIL QU'UNE ACTIVITÉ MESURE (lot 29, 2026-12-31) : l'écart d'un groupe au milieu du disque, lu dans les relevés livrés
 * (`public/assets/sun/`). À la construction seulement ; l'élève lit le même nombre dans la visite.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { SpotReader } from '@/core/activityValues';
import { fromCentreDeg } from '@/core/sunFace';
import {
  decadeOf,
  parseSpotFile,
  spotDayAt,
  type SpotManifest,
} from '@/core/sunSpots';

const DIR = resolve('public/assets/sun');

export const catalogueSpotReader: SpotReader = (group, at) => {
  const { epoch } = JSON.parse(
    readFileSync(`${DIR}/spots.json`, 'utf8')
  ) as SpotManifest;
  const bytes = readFileSync(`${DIR}/spots-${decadeOf(at)}.bin`);
  const days = parseSpotFile(
    new Uint8Array(bytes).buffer as ArrayBuffer,
    Date.parse(epoch)
  );
  const day = spotDayAt(days, at.getTime());
  const spot = day?.groups?.find((g) => g.number === group);
  return day && spot
    ? { ms: day.ms, fromCentreDeg: fromCentreDeg(spot.lon, day.ms) }
    : undefined;
};
