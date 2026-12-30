import { describe, expect, it } from 'vitest';
import {
  SPIRAL_ARMS,
  SPIRAL_STARS,
  SPIRAL_SUN_TO_CENTRE_KPC,
  armBand,
  armPositionKpc,
  armRadiusKpc,
  armWidthKpc,
  type SpiralArm,
} from './spiralArms';

const arm = (id: string): SpiralArm => SPIRAL_ARMS.find((a) => a.id === id)!;

/**
 * La longitude tangente, cherchée sur la courbe : la plus éloignée du centre dans le quatrième quadrant. L'article la
 * publie à part, dans une autre colonne que les paramètres du bras : un signe ou un miroir faux la manquerait.
 */
function tangency(a: SpiralArm): number {
  let lowest = 360;
  for (let azimuth = a.azimuthDeg[0]; azimuth > -120; azimuth -= 0.05) {
    const [x, y] = armPositionKpc(armRadiusKpc(a, azimuth), azimuth);
    const longitude = (Math.atan2(y, x) * 180) / Math.PI + 360;
    if (y < 0) lowest = Math.min(lowest, longitude);
  }
  return lowest;
}

describe('les bras de la Voie lactée', () => {
  it.each(SPIRAL_ARMS.filter((a) => a.tangencyDeg !== null))(
    'retrouve la direction tangente publiée du bras $id',
    (a) => {
      expect(Math.abs(tangency(a) - a.tangencyDeg!)).toBeLessThan(1.5);
    }
  );

  it('range les bras dans l’ordre publié, du centre vers le bord, vers le Soleil', () => {
    const radii = SPIRAL_ARMS.map((a) => armRadiusKpc(a, 10));
    expect([...radii].sort((x, y) => x - y)).toEqual(radii);
    // Le Soleil est entre le bras du Sagittaire et celui de Persée, au bord du bras local.
    expect(armRadiusKpc(arm('sagittarius-carina'), 0)).toBeLessThan(8.15);
    expect(armRadiusKpc(arm('perseus'), 0)).toBeGreaterThan(8.15);
    const local = armRadiusKpc(arm('local'), 0);
    expect(Math.abs(local - SPIRAL_SUN_TO_CENTRE_KPC)).toBeLessThan(
      2 * armWidthKpc(arm('local'), local)
    );
  });

  it('ne dessine que l’arc mesuré, avec une bande de la largeur publiée', () => {
    for (const a of SPIRAL_ARMS) {
      const { line, inner, outer } = armBand(a);
      const [x, y] = armPositionKpc(
        armRadiusKpc(a, a.azimuthDeg[0]),
        a.azimuthDeg[0]
      );
      expect(line[0]).toEqual([
        expect.closeTo(x, 9),
        expect.closeTo(0, 9),
        expect.closeTo(-y, 9),
      ]);
      const wide = Math.hypot(
        inner[0]![0] - outer[0]![0],
        inner[0]![2] - outer[0]![2]
      );
      expect(wide).toBeCloseTo(
        2 * armWidthKpc(a, armRadiusKpc(a, a.azimuthDeg[0])),
        6
      );
    }
  });

  it('compte les étoiles que l’article attribue aux bras', () => {
    expect(SPIRAL_STARS).toBe(3 + 11 + 36 + 35 + 28 + 41 + 11);
  });
});
