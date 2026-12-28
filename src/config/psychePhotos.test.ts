import { readFileSync } from 'node:fs';
import { Mesh, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { parseShapeGlb } from '@/components/celestial/shapeGlb';
import { EphemerisService } from '@/core/EphemerisService';
import { equatorialToScene, geographicToLocalDirection } from '@/core/frames';
import { horizonsServiceFromDisk } from '@/core/horizonsTestFixture';
import photos from '../../scripts/psyche-photo-outlines.json';
import { PUBLISHED_ROTATIONS } from './datedRotation';
import tour from '../registry/tours/psyche-europa-clipper.json';

/**
 * PSYCHÉ, COMME LE VLT L'A PHOTOGRAPHIÉE (2026-12-28).
 *
 * Aucune sonde n'a vu Psyché, et Horizons ne dit rien de son orientation : ses photos sont le seul témoin. On prend le modèle livré,
 * l'axe et la phase de l'application, on le regarde depuis la Terre à l'heure écrite sur l'image, et son contour doit être celui de la
 * photo. Le témoin porte aussi la convention de DAMIT, que Pallas et Hygie partagent.
 */
const DAY_MS = 86_400_000;
const LIGHT_DAYS_PER_AU = 499.004784 / 86_400;
/** Une pose dure 245 s, et l'heure écrite est celle du début. */
const HALF_EXPOSURE_MS = 122_500;

const horizons = horizonsServiceFromDisk();
const ephemeris = new EphemerisService();
const ANGLES = Array.from({ length: 36 }, (_, k) => (k * Math.PI) / 18);

const file = readFileSync('public/assets/models/psyche/psyche_shape_1k.glb');
const vertices: Vector3[] = [];
parseShapeGlb(
  file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
).scene.traverse((o) => {
  if (!(o instanceof Mesh)) return;
  const position = o.geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++)
    vertices.push(new Vector3().fromBufferAttribute(position, i));
});

/** Le contour du modèle dans le ciel, écrit comme celui des photos ; `turnDeg` le fait tourner en trop sur son axe. */
function outlineAt(startIso: string, turnDeg: number): number[] {
  const seen = new Date(Date.parse(startIso) + HALF_EXPOSURE_MS);
  const towards = horizons
    .getHeliocentricAU('psyche', seen)!
    .clone()
    .sub(horizons.getHeliocentricAU('earth', seen)!);
  // La lumière a mis une vingtaine de minutes, un douzième de tour.
  const left = new Date(
    seen.getTime() - towards.length() * LIGHT_DAYS_PER_AU * DAY_MS
  );
  const rotation = PUBLISHED_ROTATIONS.get('psyche')!;
  const pole = ephemeris.getPublishedPole(rotation, left);
  const meridian = ephemeris.getPublishedMeridian(rotation, left);
  const ahead = pole.clone().cross(meridian);
  const local = (to: Vector3): Vector3 =>
    geographicToLocalDirection(
      (Math.asin(to.dot(pole)) * 180) / Math.PI,
      (Math.atan2(to.dot(ahead), to.dot(meridian)) * 180) / Math.PI + turnDeg
    );
  const sight = towards.normalize();
  const east = equatorialToScene(0, 0, 1).cross(sight).normalize();
  const north = sight.clone().cross(east);
  const reach = ANGLES.map((a) => {
    const way = local(
      north
        .clone()
        .multiplyScalar(Math.cos(a))
        .addScaledVector(east, Math.sin(a))
    );
    return Math.max(...vertices.map((v) => v.dot(way)));
  });
  // Centré comme la photo : le premier harmonique n'est que la place du centre.
  const harmonic = (wave: (a: number) => number) =>
    reach.reduce((sum, r, k) => sum + r * wave(ANGLES[k]!), 0) / 18;
  const [c, s] = [harmonic(Math.cos), harmonic(Math.sin)];
  const centred = reach.map(
    (r, k) => r - c * Math.cos(ANGLES[k]!) - s * Math.sin(ANGLES[k]!)
  );
  const mean = centred.reduce((sum, r) => sum + r, 0) / centred.length;
  return centred.map((r) => r / mean);
}

/** Écart moyen entre les deux contours, en part du rayon. */
const gap = (night: (typeof photos.nights)[number], turnDeg: number) =>
  Math.sqrt(
    outlineAt(night.at, turnDeg).reduce(
      (sum, r, k) => sum + (r - night.outline[k]!) ** 2,
      0
    ) / 36
  );

describe('Psyché : le contour des photos du VLT', () => {
  const total = (turnDeg: number) =>
    photos.nights.reduce((sum, night) => sum + gap(night, turnDeg), 0) /
    photos.nights.length;

  it.each(photos.nights)(
    '$at : le modèle a le contour de la photo',
    (night) => {
      expect(gap(night, 0)).toBeLessThan(0.03);
    }
  );

  it('un autre angle ne rend pas ces cinq contours', () => {
    const turns = Array.from({ length: 72 }, (_, k) => k * 5);
    const scores = turns.map(total);
    const best = turns[scores.indexOf(Math.min(...scores))]!;
    // Mesuré : 0,016 du rayon au bon angle, 0,056 au demi-tour, 0,118 au quart de tour.
    expect(Math.min(best, 360 - best)).toBeLessThanOrEqual(5);
  });

  it.each([
    ['en', 'it is turned here as it really is that day'],
    ['fr', 'il est tourné ici comme il l’est vraiment ce jour-là'],
    ['es', 'aquí está girado como lo está de verdad ese día'],
    ['pt-BR', 'aqui ele está girado como realmente está nesse dia'],
  ] as const)(
    '%s : la visite dit que Psyché est tourné comme ce jour-là, ce que ces photos prouvent',
    (locale, claim) => {
      const said = tour.steps.filter(
        (step) =>
          'text' in step &&
          (step.text as Record<string, string>)[locale]!.includes(claim)
      );
      expect(said).toHaveLength(1);
      const before = tour.steps.slice(0, tour.steps.indexOf(said[0]!));
      expect(before.findLast((step) => step.kind === 'flyTo')).toMatchObject({
        body: 'psyche',
      });
    }
  );
});
