import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  centreOf,
  firstSeen,
  JET_VIEWS,
  JET_WORLDS,
  jetsOf,
  orbitMoment,
  seenAbove,
  TIGER_STRIPES,
  type IceJetFile,
} from './iceJets';

/** LES JETS DES MONDES GLACÉS (lot 66) : le fichier livré, confronté aux noms de l'UAI et aux fiches, et le calcul de ce qui se voit. */
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8'));
const file = read('public/assets/ice-jets/jets.json') as IceJetFile;
const names = (world: string) =>
  read(`public/assets/gazetteer/${world}.json`) as {
    name: string;
    lat: number;
    lon: number;
    diameterKm: number;
  }[];
const RADIUS_KM = 252.1;

/** L'angle entre deux lieux, degrés. */
function apart(
  a: { lat: number; lon: number },
  b: { lat: number; lon: number }
): number {
  const r = Math.PI / 180;
  return (
    Math.acos(
      Math.min(
        1,
        Math.sin(a.lat * r) * Math.sin(b.lat * r) +
          Math.cos(a.lat * r) *
            Math.cos(b.lat * r) *
            Math.cos((a.lon - b.lon) * r)
      )
    ) / r
  );
}

describe('les geysers d’Encelade', () => {
  it('sont les cent de la carte de la NASA, tous près du pôle sud', () => {
    const jets = jetsOf(file);
    expect(jets).toHaveLength(100);
    // Cinq cercles pointillés et deux croix, comptés dans la légende.
    expect(jets.filter(([, , , sure]) => !sure)).toHaveLength(7);
    expect(jets.filter(([, , km]) => km === null)).toHaveLength(2);
    for (const [lat] of jets) expect(lat).toBeLessThan(-65);
    expect(file.enceladus.alignmentKm).toBeLessThan(0.6);
  });

  it('tombent sur la rayure de leur nom, et la carte retournée n’y tombe pas', () => {
    for (const stripe of TIGER_STRIPES) {
      const iau = names('enceladus').find(
        ({ name }) => name.toLowerCase() === `${stripe} sulcus`
      )!;
      const rows = file.enceladus.stripes[stripe];
      const half = ((iau.diameterKm / 2 / RADIUS_KM) * 180) / Math.PI;
      // Le lieu de l'UAI est le milieu de la rayure : chaque jet est à moins de sa demi-longueur, à un dixième près.
      const far = (mirror: boolean): number =>
        Math.max(
          ...rows.map(([lat, lon]) =>
            apart({ lat, lon: mirror ? 360 - lon : lon }, iau)
          )
        );
      const near = (mirror: boolean): number =>
        Math.min(
          ...rows.map(([lat, lon]) =>
            apart({ lat, lon: mirror ? 360 - lon : lon }, iau)
          )
        );
      expect(far(false), stripe).toBeLessThan(half * 1.15);
      expect(near(false), stripe).toBeLessThan(1.5);
      if (stripe !== 'baghdad') expect(near(true), stripe).toBeGreaterThan(5);
    }
  });
});

describe('Triton et Europe', () => {
  it('placent les deux panaches où l’UAI les nomme', () => {
    for (const plume of file.triton.plumes) {
      const iau = names('triton').find(({ name }) => name === plume.name)!;
      expect([plume.lat, plume.lon]).toEqual([iau.lat, iau.lon]);
    }
  });

  it('soupçonne un endroit au nord-ouest de Pwyll, comme le dit l’article', () => {
    const pwyll = names('europa').find(({ name }) => name === 'Pwyll')!;
    const place = file.europa.find(({ id }) => id === 'hubble-2014')!;
    expect(place.lat).toBeGreaterThan(pwyll.lat);
    expect(place.lon).toBeLessThan(pwyll.lon);
    expect(apart(place, pwyll)).toBeLessThan(12);
  });
});

describe('ce qui se voit d’un jet', () => {
  const eye = { x: 10, y: 0, z: 0 };
  it('tout, de face ; son sommet seul, derrière le bord ; rien, de l’autre côté', () => {
    expect(firstSeen({ x: 1, y: 0, z: 0 }, eye, 0.3)).toBe(0);
    const behind = { x: -0.3, y: 0, z: Math.sqrt(1 - 0.09) };
    const part = firstSeen(behind, eye, 0.5)!;
    expect(part).toBeGreaterThan(0.1);
    expect(part).toBeLessThan(0.9);
    expect(firstSeen({ x: -1, y: 0, z: 0 }, eye, 0.5)).toBeNull();
  });
  it('un point caché derrière le globe l’est, un point qui dépasse non', () => {
    expect(seenAbove({ x: -2, y: 0.1, z: 0 }, eye, 1)).toBe(false);
    expect(seenAbove({ x: -2, y: 1.5, z: 0 }, eye, 1)).toBe(true);
  });
  it('le milieu de lieux autour d’un pôle est le pôle', () => {
    expect(
      centreOf([
        [-80, 0],
        [-80, 120],
        [-80, 240],
      ]).lat
    ).toBeCloseTo(-90, 5);
  });
});

it('Encelade va de son plus près à son plus loin, et dit quand', () => {
  const period = 32.885;
  const distance = (ms: number): number =>
    238_000 - 1_500 * Math.cos(((ms / 3_600_000) * 2 * Math.PI) / period);
  const near = orbitMoment(distance, 0, period)!;
  expect(near.part).toBeCloseTo(0, 2);
  expect(near.hoursToFar).toBeCloseTo(period / 2, 0);
  const far = orbitMoment(distance, (period / 2) * 3_600_000, period)!;
  expect(far.part).toBeCloseTo(1, 2);
  expect(far.hoursToFar).toBe(0);
  expect(orbitMoment(() => null, 0, period)).toBeNull();
});

it('les visites nomment des endroits du relevé', () => {
  const known = new Map<string, string[]>([
    ['enceladus', [...TIGER_STRIPES, 'profile', 'pole']],
    ['triton', [...file.triton.plumes.map(({ id }) => id), 'all']],
    ['europa', [...file.europa.map(({ id }) => id), 'all']],
  ]);
  let count = 0;
  for (const id of [
    'ice-geysers',
    'enceladus-ocean-moon',
    'neptune-triton-system',
  ])
    for (const step of read(`src/registry/tours/${id}.json`).steps) {
      if (step.kind !== 'showIceJets' || !step.place) continue;
      count++;
      expect(known.get(step.world), step.place).toContain(step.place);
    }
  expect(count).toBeGreaterThan(5);
  expect(JET_VIEWS).toHaveLength(3);
});

it('les rayons du dessin sont ceux des fiches', async () => {
  const source = readFileSync('src/ui/iceJetLayer.ts', 'utf8');
  for (const world of JET_WORLDS) {
    const { value } = read(`src/registry/entities/${world}.json`).facts
      .radiusKm;
    expect(source, world).toContain(`${world}: ${value}`);
  }
});
