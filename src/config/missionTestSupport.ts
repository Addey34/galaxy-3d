import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  buildMissionEventIndex,
  resolveMissionEvent,
  type MissionEvent,
  type MissionEventIndex,
} from '@/core/missionEvents';
import type { TourStep } from '@/core/tourEngine';

/**
 * SOUTIEN DES TESTS DE VISITES (GAL-MISSION-EXPLORATION-002) : l'index des événements de mission tel que le
 * greffon de `vite.config.ts` le construit (mêmes cinq relevés, même fonction), et la date qu'une étape
 * `jumpToDate` ou `jumpToMissionEvent` donne à la scène. Hors du bundle : seuls les tests l'importent.
 */
const ROOT = resolve(import.meta.dirname, '../..');
const read = (file: string): never =>
  JSON.parse(readFileSync(resolve(ROOT, 'src/seo', file), 'utf-8')) as never;

export const MISSION_INDEX: MissionEventIndex = buildMissionEventIndex({
  flybys: read('flybyEvents.json'),
  insertions: read('orbitInsertions.json'),
  contacts: read('surfaceContacts.json'),
  perihelia: read('perihelia.json'),
  perijoves: read('perijoves.json'),
});

/** L'événement qu'une étape `jumpToMissionEvent` désigne ; lève s'il n'est pas unique (la visite s'arrêterait). */
export function missionEventOf(
  step: Extract<TourStep, { kind: 'jumpToMissionEvent' }>
): MissionEvent {
  const { kind: _kind, ...selector } = step;
  void _kind;
  const found = resolveMissionEvent(MISSION_INDEX, selector);
  if (found.status !== 'ok')
    throw new Error(`événement ${found.status} : ${JSON.stringify(selector)}`);
  return found.event;
}

/** La date que cette étape donne à la scène, ou `null` si elle n'en donne pas. */
export function stepSceneDate(step: TourStep): Date | null {
  if (step.kind === 'jumpToDate') return step.date;
  if (step.kind === 'jumpToMissionEvent')
    return new Date(missionEventOf(step).at);
  return null;
}

/** La date de la scène au moment de l'étape `index` (dernier saut de date ou d'événement rencontré). */
export function sceneDateAt(
  steps: readonly TourStep[],
  index: number
): Date | null {
  for (let i = index; i >= 0; i--) {
    const date = stepSceneDate(steps[i]!);
    if (date) return date;
  }
  return null;
}

/** Un nombre tel que les quatre langues l'écrivent : séparateur de milliers et décimale variables. */
export function numberPattern(value: number, decimals: number): RegExp {
  const [whole, fraction] = value.toFixed(decimals).split('.');
  const groups = whole!.replace(/\B(?=(\d{3})+(?!\d))/g, '#');
  const body = groups
    .split('#')
    .join('[,.\u00a0\u202f ]')
    .concat(fraction ? `[.,]${fraction}` : '');
  return new RegExp(`(?<![\\d.,])${body}(?![\\d])`);
}

/** L'heure UTC d'un instant, telle que les légendes l'écrivent (`02:55:34`). */
export const clock = (iso: string): string => iso.slice(11, 19);

interface SegmentEntry {
  file: string;
  center: string;
  startJdTdb: number;
  stepDays: number;
  sampleCount: number;
  impulses?: number[];
}
const MANIFEST = JSON.parse(
  readFileSync(
    resolve(ROOT, 'public/assets/ephemerides/manifest.json'),
    'utf-8'
  )
) as { bodies: Record<string, SegmentEntry> };

export const EPHEMERIS_SEGMENTS = MANIFEST.bodies;
const AU_KM = 149_597_870.7;
/** Jour julien (échelle TDB) d'un instant UTC ; `ttMinusUtc` = 32,184 s + les secondes intercalaires de l'époque. */
export const jdTdb = (date: Date, ttMinusUtcSeconds: number): number =>
  date.getTime() / 86_400_000 + 2_440_587.5 + ttMinusUtcSeconds / 86_400;

/**
 * La distance (km) de la sonde au CENTRE de son segment à cet instant, relue dans le binaire servi
 * (interpolation de Hermite cubique entre deux échantillons [x, y, z, vx, vy, vz], UA et UA/jour).
 */
export function segmentDistanceKm(
  segment: string,
  date: Date,
  ttMinusUtcSeconds: number
): number {
  const entry = EPHEMERIS_SEGMENTS[segment];
  if (!entry) throw new Error(`segment absent : ${segment}`);
  const bytes = readFileSync(
    resolve(ROOT, 'public/assets/ephemerides', entry.file)
  );
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const jd = jdTdb(date, ttMinusUtcSeconds);
  const i = Math.max(
    0,
    Math.min(
      entry.sampleCount - 2,
      Math.floor((jd - entry.startJdTdb) / entry.stepDays)
    )
  );
  const sample = (k: number) =>
    Array.from({ length: 6 }, (_, c) => view.getFloat64((k * 6 + c) * 8, true));
  const a = sample(i);
  const b = sample(i + 1);
  const h = entry.stepDays;
  const t = (jd - (entry.startJdTdb + i * h)) / h;
  const h00 = 2 * t ** 3 - 3 * t ** 2 + 1;
  const h10 = t ** 3 - 2 * t ** 2 + t;
  const h01 = -2 * t ** 3 + 3 * t ** 2;
  const h11 = t ** 3 - t ** 2;
  const p = [0, 1, 2].map(
    (c) => h00 * a[c]! + h10 * h * a[c + 3]! + h01 * b[c]! + h11 * h * b[c + 3]!
  );
  return Math.hypot(p[0]!, p[1]!, p[2]!) * AU_KM;
}
