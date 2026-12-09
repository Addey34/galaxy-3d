import { describe, expect, it } from 'vitest';
import { litPath } from './labLightView';

/**
 * Le tracé de la partie éclairée du disque lunaire (`litPath`) : l'aire qu'il dessine doit valoir la fraction
 * éclairée k du disque, et le côté éclairé suit le sens de la phase. Les deux arcs de chemin sont lus, pas devinés :
 * demi-disque du limbe plus ou moins la demi-ellipse du terminateur.
 */
function arcs(path: string): { rx: number; ry: number; sweep: number }[] {
  return [...path.matchAll(/A ([\d.]+) ([\d.]+) 0 [01] ([01])/g)].map((m) => ({
    rx: Number(m[1]),
    ry: Number(m[2]),
    sweep: Number(m[3]),
  }));
}

/** L'aire : demi-disque du limbe, plus (gibbeux) ou moins (croissant) la demi-ellipse du terminateur. */
function area(path: string, r: number): number {
  const [limb, term] = arcs(path);
  const half = (Math.PI * r * r) / 2;
  const halfEllipse = (Math.PI * term!.rx * term!.ry) / 2;
  // Deux arcs de même sens referment le chemin en passant du côté éclairé : le terminateur AJOUTE de l'aire (gibbeux) ;
  // de sens contraires, il en RETIRE (croissant).
  return limb!.sweep === term!.sweep ? half + halfEllipse : half - halfEllipse;
}

describe('litPath', () => {
  const r = 40;
  it.each([0.05, 0.25, 0.4, 0.6, 0.75, 0.95])(
    'dessine une aire égale à la fraction éclairée %s, croissante ou décroissante',
    (k) => {
      for (const waxing of [true, false])
        expect(area(litPath(k, waxing, r), r) / (Math.PI * r * r)).toBeCloseTo(
          k,
          6
        );
    }
  );
  it('ne dessine rien à la nouvelle Lune et un disque entier à la pleine Lune', () => {
    expect(litPath(0, true, r)).toBe('');
    expect(litPath(1, true, r)).toContain(`A ${r} ${r}`);
    expect(arcs(litPath(1, true, r))).toHaveLength(2);
  });
  it('le côté éclairé change avec le sens de la phase', () => {
    expect(arcs(litPath(0.3, true, r))[0]!.sweep).not.toBe(
      arcs(litPath(0.3, false, r))[0]!.sweep
    );
  });
});
