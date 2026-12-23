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

/** Les six nombres [x, y, z, vx, vy, vz] (km, km/s) d'un échantillon du binaire servi. */
function segmentSampleKm(entry: SegmentEntry, k: number): number[] {
  const bytes = readFileSync(
    resolve(ROOT, 'public/assets/ephemerides', entry.file)
  );
  return Array.from({ length: 6 }, (_, c) => {
    const value = bytes.readDoubleLE((k * 6 + c) * 8) * AU_KM;
    return c < 3 ? value : value / 86_400;
  });
}

/** Constante de gravitation (CODATA 2018), en km³ kg⁻¹ s⁻². */
const G_KM3 = 6.6743e-20;

/**
 * L'orbite à deux corps que suit la sonde à cet instant, et sa distance au centre. Lue sur le dernier échantillon
 * AVANT la date, sans manœuvre entre les deux (lève sinon) : un pas d'une demi-journée dépasse la période d'une
 * sonde en orbite basse, une cubique entre deux échantillons n'y voudrait rien dire.
 */
export function segmentOrbitAt(
  segment: string,
  date: Date,
  ttMinusUtcSeconds: number,
  centralMassKg: number
): {
  periapsisKm: number;
  apoapsisKm: number;
  periodHours: number;
  distanceKm: number;
} {
  const entry = EPHEMERIS_SEGMENTS[segment];
  if (!entry) throw new Error(`segment absent : ${segment}`);
  const jd = jdTdb(date, ttMinusUtcSeconds);
  const k = Math.floor((jd - entry.startJdTdb) / entry.stepDays);
  if (k < 0 || k >= entry.sampleCount) throw new Error('date hors du segment');
  const sampleJd = entry.startJdTdb + k * entry.stepDays;
  if (entry.impulses?.some((t) => t > sampleJd && t <= jd))
    throw new Error(`manœuvre entre l'échantillon et ${date.toISOString()}`);
  const mu = G_KM3 * centralMassKg;
  const state = segmentSampleKm(entry, k);
  let position = state.slice(0, 3);
  let velocity = state.slice(3);
  const dot = (a: number[], b: number[]) =>
    a.reduce((sum, x, i) => sum + x * b[i]!, 0);
  const radius = Math.sqrt(dot(position, position));
  const semiMajor = -mu / 2 / (dot(velocity, velocity) / 2 - mu / radius);
  const h2 =
    dot(position, position) * dot(velocity, velocity) -
    dot(position, velocity) ** 2;
  const eccentricity = Math.sqrt(1 - h2 / mu / semiMajor);
  // Propagation numérique (saute-mouton) jusqu'à la date, à pas d'au plus 5 s.
  const seconds = (jd - sampleJd) * 86_400;
  const count = Math.max(1, Math.ceil(seconds / 5));
  const dt = seconds / count;
  const pull = (p: number[]) => {
    const r3 = dot(p, p) ** 1.5;
    return p.map((x) => (-mu * x) / r3);
  };
  let g = pull(position);
  for (let i = 0; i < count; i++) {
    velocity = velocity.map((v, c) => v + (g[c]! * dt) / 2);
    position = position.map((p, c) => p + velocity[c]! * dt);
    g = pull(position);
    velocity = velocity.map((v, c) => v + (g[c]! * dt) / 2);
  }
  return {
    periapsisKm: semiMajor * (1 - eccentricity),
    apoapsisKm: semiMajor * (1 + eccentricity),
    periodHours: (2 * Math.PI * Math.sqrt(semiMajor ** 3 / mu)) / 3600,
    distanceKm: Math.sqrt(dot(position, position)),
  };
}

/** Pôle nord du Soleil dans l'écliptique J2000 (éléments de Carrington : inclinaison 7,25°, nœud 75,76°). */
const SUN_POLE = ((i: number, node: number) => [
  Math.sin(i) * Math.sin(node),
  -Math.sin(i) * Math.cos(node),
  Math.cos(i),
])((7.25 * Math.PI) / 180, (75.76 * Math.PI) / 180);

/** Inclinaison (degrés) de l'orbite solaire d'une sonde sur l'ÉQUATEUR DU SOLEIL, à l'échantillon qui précède la date. */
export function solarInclinationDeg(craft: string, date: Date): number {
  const entry = EPHEMERIS_SEGMENTS[craft];
  if (!entry) throw new Error(`trajectoire absente : ${craft}`);
  const k = Math.floor(
    (jdTdb(date, 69.184) - entry.startJdTdb) / entry.stepDays
  );
  if (k < 0 || k >= entry.sampleCount) throw new Error('date hors trajectoire');
  const [x, y, z, vx, vy, vz] = segmentSampleKm(entry, k) as [
    number,
    number,
    number,
    number,
    number,
    number,
  ];
  const h = [y * vz - z * vy, z * vx - x * vz, x * vy - y * vx];
  const cos =
    h.reduce((sum, c, i) => sum + c * SUN_POLE[i]!, 0) / Math.hypot(...h);
  return (Math.acos(cos) * 180) / Math.PI;
}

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
