import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import {
  CROWD_SCENES,
  CROWD_STRIDE,
  FIRST_OBJECT,
  crowdAt,
  groupAt,
  monthIndex,
  planeDrift,
  sceneMonth,
  yearOf,
  type OrbitCrowdFile,
} from './orbitCrowd';

const file = JSON.parse(
  readFileSync('public/assets/orbit-crowd/index.json', 'utf8')
) as OrbitCrowdFile;
const bytes = readFileSync('public/assets/orbit-crowd/objects.bin');
const objects = new Uint16Array(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length)
);
const at = (year: number, month: number): number =>
  monthIndex(file, [year, month]);

test('le fichier des objets et celui des comptes disent la même chose', () => {
  expect(objects).toHaveLength(file.objects * CROWD_STRIDE);
  for (const month of [at(1957, 10), at(1999, 12), file.months - 1]) {
    const found = [0, 0, 0];
    for (let i = 0; i < objects.length; i += CROWD_STRIDE)
      if (objects[i]! <= month && objects[i + 1]! > month)
        found[objects[i + 5]! % 4]!++;
    expect(found).toEqual(crowdAt(file, month));
  }
});

test('ce que racontent la fiche et la visite tient aux données livrées', () => {
  const [satellites, , debris] = crowdAt(file, file.months - 1);
  // Un satellite sur deux, et plus, est un Starlink.
  expect(file.starlink / satellites!).toBeGreaterThan(0.5);
  expect(groupAt(objects, 4, file.months - 1)).toBe(file.starlink);
  // Plus de quatre objets sur cinq restent à moins de 2 000 km.
  let [up, low] = [0, 0];
  for (let i = 0; i < objects.length; i += CROWD_STRIDE)
    if (objects[i + 1]! >= file.months) {
      up++;
      if (objects[i + 3]! < 200) low++;
    }
  expect(low / up).toBeGreaterThan(0.8);
  // Plus de satellites que de débris, pour la première fois depuis les années 60.
  expect(satellites!).toBeGreaterThan(debris!);
  // Les débris de 2007 sont encore là pour plus de la moitié ; ceux de 2021, bien plus bas, sont presque tous retombés.
  const fengyun = groupAt(objects, 1, at(2007, 2));
  expect(fengyun).toBeGreaterThan(3000);
  expect(groupAt(objects, 1, file.months - 1) / fengyun).toBeGreaterThan(0.5);
  const cosmos = groupAt(objects, 3, at(2021, 11));
  expect(cosmos).toBeGreaterThan(1500);
  expect(groupAt(objects, 3, file.months - 1)).toBeLessThan(20);
  expect(groupAt(objects, 2, at(2009, 2))).toBeGreaterThan(2000);
});

test('le plan d’une orbite tourne à la vitesse connue', () => {
  const perDay = (half: number, tilt: number): number =>
    ((planeDrift(half, 0, (tilt * Math.PI) / 180) * 180) / Math.PI) *
    (1 / 30.4375);
  // Une orbite « héliosynchrone » est celle dont le plan suit le Soleil : 360 degrés par an, à 800 km et 98,6 degrés.
  expect(perDay(7178 / 6378, 98.6)).toBeCloseTo(360 / 365.2422, 1);
  // La Station spatiale : cinq degrés par jour vers l'ouest.
  expect(perDay(6798 / 6378, 51.6)).toBeCloseTo(-5, 0);
});

test('chaque scène tombe sur un mois du fichier, et son groupe y est', () => {
  for (const scene of CROWD_SCENES) {
    const month = sceneMonth(file, scene);
    expect(month).toBeGreaterThanOrEqual(0);
    expect(month).toBeLessThan(file.months);
    if (scene.group)
      expect(groupAt(objects, scene.group, month)).toBeGreaterThan(1000);
  }
  expect(crowdAt(file, FIRST_OBJECT)).toEqual([1, 1, 0]);
  expect(crowdAt(file, FIRST_OBJECT - 1)).toEqual([0, 0, 0]);
  expect(yearOf(file, FIRST_OBJECT)).toBe(1957);
  expect(yearOf(file, at(2021, 1))).toBe(2021);
});
