import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import tour from '@/registry/tours/belt-gaps.json';
import { cardEn as en } from '@/i18n/dict-card-en';
import {
  BELT_SCENES,
  BELT_VIEWS,
  beltDays,
  beltHolds,
  beltMotion,
  beltYears,
  readBelt,
  type BeltFile,
} from './beltGaps';

const DATA = 'public/assets/belt-gaps';
const file = JSON.parse(readFileSync(`${DATA}/index.json`, 'utf8')) as BeltFile;
const raw = readFileSync(`${DATA}/orbits.bin`);
const bytes = raw.buffer.slice(
  raw.byteOffset,
  raw.byteOffset + raw.byteLength
) as ArrayBuffer;
const { shape, tilt } = readBelt(bytes, file);

test('le fichier porte toutes ses orbites, chacune dans son groupe', () => {
  expect(shape.length / 4).toBe(file.objects);
  expect(file.groups.reduce((a, b) => a + b, 0)).toBe(file.objects);
  const kinds = [0, 0, 0];
  for (let i = 0; i < file.objects; i++) kinds[tilt[i * 4 + 3]!]!++;
  const [belt, hildas, ahead, behind] = file.groups;
  expect(kinds).toEqual([belt, hildas, ahead! + behind!]);
  for (const list of [shape, tilt])
    for (const value of list) if (!Number.isFinite(value)) throw new Error();
});

test('les quatre vides sont là, et le troisième n’est qu’à moitié vide', () => {
  expect(file.gaps.map(({ laps, of }) => `${laps}:${of}`)).toEqual([
    '3:1',
    '5:2',
    '7:3',
    '2:1',
  ]);
  const inside = (low: number, high: number): number => {
    let count = 0;
    for (let i = 0; i < file.objects; i++) {
      const au = shape[i * 4]!;
      if (au >= low && au < high) count++;
    }
    return count;
  };
  for (const { laps, of, au, leftPercent } of file.gaps) {
    // L'astéroïde y fait bien ce nombre de tours pour Jupiter.
    expect(beltMotion(au) / beltMotion(5.2026)).toBeCloseTo(laps / of, 2);
    const beside =
      (inside(au - 0.08, au - 0.04) + inside(au + 0.04, au + 0.08)) / 8;
    expect((inside(au - 0.005, au + 0.005) / beside) * 100).toBeLessThan(
      leftPercent + 5
    );
  }
  expect(file.gaps.map(({ leftPercent }) => leftPercent < 10)).toEqual([
    true,
    true,
    false,
    true,
  ]);
});

test('hors des années mesurées, la ceinture s’efface', () => {
  const [from, to] = beltYears(file);
  expect(beltDays(file, new Date('2026-06-09T00:00:00Z'))).toBeCloseTo(0, 6);
  expect(beltHolds(file, new Date(Date.UTC(from, 0, 1)))).toBe(true);
  expect(beltHolds(file, new Date(Date.UTC(to, 11, 31)))).toBe(true);
  expect(beltHolds(file, new Date(Date.UTC(from - 2, 0, 1)))).toBe(false);
  expect(beltHolds(file, new Date(Date.UTC(to + 3, 0, 1)))).toBe(false);
});

test('la visite et la fiche disent les nombres du fichier', () => {
  expect(JSON.stringify(tour)).toContain(file.objects.toLocaleString('en-US'));
  expect(en['belt.note']).toContain(
    `${file.sizeKm[0]} to ${file.sizeKm[1]} km`
  );
  expect(en['belt.story.cloud']).toContain(`${file.emptyKm / 1e6} million km`);
  expect(file.known).toBeGreaterThan(1e6);
  expect(BELT_SCENES.map(({ id }) => id)).toEqual([...BELT_VIEWS]);
  const shown = tour.steps.flatMap((step) =>
    step.kind === 'showBelt' ? [step.view] : []
  );
  expect(new Set(shown)).toEqual(new Set(BELT_VIEWS));
});
