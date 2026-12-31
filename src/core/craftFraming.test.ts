import { describe, expect, it } from 'vitest';
import { craftFraming as frame, type Framing } from './craftFraming';
import { surfaceSamples } from './craftView';

const craftFraming = (triangles: number[], whole: Framing): Framing =>
  frame(surfaceSamples(triangles), whole);

/** Une boîte de demi-côtés donnés, centrée en `c` : douze triangles. */
function box(
  hx: number,
  hy: number,
  hz: number,
  c: readonly [number, number, number] = [0, 0, 0]
): number[] {
  const h = [hx, hy, hz];
  const out: number[] = [];
  for (let axis = 0; axis < 3; axis += 1)
    for (const side of [-1, 1]) {
      const [a, b] = [0, 1, 2].filter((i) => i !== axis) as [number, number];
      const at = (u: number, v: number): number[] => {
        const p = [...c];
        p[axis]! += side * h[axis]!;
        p[a]! += u * h[a]!;
        p[b]! += v * h[b]!;
        return p;
      };
      out.push(...at(-1, -1), ...at(1, -1), ...at(1, 1));
      out.push(...at(-1, -1), ...at(1, 1), ...at(-1, 1));
    }
  return out;
}

describe('sur quoi cadrer un engin', () => {
  it('Ulysse : deux fils de 35 mètres ne règlent pas la taille d un corps de trois', () => {
    const whole = { center: [0, 0, 0], radius: 36 } as const;
    const wires = [-1, 1].flatMap((s) =>
      box(17.5, 0.005, 0.005, [s * 19, 0, 0])
    );
    const { center, radius } = craftFraming(
      [...box(1.5, 1.5, 1.5), ...wires],
      whole
    );
    expect(radius).toBeGreaterThan(1.5);
    expect(radius).toBeLessThan(6);
    expect(Math.hypot(...center)).toBeLessThan(0.1);
  });

  it('des panneaux solaires ne sont pas des fils : la sphère entière reste', () => {
    const whole = { center: [0, 0, 0], radius: 10 } as const;
    const wings = [-1, 1].flatMap((s) => box(4, 0.02, 1, [s * 6, 0, 0]));
    expect(craftFraming([...box(1, 1, 1), ...wings], whole)).toBe(whole);
  });

  it('un mât d un côté : le cadre suit le corps, pas le milieu de la boîte', () => {
    const whole = { center: [10, 0, 0], radius: 11.5 } as const;
    const { center } = craftFraming(
      [...box(1, 1, 1), ...box(10, 0.005, 0.005, [11, 0, 0])],
      whole
    );
    expect(center[0]).toBeLessThan(1);
  });

  it('une poutre faite de grands triangles garde sa longueur', () => {
    const whole = { center: [0, 0, 0], radius: 20.1 } as const;
    expect(craftFraming(box(20, 1, 1), whole)).toBe(whole);
  });

  it('sans surface, le cadre donné', () => {
    const whole = { center: [1, 2, 3], radius: 4 } as const;
    expect(craftFraming([], whole)).toBe(whole);
  });
});
