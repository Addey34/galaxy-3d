/**
 * CE QU'UNE ACTIVITÉ LIT DANS LES FICHIERS LIVRÉS (lot 31, 2026-12-31) : une comète à une date, dans sa trajectoire d'Horizons ; le bord
 * d'un anneau de Saturne, dans l'occultation que la scène dessine. À la construction seulement.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import COMET_TAILS from '@/config/cometTails.json';
import RING from '@/config/ringProfileSaturn.json';
import type { CometReader, RingEdgeReader } from '@/core/activityValues';
import {
  SOLAR_WIND_KM_S,
  cometStateAt,
  gasTailDirection,
  tailLengthAu,
} from '@/core/cometTails';
import {
  HorizonsEphemerisService,
  type HorizonsBodyManifest,
} from '@/core/HorizonsEphemerisService';
import { KM_PER_AU } from '@/core/ScaleService';
import { MU_SUN_AU3_PER_DAY2 } from '@/core/twoBodyPropagation';

const DIR = resolve('public/assets/ephemerides');

export const catalogueCometReader: CometReader = (body, at) => {
  const tail = (COMET_TAILS as Record<string, { h: number; k: number }>)[body];
  const { bodies } = JSON.parse(
    readFileSync(`${DIR}/manifest.json`, 'utf8')
  ) as { bodies: Record<string, HorizonsBodyManifest> };
  const manifest = bodies[body];
  if (!tail || !manifest) return undefined;
  const file = readFileSync(`${DIR}/${manifest.file}`);
  const samples = new Float64Array(
    file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
  );
  // Le constructeur est privé pour TypeScript seulement (même détour que `core/horizonsTestFixture.ts`).
  type Ctor = new (bodies: Map<string, unknown>) => HorizonsEphemerisService;
  const service = new (HorizonsEphemerisService as unknown as Ctor)(
    new Map([
      [body, { manifest, samples, dynamics: { mu: MU_SUN_AU3_PER_DAY2 } }],
    ])
  );
  const state = cometStateAt(
    (date) => service.getHeliocentricAU(body, date),
    at.getTime()
  );
  if (!state) return undefined;
  const r = state.position.length();
  return {
    sunKm: r * KM_PER_AU,
    lengthKm: tailLengthAu(tail.h, tail.k, r) * KM_PER_AU,
    speedKmS: (state.velocity.length() * KM_PER_AU) / 86_400,
    windKmS: SOLAR_WIND_KM_S,
    lagDeg: (gasTailDirection(state).angleTo(state.position) * 180) / Math.PI,
  };
};

/** Le jour où les relevés de queues (`scripts/generate-comet-tails.mjs`) ont été lus à leur source. */
export const COMET_READINGS_ACCESSED = '2026-12-31';

export const RING_SOURCE_URL = RING.source.url;

/** Le premier rayon après `afterKm` où l'anneau laisse passer presque toute la lumière sur deux cents kilomètres. */
export const catalogueRingEdgeReader: RingEdgeReader = (afterKm) => {
  const light = Buffer.from(RING.transmission, 'base64');
  const { firstKm, stepKm } = RING;
  const span = Math.round(200 / stepKm);
  for (
    let i = Math.ceil((afterKm - firstKm) / stepKm);
    i + span < RING.samples;
    i++
  )
    if (light.subarray(i, i + span).every((value) => value > 230))
      return firstKm + i * stepKm;
  return undefined;
};
