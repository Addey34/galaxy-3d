import { Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { equatorialToScene } from './frames';
import { createTumble } from './tumble';

/** Une rotation connue : 72 degrés par jour autour d'un axe oblique, écrite au pas de trois heures. */
const FROM = Date.parse('2005-09-20T00:00:00Z');
const AXIS = new Vector3(0.6, 0.3, 0.74).normalize();
const FIRST = new Quaternion(0.1, -0.4, 0.2, 0.9).normalize();
const HOUR = 3_600_000;
const truth = (ms: number): Quaternion =>
  new Quaternion()
    .setFromAxisAngle(AXIS, (((ms - FROM) / HOUR) * 3 * Math.PI) / 180)
    .multiply(FIRST);
const pass = (offsetHours: number, steps: number) => ({
  from: new Date(FROM + offsetHours * HOUR).toISOString(),
  q: Buffer.from(
    Int16Array.from(
      Array.from({ length: steps + 1 }, (_, k) =>
        truth(FROM + (offsetHours + 3 * k) * HOUR).toArray()
      ).flat(),
      (v) => Math.round(v * 32_767)
    ).buffer
  ).toString('base64'),
});
const tumble = createTumble({
  stepHours: 3,
  passes: [pass(0, 40), pass(24 * 200, 16)],
});

const expected = (ms: number, body: Vector3): Vector3 => {
  const { x, y, z } = body.applyQuaternion(truth(ms).invert());
  return equatorialToScene(x, y, z).normalize();
};
const gapDeg = (a: Vector3, b: Vector3): number =>
  (a.angleTo(b) * 180) / Math.PI;

describe('un corps qui culbute (core/tumble)', () => {
  it.each([0, 1.7, 3, 61.2, 119.99, 120])(
    'rend l’orientation de la table à %s h, entre deux pas compris',
    (hours) => {
      const ms = FROM + hours * HOUR;
      const state = tumble(ms);
      expect(state.measured).toBe(true);
      expect(
        gapDeg(state.north, expected(ms, new Vector3(0, 0, 1)))
      ).toBeLessThan(0.01);
      expect(
        gapDeg(state.meridian, expected(ms, new Vector3(1, 0, 0)))
      ).toBeLessThan(0.01);
    }
  );

  it.each([-500, -1, 121, 2000, 4700, 6000])(
    'hors des passages (%s h), garde l’axe et le rythme du bord le plus proche, et le dit',
    (hours) => {
      const ms = FROM + hours * HOUR;
      const state = tumble(ms);
      expect(state.measured).toBe(false);
      // La table est arrondie à 0,004 degré : le rythme lu sur son dernier pas l'est aussi, et l'écart grandit d'autant à chaque pas.
      const steps = Math.min(
        ...[0, 120, 4800, 4848].map((edge) => Math.abs(hours - edge) / 3)
      );
      const allowed = 0.01 * (1 + steps);
      expect(
        gapDeg(state.north, expected(ms, new Vector3(0, 0, 1)))
      ).toBeLessThan(allowed);
      expect(
        gapDeg(state.meridian, expected(ms, new Vector3(1, 0, 0)))
      ).toBeLessThan(allowed);
    }
  );

  it('dit ses périodes', () => {
    expect(tumble.periods).toEqual([
      { from: '2005-09-20T00:00:00.000Z', to: '2005-09-25T00:00:00.000Z' },
      { from: '2006-04-08T00:00:00.000Z', to: '2006-04-10T00:00:00.000Z' },
    ]);
  });

  it('garde le nord et le méridien à angle droit', () => {
    const { north, meridian } = tumble(FROM + 5 * HOUR);
    expect(north.dot(meridian)).toBeCloseTo(0, 10);
  });
});
