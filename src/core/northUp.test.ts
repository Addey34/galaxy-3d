import { expect, test } from 'vitest';
import * as THREE from 'three';
import { northUpAxis, northUpShare, turnTowards } from './northUp';

const UP = new THREE.Vector3(0, 1, 0);
/** Le pôle d'Uranus, presque couché ; et un pôle à l'opposé de l'axe de la scène. */
const LYING = new THREE.Vector3(Math.sin(1.7), Math.cos(1.7), 0);

test('de loin rien ne change, de près le nord est en haut', () => {
  expect(northUpShare(5, 1, 20)).toBe(0);
  expect(northUpShare(2.6, 1, 20)).toBe(0);
  expect(northUpShare(1.5, 1, 20)).toBe(1);
  expect(northUpShare(1.01, 1, -62)).toBe(1);
  const middle = northUpShare(2.1, 1, 20);
  expect(middle).toBeGreaterThan(0.2);
  expect(middle).toBeLessThan(0.8);
  // Une plongée s'arrête à quatre rayons au plus : elle a le nord en haut, puis le rend quand on repart.
  expect(northUpShare(4, 1, 20)).toBe(0);
  expect(northUpShare(4, 1, 20, true)).toBe(1);
  expect(northUpShare(6, 1, 20, true)).toBe(0);
  // Le rayon affiché compte, pas la distance seule.
  expect(northUpShare(15, 10, 0)).toBe(1);
  expect(northUpShare(1, 0, 0)).toBe(0);
});

test('au pôle, on garde l’axe de la scène : il se traverse', () => {
  expect(northUpShare(1.2, 1, 90)).toBe(0);
  expect(northUpShare(1.2, 1, -88)).toBe(0);
  expect(northUpShare(1.2, 1, 76)).toBe(1);
});

test('l’axe va d’un bout à l’autre sans détour ni valeur vide', () => {
  const out = new THREE.Vector3();
  expect(northUpAxis(LYING, 0, out).angleTo(UP)).toBe(0);
  expect(northUpAxis(LYING, 1, out).angleTo(LYING)).toBeCloseTo(0, 6);
  const half = northUpAxis(LYING, 0.5, out).clone();
  expect(half.angleTo(UP)).toBeCloseTo(0.85, 5);
  expect(half.angleTo(LYING)).toBeCloseTo(0.85, 5);
  for (const share of [0.25, 0.5, 0.75])
    expect(
      northUpAxis(new THREE.Vector3(0, -1, 0), share, out).length()
    ).toBeCloseTo(1, 6);
});

test('l’axe ne tourne pas plus vite que permis, et arrive', () => {
  const axis = UP.clone();
  turnTowards(axis, LYING, 0.1);
  expect(axis.angleTo(UP)).toBeCloseTo(0.1, 5);
  for (let i = 0; i < 20; i++) turnTowards(axis, LYING, 0.1);
  expect(axis.angleTo(LYING)).toBeCloseTo(0, 6);
});
