import { Body, HelioVector } from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import './timeScale';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { BodyPositionResolver } from './BodyPositionResolver';
import { EphemerisService } from './EphemerisService';
import { horizonsServiceFromDisk } from './horizonsTestFixture';
import {
  MAX_MOON_SHADOWS,
  nextShadowPassage,
  shadowingMoons,
  sunlightThroughMoons,
  type ShadowMoon,
} from './moonShadows';
import { OrbitalElementsService } from './OrbitalElementsService';

const AU_KM = 149_597_870.7;
const SUN_RADIUS_AU = 696_000 / AU_KM;
const LIGHT_S_PER_AU = 499.004784;
const MINUTE = 60_000;
const TO_SUN = { x: 1, y: 0, z: 0 };

/** Les positions que l'application emploie : le fichier Horizons d'abord, puis astronomy-engine. */
const positions = new BodyPositionResolver(
  new EphemerisService(),
  new OrbitalElementsService(),
  horizonsServiceFromDisk(),
  new Map([
    ...Object.keys(CELESTIAL_CONFIG.bodies['jupiter']!.satellites!).map(
      (moon) => [moon, 'jupiter'] as const
    ),
    ...Object.keys(CELESTIAL_CONFIG.bodies['saturn']!.satellites!).map(
      (moon) => [moon, 'saturn'] as const
    ),
  ]),
  new Map([
    ['jupiter', Body.Jupiter],
    ['saturn', Body.Saturn],
  ])
);

/** Les lunes dont le centre de l'ombre est sur le disque, à l'heure où on les VOIT de la Terre. */
function seenFromEarth(
  planet: 'jupiter' | 'saturn',
  names: readonly string[],
  observedMs: number,
  inside: (radius: number) => number = () => 1
): string {
  const cfg = CELESTIAL_CONFIG.bodies[planet]!;
  const earth = HelioVector(Body.Earth, new Date(observedMs));
  const place = (ms: number) =>
    positions.resolve(planet, cfg, new Date(ms))!.clone();
  const body = planet === 'jupiter' ? Body.Jupiter : Body.Saturn;
  const v = HelioVector(body, new Date(observedMs));
  const distance = Math.hypot(v.x - earth.x, v.y - earth.y, v.z - earth.z);
  const ms = observedMs - distance * LIGHT_S_PER_AU * 1000;
  const at = place(ms);
  const toSun = at.clone().negate().normalize();
  const radiusKm = cfg.realData!.radiusKm!;
  return names
    .filter((name) => {
      const moon = cfg.satellites![name]!;
      const p = positions
        .resolve(name, moon, new Date(ms))!
        .clone()
        .multiplyScalar(AU_KM / radiusKm);
      const along = p.dot(toSun);
      const across = p.addScaledVector(toSun, -along).length();
      return along > 0 && across < inside(moon.realData!.radiusKm! / radiusKm);
    })
    .join('+');
}

/** Les minutes où la réponse change, avec ce qu'elle devient. */
function changes(
  from: string,
  to: string,
  read: (ms: number) => string
): [string, string][] {
  const out: [string, string][] = [];
  let last = read(Date.parse(from));
  for (let ms = Date.parse(from); ms <= Date.parse(to); ms += MINUTE) {
    const now = read(ms);
    if (now !== last) out.push([new Date(ms).toISOString().slice(11, 16), now]);
    last = now;
  }
  return out;
}
const minutes = (hhmm: string): number =>
  Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3));

describe("l'heure des ombres, contre des heures publiées", () => {
  it('24 janvier 2015 : trois ombres sur Jupiter de 06:28 à 06:52 UT (Astronomy Now)', () => {
    const seen = changes('2015-01-24T02:30:00Z', '2015-01-24T10:00:00Z', (ms) =>
      seenFromEarth('jupiter', ['io', 'europa', 'callisto'], ms)
    );
    const triple = seen.findIndex(([, who]) => who === 'io+europa+callisto');
    expect(Math.abs(minutes(seen[triple]![0]) - minutes('06:28'))).toBeLessThan(
      3
    );
    expect(
      Math.abs(minutes(seen[triple + 1]![0]) - minutes('06:52'))
    ).toBeLessThan(3);
    expect(seen[triple + 1]![1]).toBe('europa+callisto');
    // Les entrées de Callisto et de Io, et la dernière sortie (EarthSky, heures du centre des États-Unis converties).
    expect(Math.abs(minutes(seen[0]![0]) - minutes('03:11'))).toBeLessThan(3);
    expect(Math.abs(minutes(seen[1]![0]) - minutes('04:35'))).toBeLessThan(3);
    expect(Math.abs(minutes(seen.at(-1)![0]) - minutes('09:22'))).toBeLessThan(
      3
    );
  });

  it('18 juillet 2025 : Titan entièrement sur Saturne de 07:00 à 12:05 UT (J. Stieber)', () => {
    const seen = changes(
      '2025-07-18T05:00:00Z',
      '2025-07-18T14:00:00Z',
      // « fully on the disc » : l'ombre tout entière, pas son centre.
      (ms) => seenFromEarth('saturn', ['titan'], ms, (radius) => 1 - radius)
    );
    expect(seen.map(([, who]) => who)).toEqual(['titan', '']);
    // Le disque est pris rond ; Saturne est aplatie, et Titan y passait loin de l'équateur : un quart d'heure de marge.
    expect(Math.abs(minutes(seen[0]![0]) - minutes('07:00'))).toBeLessThan(16);
    expect(Math.abs(minutes(seen[1]![0]) - minutes('12:05'))).toBeLessThan(16);
  });
});

describe("la lumière qui reste dans l'ombre", () => {
  const sunAngle = Math.asin(SUN_RADIUS_AU / 5.2);
  const io: ShadowMoon = { x: 5.9, y: 0, z: 0, radius: 0.0255 };

  it('noir au centre, plein soleil à côté, une pénombre entre les deux', () => {
    const at = (z: number) =>
      sunlightThroughMoons(
        { x: Math.sqrt(1 - z * z), y: 0, z },
        TO_SUN,
        sunAngle,
        [io]
      );
    expect(at(0)).toBe(0);
    expect(at(0.05)).toBe(1);
    const half = at(io.radius);
    expect(half).toBeGreaterThan(0.4);
    expect(half).toBeLessThan(0.6);
  });

  it('une lune derrière la planète ne fait pas d’ombre dessus', () => {
    const behind = { ...io, x: -5.9 };
    expect(
      sunlightThroughMoons({ x: 1, y: 0, z: 0 }, TO_SUN, sunAngle, [behind])
    ).toBe(1);
    expect(shadowingMoons(TO_SUN, sunAngle, [behind])).toEqual([]);
  });

  it('garde les plus grosses, jamais plus que le nuanceur n’en reçoit', () => {
    const many = Array.from({ length: 7 }, (_, i) => ({
      ...io,
      radius: 0.01 + i / 1000,
    }));
    const kept = shadowingMoons(TO_SUN, sunAngle, [
      ...many,
      { ...io, radius: 0.0005 },
      { ...io, z: 3 },
    ]);
    expect(kept).toHaveLength(MAX_MOON_SHADOWS);
    expect(kept[0]!.radius).toBeCloseTo(0.016);
  });
});

describe('le prochain passage', () => {
  const HOUR = 3_600_000;
  // Une ombre de deux heures toutes les quarante-deux heures, comme Io.
  const any = (ms: number): boolean =>
    ((ms % (42 * HOUR)) + 42 * HOUR) % (42 * HOUR) < 2 * HOUR;

  it('le trouve à la minute, et saute celui qui est en cours', () => {
    const found = nextShadowPassage(5 * HOUR, 60 * 24 * HOUR, any)!;
    expect(Math.abs(found.start - 42 * HOUR)).toBeLessThan(MINUTE);
    expect(Math.abs(found.end - 44 * HOUR)).toBeLessThan(MINUTE);
    const later = nextShadowPassage(43 * HOUR, 60 * 24 * HOUR, any)!;
    expect(Math.abs(later.start - 84 * HOUR)).toBeLessThan(MINUTE);
  });

  it('dit qu’il n’y en a pas', () => {
    expect(nextShadowPassage(0, 24 * HOUR, () => false)).toBeNull();
    expect(nextShadowPassage(5 * HOUR, 10 * HOUR, any)).toBeNull();
  });
});
