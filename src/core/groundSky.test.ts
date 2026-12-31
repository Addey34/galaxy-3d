import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { Body, Illumination, Observer, SearchRiseSet } from 'astronomy-engine';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import witnesses from '../../scripts/ground-sky-witnesses.json';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { bodyDynamics } from '@/config/gravity';
import { publishedAlbedo } from '@/config/displayAlbedo';
import snapshot from '@/config/factSources.snapshot.json';
import {
  CLOUDED_ALBEDO,
  GROUND_AIR,
  hasGroundSky,
  orientationAt,
  solarDayOf,
} from '@/config/groundSky';
import { EphemerisService } from './EphemerisService';
import {
  apparentMagnitude,
  crossings,
  EARTH_SUNRISE_DEG,
  fromGround,
  groundFrame,
  horizonCircle,
  projectSky,
  skyPoint,
  solarHour,
  type V3,
} from './groundSky';
import { HorizonsEphemerisService } from './HorizonsEphemerisService';
import { KM_PER_AU } from './scaleTransition';
import './timeScale';

const all = flattenBodies(CELESTIAL_CONFIG);
const engine = new EphemerisService();
let horizons: HorizonsEphemerisService;
const parents: Record<string, string> = {
  moon: 'earth',
  phobos: 'mars',
  titan: 'saturn',
  io: 'jupiter',
  europa: 'jupiter',
  charon: 'pluto',
};

/** La même règle que la scène : le fichier d'Horizons, sinon astronomy-engine. */
function position(name: string, date: Date): V3 {
  if (name === 'sun') return { x: 0, y: 0, z: 0 };
  const parent = parents[name];
  if (!parent || name === 'moon')
    return (
      horizons.getHeliocentricAU(name, date) ??
      engine.getHeliocentricAU(all.get(name)!.astroBody!, date)
    );
  const p = position(parent, date);
  const r =
    parent === 'jupiter'
      ? engine.getJupiterMoonRelativeAU(name as 'io' | 'europa', date)
      : horizons.getParentRelativeAU(name, parent, date);
  if (!r) throw new Error(`pas de position : ${name}`);
  return { x: p.x + r.x, y: p.y + r.y, z: p.z + r.z };
}
const look = (
  world: string,
  lat: number,
  lon: number,
  target: string,
  date: Date
) => {
  const cfg = all.get(world)!;
  const { pole, meridian } = orientationAt(world, cfg, date)!;
  const frame = groundFrame(pole, meridian, lat, lon);
  return skyPoint(
    frame,
    fromGround(
      frame,
      position(world, date),
      Number(cfg.realData!.radiusKm) / KM_PER_AU,
      position(target, date)
    )
  );
};

describe('le ciel vu du sol', () => {
  beforeAll(async () => {
    const root = resolve('public/assets/ephemerides');
    const base = 'https://example.test/assets/ephemerides/manifest.json';
    vi.stubGlobal('window', {
      location: { href: base, origin: 'https://example.test' },
    });
    vi.stubGlobal('fetch', async (url: string | URL) => {
      const name = new URL(String(url)).pathname.split('/').pop()!;
      const bytes = readFileSync(resolve(root, name));
      return {
        ok: true,
        json: async () => JSON.parse(bytes.toString('utf8')),
        arrayBuffer: async () =>
          bytes.buffer.slice(
            bytes.byteOffset,
            bytes.byteOffset + bytes.byteLength
          ),
      };
    });
    horizons = await HorizonsEphemerisService.load(
      base,
      bodyDynamics(CELESTIAL_CONFIG)
    );
    vi.unstubAllGlobals();
  }, 60_000);

  it('retrouve la hauteur et la direction que JPL Horizons donne, sur huit mondes', () => {
    let worst = 0;
    for (const row of witnesses.rows) {
      const [world, lat, lon, target, when, az, alt] = row as [
        string,
        number,
        number,
        string,
        string,
        number,
        number,
      ];
      const date = new Date(`${when} UTC`);
      const seen = look(world, lat, lon, target, date);
      const across =
        (((seen.azDeg - az + 540) % 360) - 180) *
        Math.cos((alt * Math.PI) / 180);
      const off = Math.hypot(seen.altDeg - alt, across);
      worst = Math.max(worst, off);
      expect(
        off,
        `${world} → ${target}, ${when} : ${JSON.stringify(seen)}`
      ).toBeLessThan(0.5);
    }
    expect(worst).toBeGreaterThan(0);
  });

  it('lève et couche le Soleil sur Paris à l’heure de l’IMCCE et d’astronomy-engine', () => {
    const from = Date.parse('2026-12-31T00:00:00Z');
    const earth = all.get('earth')!;
    const altitude = (ms: number) =>
      look('earth', 48.8566, 2.3522, 'sun', new Date(ms)).altDeg;
    const [rise, set] = crossings(
      altitude,
      from,
      86_400_000,
      EARTH_SUNRISE_DEG
    );
    expect(earth.kind).toBe('planet');
    expect([rise!.rising, set!.rising]).toEqual([true, false]);
    // IMCCE, lu le 2026-12-31 : lever 7 h 45,7 et coucher 16 h 01,7 (TU), pour le CENTRE du Soleil.
    expect(
      Math.abs(rise!.ms - Date.parse('2026-12-31T07:45:42Z'))
    ).toBeLessThan(150_000);
    expect(Math.abs(set!.ms - Date.parse('2026-12-31T16:01:42Z'))).toBeLessThan(
      150_000
    );
    for (const [direction, mine] of [
      [1, rise],
      [-1, set],
    ] as const) {
      const theirs = SearchRiseSet(
        Body.Sun,
        new Observer(48.8566, 2.3522, 0),
        direction,
        new Date(from),
        1
      )!.date.getTime();
      expect(Math.abs(mine!.ms - theirs)).toBeLessThan(30_000);
    }
  });

  it('compte midi quand le Soleil passe au plus haut, dans les deux sens de rotation', () => {
    const pole = { x: 0, y: 1, z: 0 };
    const meridian = { x: 1, y: 0, z: 0 };
    // L'est, à 90° : pôle × méridien.
    const quarter = { x: 0, y: 0, z: -1 };
    expect(solarHour(pole, meridian, 0, meridian, 1)).toBeCloseTo(12);
    expect(solarHour(pole, meridian, 0, quarter, 1)).toBeCloseTo(6);
    expect(solarHour(pole, meridian, 0, quarter, -1)).toBeCloseTo(18);
  });

  it('donne à Vénus son jour de 117 jours, à l’envers, et à Mars le sien', () => {
    const at = new Date('2026-12-31T00:00:00Z');
    const day = (name: string, year: number) =>
      solarDayOf(name, all.get(name)!, year, at)!;
    // NSSDCA, « Length of day » : Vénus 2 802 h, la Lune 708,7 h, Mars 24,6597 h, Mercure 4 222,6 h.
    expect(day('venus', 224.701) * 24).toBeCloseTo(-2802, -1);
    expect(day('mars', 686.98) * 24).toBeCloseTo(24.6597, 2);
    expect(day('moon', 365.256) * 24).toBeCloseTo(708.7, 0);
    expect(day('mercury', 87.969) * 24).toBeCloseTo(4222.6, -1);
    expect(day('triton', 60_190)).toBeCloseTo(-5.8763, 3);
  });

  it('un jour ou une nuit polaire n’a ni lever ni coucher', () => {
    const altitude = (ms: number) =>
      look('earth', 78, 15, 'sun', new Date(ms)).altDeg;
    expect(
      crossings(
        altitude,
        Date.parse('2026-12-31T00:00:00Z'),
        86_400_000,
        EARTH_SUNRISE_DEG
      )
    ).toEqual([]);
  });

  it('donne aux planètes l’éclat d’astronomy-engine, à moins d’une magnitude', () => {
    const snap = (
      snapshot as unknown as {
        nssdca: { bodies: Record<string, { geometricAlbedo?: number }> };
      }
    ).nssdca.bodies;
    for (const [name, value] of Object.entries(CLOUDED_ALBEDO))
      expect(value, name).toBe(snap[name]!.geometricAlbedo);
    for (const when of ['2026-12-31', '2027-03-15', '2027-08-01']) {
      const date = new Date(`${when}T00:00:00Z`);
      for (const [name, body] of [
        ['mercury', Body.Mercury],
        ['venus', Body.Venus],
        ['mars', Body.Mars],
        ['jupiter', Body.Jupiter],
        ['uranus', Body.Uranus],
        ['neptune', Body.Neptune],
      ] as const) {
        const light = Illumination(body, date);
        const mine = apparentMagnitude({
          albedo: CLOUDED_ALBEDO[name] ?? publishedAlbedo(name)!,
          radiusAu: Number(all.get(name)!.realData!.radiusKm) / KM_PER_AU,
          fromSunAu: light.helio_dist,
          fromEyeAu: light.geo_dist,
          phaseRad: (light.phase_angle * Math.PI) / 180,
          bare: name === 'mercury' || name === 'mars',
        });
        expect(
          Math.abs(mine - light.mag),
          `${name} ${when} ${mine}`
        ).toBeLessThan(1);
      }
    }
  });

  it('projette le centre au centre, et l’horizon sur son cercle', () => {
    const view = { azDeg: 180, altDeg: 30 };
    expect(projectSky(view, view)!.x).toBeCloseTo(0);
    expect(projectSky(view, view)!.y).toBeCloseTo(0);
    const circle = horizonCircle(30);
    for (const azDeg of [120, 150, 180, 230]) {
      const p = projectSky({ azDeg, altDeg: 0 }, view)!;
      expect(Math.hypot(p.x, p.y - circle.y)).toBeCloseTo(circle.radius);
    }
    // À droite du sud, l'ouest.
    expect(projectSky({ azDeg: 200, altDeg: 30 }, view)!.x).toBeGreaterThan(0);
  });

  it('n’ouvre que les mondes qui ont un sol et une rotation datée', () => {
    const open = [...all]
      .filter(([n, c]) => hasGroundSky(n, c))
      .map(([n]) => n);
    for (const name of ['earth', 'moon', 'mars', 'venus', 'titan', 'pluto'])
      expect(open).toContain(name);
    for (const name of ['sun', 'jupiter', 'saturn', 'uranus', 'neptune'])
      expect(open).not.toContain(name);
    for (const name of Object.keys(GROUND_AIR)) expect(open).toContain(name);
  });
});
