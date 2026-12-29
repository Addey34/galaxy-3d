import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { NEPTUNE_ARCS } from '@/config/ringStructures';
import { arcLongitudeDeg, ringDirection } from './ringArcs';
import { horizonsServiceFromDisk } from './horizonsTestFixture';

/**
 * La nuit du 23 août 2016 au VLT (Souami et al. 2022) : la même équipe relève la longitude de Fraternité ET celle de Galatée. La
 * lumière met 4 heures à venir de Neptune : les deux arcs et la lune y ont tourné de plus de 130 degrés.
 */
const LIGHT_DAYS = (28.959 * 499.004784) / 86_400;
const atNeptune = (utc: string): Date =>
  new Date(Date.parse(utc) - LIGHT_DAYS * 86_400_000);
const gap = (a: number, b: number): number =>
  Math.abs(((((a - b) % 360) + 540) % 360) - 180);

describe('les arcs de Neptune', () => {
  it('avancée depuis Voyager, Fraternité tombe là où le VLT l’a vue 27 ans après, à deux fois l’erreur publiée', () => {
    const { motion } = NEPTUNE_ARCS;
    const seen = arcLongitudeDeg(motion, atNeptune('2016-08-23T05:33:51.958Z'));
    expect(gap(seen, 217.43)).toBeLessThan(0.6);
    // Sans le trajet de la lumière, elle serait ailleurs.
    const late = arcLongitudeDeg(motion, new Date('2016-08-23T05:33:51.958Z'));
    expect(gap(late, 217.43)).toBeGreaterThan(100);
  });

  it('le repère est le bon : notre Galatée y est à la longitude mesurée la même nuit', () => {
    const service = horizonsServiceFromDisk();
    const date = atNeptune('2016-08-23T04:25:22.520Z');
    const at = (ms: number): THREE.Vector3 => {
      const moment = new Date(date.getTime() + ms);
      const v = service.getParentRelativeAU('galatea', 'neptune', moment)!;
      return new THREE.Vector3(v.x, v.y, v.z).normalize();
    };
    // Le plan de son orbite est celui de l'équateur à 0,06 degré près ; elle tourne dans le sens de la planète.
    const pole = new THREE.Vector3()
      .crossVectors(at(0), at(7_200_000))
      .normalize();
    const expected = ringDirection(259.58, pole, new THREE.Vector3());
    expect(THREE.MathUtils.radToDeg(at(0).angleTo(expected))).toBeLessThan(0.6);
    // Le sens inverse, ou un nœud pris de l'autre côté, la manquerait de loin.
    const mirrored = ringDirection(-259.58, pole, new THREE.Vector3());
    expect(THREE.MathUtils.radToDeg(at(0).angleTo(mirrored))).toBeGreaterThan(
      20
    );
  });
});
