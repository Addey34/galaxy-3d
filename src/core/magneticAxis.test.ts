import { Body, GeoVector, RotationAxis } from 'astronomy-engine';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { MAGNETIC_SHIELDS, URANUS_DAY } from '@/config/magneticShields';
import { equatorialToScene } from './frames';
import { bodyDirectionToScene, type RemeasuredDay } from './magneticAxis';

const LIGHT_DAY_AU = 173.1446;

/** La longitude EST du centre du disque d'Uranus vu de la Terre, dans ce système de longitudes. */
function centralLongitude(iso: string, day?: RemeasuredDay): number {
  const seen = GeoVector(Body.Uranus, new Date(iso), false);
  const light = Math.hypot(seen.x, seen.y, seen.z) / LIGHT_DAY_AU;
  const left = new Date(Date.parse(iso) - light * 86_400_000);
  const toEarth = equatorialToScene(-seen.x, -seen.y, -seen.z);
  const along = (lon: number): number =>
    toEarth.dot(bodyDirectionToScene(Body.Uranus, [0, lon], left, day));
  return (
    (THREE.MathUtils.radToDeg(Math.atan2(along(90), along(0))) + 360) % 360
  );
}
const apart = (a: number, b: number): number =>
  Math.abs(((a - b + 540) % 360) - 180);

/** Lamy et al. 2025, tables 1 et 2 (version libre, Research Square rs-3876131), lues le 2027-01-01. */
describe('le jour d’Uranus remesuré par Hubble', () => {
  // La date est celle du début de la pose, la longitude celle de son milieu.
  const middle = (iso: string, seconds: number): string =>
    new Date(Date.parse(iso) + seconds * 500).toISOString();

  it.each([
    ['2005-08-10T00:32:04Z', 1200, 306.4],
    ['2011-11-13T07:41:13Z', 1000, 66.8],
    ['2011-11-29T02:09:24Z', 1000, 45.6],
    ['2012-09-27T15:00:19Z', 1250, 179.3],
    ['2017-09-30T07:00:30Z', 2518, 24.0],
    ['2022-10-10T11:05:35Z', 2277, 26.3],
    ['2022-12-18T00:45:28Z', 1445, 171.0],
  ])('%s : le centre du disque', (iso, seconds, published) => {
    expect(
      apart(centralLongitude(middle(iso, seconds), URANUS_DAY), published)
    ).toBeLessThan(0.3);
  });

  it('l’ancien jour donnait les anciennes longitudes', () => {
    for (const [iso, seconds, published] of [
      ['2011-11-29T02:09:24Z', 1000, 319.5],
      ['2012-09-27T15:00:19Z', 1250, 162.6],
    ] as const)
      expect(
        apart(centralLongitude(middle(iso, seconds)), published)
      ).toBeLessThan(0.3);
  });

  /**
   * Le repère de Voyager : la sonde y passe au-dessus de 302° au plus près (position de JPL Horizons, lue le 2027-01-01). C'est le lien entre
   * la longitude de l'axe publiée en 1986 et le nouveau système.
   */
  it('le passage de Voyager 2 relie les deux repères', () => {
    const craft = equatorialToScene(
      -101996.5034619314,
      -14968.06964557408,
      -29247.84985198721
    );
    const along = (lon: number): number =>
      craft.dot(
        bodyDirectionToScene(
          Body.Uranus,
          [0, lon],
          new Date('1986-01-24T17:59:45Z'),
          URANUS_DAY
        )
      );
    const east = THREE.MathUtils.radToDeg(Math.atan2(along(90), along(0)));
    expect(apart(302 - 50.6, east)).toBeLessThan(1);
    expect(MAGNETIC_SHIELDS.uranus.pole![1]).toBeCloseTo(
      53.6 - 50.6 + 180,
      6
    );
  });

  it('part de la vitesse de l’UAI que la scène connaît, et l’allonge de 28 s', () => {
    const at = (ms: number): number =>
      RotationAxis(Body.Uranus, new Date(ms)).spin;
    const start = Date.UTC(2026, 0, 1);
    expect((at(start + 8_640_000) - at(start)) * 10).toBeCloseTo(
      URANUS_DAY.iauRate,
      3
    );
    const hours = (rate: number): number => (360 * 24) / Math.abs(rate);
    expect(
      (hours(URANUS_DAY.rate) - hours(URANUS_DAY.iauRate)) * 3600
    ).toBeCloseTo(28, 0);
  });
});

describe('un axe magnétique daté', () => {
  it.each(['jupiter', 'uranus'] as const)(
    '%s : même angle avec l’axe de rotation, un tour par jour',
    (planet) => {
      const { pole, dated } = MAGNETIC_SHIELDS[planet];
      const at = (iso: string): THREE.Vector3 =>
        bodyDirectionToScene(dated!.body, pole!, new Date(iso), dated!.day);
      const axis = at('2027-01-01T00:00:00Z');
      const { north } = RotationAxis(
        dated!.body,
        new Date('2027-01-01T00:00:00Z')
      );
      const up = equatorialToScene(north.x, north.y, north.z);
      expect(THREE.MathUtils.radToDeg(axis.angleTo(up))).toBeCloseTo(
        90 - pole![0],
        1
      );
      expect(axis.length()).toBeCloseTo(1, 9);
      expect(axis.angleTo(at('2027-01-01T05:00:00Z'))).toBeGreaterThan(0.2);
    }
  );
});
