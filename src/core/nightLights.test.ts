import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import {
  countryAt,
  growth,
  LIGHT_PLACES,
  lightsOf,
  mixAt,
  type NightLightsFile,
} from './nightLights';

const file = JSON.parse(
  readFileSync('public/assets/night-lights/index.json', 'utf8')
) as NightLightsFile;
const ratio = (country: string | null, from: number, to: number): number =>
  growth(lightsOf(file, country), from, to)!;

test('le pays d’un endroit se lit du nord au sud, d’ouest en est', () => {
  const small = {
    ...file,
    north: 75,
    south: -55,
    lands: { columns: 4, rows: 2, count: 1, mean: 0 },
    countries: ['AA', 'BB'],
  };
  const codes = new Uint8Array([1, 0, 0, 255, 0, 0, 2, 0]);
  expect(countryAt(small, codes, 74, -179)).toBe('AA');
  expect(countryAt(small, codes, -54, 10)).toBe('BB');
  expect(countryAt(small, codes, 74, 100)).toBeNull();
  expect(countryAt(small, codes, 74, 10)).toBeNull();
  expect(countryAt(small, codes, 80, -179)).toBeNull();
});

test('ce que disent la visite et la fiche tient aux données livrées', () => {
  expect(file.periods).toHaveLength(11);
  expect(ratio(null, 0, 10)).toBeCloseTo(2.6, 1);
  expect(ratio('CN', 0, 10)).toBeGreaterThan(9.5);
  expect(ratio('CN', 0, 10)).toBeLessThan(10.5);
  expect(ratio('IN', 0, 10)).toBeGreaterThan(5.5);
  expect(ratio('IN', 0, 10)).toBeLessThan(6.5);
  expect(ratio('SY', 5, 7)).toBeLessThan(1 / 3);
  expect(ratio('UA', 9, 10)).toBeLessThan(0.4);
  expect(ratio('FR', 9, 10)).toBeLessThan(0.9);
  const [north, south] = ['KP', 'KR'].map((c) => lightsOf(file, c)[10]!);
  expect(south! / north!).toBeGreaterThan(50);
});

test('chaque lieu nomme un pays que le fichier connaît', () => {
  for (const { country, from, to } of LIGHT_PLACES) {
    if (country) expect(file.countries).toContain(country);
    expect(from).toBeLessThan(to);
    expect(to).toBeLessThan(file.periods.length);
  }
});

test('un pays presque sans lumière au départ ne donne pas de rapport', () => {
  expect(growth([3, 90], 0, 1)).toBeNull();
  expect(growth([100, 250], 0, 1)).toBe(2.5);
});

test('entre deux périodes, deux cartes se fondent ; à la dernière, une seule', () => {
  expect(mixAt(2.25, 11)).toEqual({ from: 2, to: 3, blend: 0.25 });
  expect(mixAt(10, 11)).toEqual({ from: 10, to: 10, blend: 0 });
});
