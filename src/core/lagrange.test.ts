import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FRONTIER_PAGES } from '../../scripts/check-source-health.mjs';
import { FRONTIER_CROSSINGS, FRONTIER_SOURCES } from '@/config/frontiers';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { collinearShare, lagrangePosition } from './lagrange';
import { KM_PER_AU } from './scaleTransition';

const DIR = 'public/assets/ephemerides/';
const files = (
  JSON.parse(readFileSync(`${DIR}manifest.json`, 'utf8')) as {
    bodies: Record<
      string,
      { file: string; startJdTdb: number; stepDays: number }
    >;
  }
).bodies;

/** Position (UA, écliptique J2000) lue dans le fichier de JPL Horizons, par cubique de Hermite. */
function read(name: string, iso: string): THREE.Vector3 {
  const { file, startJdTdb, stepDays: h } = files[name]!;
  const bytes = readFileSync(DIR + file);
  const f = new Float64Array(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)
  );
  const x = (Date.parse(iso) / 86_400_000 + 2_440_587.5 - startJdTdb) / h;
  const o = Math.floor(x) * 6;
  const u = x - Math.floor(x);
  const at = (a: number): number =>
    (2 * u ** 3 - 3 * u ** 2 + 1) * f[o + a]! +
    (u ** 3 - 2 * u ** 2 + u) * f[o + 3 + a]! * h +
    (3 * u ** 2 - 2 * u ** 3) * f[o + 6 + a]! +
    (u ** 3 - u ** 2) * f[o + 9 + a]! * h;
  return new THREE.Vector3(at(0), at(1), at(2));
}
const mass = (name: string): number =>
  Number(
    (
      CELESTIAL_CONFIG.bodies[name] ??
      CELESTIAL_CONFIG.bodies['earth']!.satellites![name]!
    ).realData!.massKg
  );
const ratio = (m: number): number => m / (m + mass('sun'));

describe('points de Lagrange', () => {
  const earth = ratio(mass('earth') + mass('moon'));

  it('met L1 et L2 de la Terre à 1,5 million de km, comme l’ESA le publie', () => {
    const l1 = (1 - collinearShare('L1', earth)) * KM_PER_AU;
    const l2 = (collinearShare('L2', earth) - 1) * KM_PER_AU;
    expect((l1 / 1e6).toFixed(1)).toBe('1.5');
    expect((l2 / 1e6).toFixed(1)).toBe('1.5');
    expect(l2).toBeGreaterThan(l1);
    expect(collinearShare('L3', earth)).toBeCloseTo(-1, 4);
  });

  it('est là où les engins se tiennent vraiment : James Webb autour de L2, SOHO autour de L1', () => {
    for (const [craft, point, from] of [
      ['jwst', 'L2', '2023-01-01'],
      ['soho', 'L1', '2023-01-01'],
    ] as const) {
      // Moyenne sur deux tours de la boucle (un an) : l'engin tourne autour du point, il n'est pas dessus.
      const mean = new THREE.Vector3();
      const steps = 73;
      for (let i = 0; i < steps; i++) {
        const day = new Date(Date.parse(from) + i * 5 * 86_400_000);
        const here = read('earth', day.toISOString());
        const next = read(
          'earth',
          new Date(day.getTime() + 3_600_000).toISOString()
        );
        const at = lagrangePosition(
          new THREE.Vector3(),
          point,
          here,
          next.sub(here),
          earth
        );
        const gap = read(craft, day.toISOString()).sub(at);
        // Dans le repère tournant : le long de la ligne Soleil-Terre, et en travers.
        const along = here.clone().normalize();
        const across = new THREE.Vector3(-along.y, along.x, 0);
        mean.add(new THREE.Vector3(gap.dot(along), gap.dot(across), gap.z));
        expect(gap.length() * KM_PER_AU).toBeLessThan(1_000_000);
      }
      expect(
        (mean.length() / steps) * KM_PER_AU,
        `${craft} autour de ${point}`
      ).toBeLessThan(150_000);
    }
  });

  it('met L4 devant Jupiter et L5 derrière : Eurybate est d’un côté, Patrocle de l’autre', () => {
    const day = '2027-01-01';
    const here = read('jupiter', day);
    const velocity = read('jupiter', '2027-01-02').sub(here);
    const at = (point: 'L4' | 'L5'): THREE.Vector3 =>
      lagrangePosition(
        new THREE.Vector3(),
        point,
        here,
        velocity,
        ratio(mass('jupiter'))
      );
    expect(at('L4').angleTo(here)).toBeCloseTo(Math.PI / 3, 6);
    for (const [body, own, other] of [
      ['eurybates', 'L4', 'L5'],
      ['patroclus', 'L5', 'L4'],
    ] as const) {
      const p = read(body, day);
      expect(p.distanceTo(at(own)), body).toBeLessThan(2.5);
      expect(p.distanceTo(at(other)), body).toBeGreaterThan(6);
    }
  });
});

describe('passages des Voyager', () => {
  it('surveille les pages que la carte cite, toutes et elles seules', () => {
    expect(FRONTIER_PAGES.map((p) => p.url).sort()).toEqual(
      // Les articles sont cités par leur DOI, qui ne change pas ; les fiches du NSSDCA ont leur propre surveillance.
      Object.values(FRONTIER_SOURCES)
        .flat()
        .map((s) => s.url)
        .filter((url) => !/doi\.org|nssdc/.test(url))
        .sort()
    );
  });

  it.each(FRONTIER_CROSSINGS.map((c) => [c.craft, c.boundary, c] as const))(
    '%s, %s : la position est celle du fichier, la distance celle que la NASA publie',
    (craft, _boundary, { date, at, publishedAu }) => {
      const p = read(craft, date);
      expect(p.distanceTo(new THREE.Vector3(...at))).toBeLessThan(0.01);
      expect(Math.round(p.length())).toBe(publishedAu);
    }
  );
});
