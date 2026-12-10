import { describe, expect, it } from 'vitest';
import {
  axisTicks,
  linePath,
  logDecadeTicks,
  logSubTicks,
  makeScale,
  niceLinearTicks,
  rampColor,
  temperatureFraction,
} from './atmosphereChart';

describe('les échelles', () => {
  it('affine : aller-retour, sens inversé pour une altitude qui monte', () => {
    const s = makeScale([1000, -100], [0, 200]);
    expect(s.toPx(1000)).toBe(0);
    expect(s.toPx(-100)).toBe(200);
    expect(s.fromPx(s.toPx(333))).toBeCloseTo(333, 9);
  });
  it('logarithmique : une décade de pression occupe toujours la même hauteur', () => {
    const s = makeScale([1e-9, 10], [0, 100], true);
    expect(s.toPx(1e-9)).toBe(0);
    expect(s.toPx(10)).toBe(100);
    expect(s.toPx(1e-4) - s.toPx(1e-5)).toBeCloseTo(s.toPx(1) - s.toPx(0.1), 9);
    expect(s.fromPx(s.toPx(0.0123))).toBeCloseTo(0.0123, 12);
  });
});

describe('les graduations', () => {
  it('rondes et dans les bornes', () => {
    expect(niceLinearTicks(0, 1380)).toEqual([
      0, 200, 400, 600, 800, 1000, 1200,
    ]);
    expect(
      niceLinearTicks(-132.5, 1028.6).every((t) => t >= -132.5 && t <= 1028.6)
    ).toBe(true);
    expect(niceLinearTicks(5, 5)).toEqual([5]);
  });
  it('décades entières seulement, bornes incluses', () => {
    // Onze décades : une sur deux, pour rester lisible (au plus sept graduations).
    expect(logDecadeTicks(9.665e-10, 22)).toEqual([
      1e-9, 1e-7, 1e-5, 1e-3, 1e-1, 10,
    ]);
    expect(logDecadeTicks(1e-3, 22)).toEqual([1e-3, 1e-2, 1e-1, 1, 10]);
    // Titan : 11 décades, on en saute pour rester lisible.
    expect(logDecadeTicks(5.6e-12, 1.47).length).toBeLessThanOrEqual(7);
  });
  it('1, 2, 5 par décade pour un axe logarithmique étroit (températures de 70 à 900 K)', () => {
    expect(logSubTicks(70, 900)).toEqual([100, 200, 500]);
    expect(logSubTicks(50, 1000)).toEqual([50, 100, 200, 500, 1000]);
  });
  it('en unité affichée, puis reportées dans l’unité de la donnée : 100 mi ne sont pas 100 km', () => {
    const kmPerMi = 1.609344;
    const ticks = axisTicks([0, 1380], false, 1 / kmPerMi);
    expect(ticks[1]! * (1 / kmPerMi)).toBeCloseTo(200, 6);
    expect(ticks[1]).toBeCloseTo(200 * kmPerMi, 6);
    // Pression en psi : les décades sont celles du psi.
    const psi = 14.503773773;
    const bars = axisTicks([1e-3, 22], true, psi);
    expect(bars.map((b) => Math.log10(b * psi))).toEqual(
      expect.arrayContaining([0, 1])
    );
  });
});

describe('le tracé', () => {
  it('garde les extrêmes d’une case : un pic étroit ne disparaît pas', () => {
    const pts = [
      { x: 10, y: 0.1 },
      { x: 90, y: 0.2 },
      { x: 12, y: 0.3 },
      { x: 11, y: 0.4 },
      { x: 20, y: 5 },
    ];
    const d = linePath(pts, 1);
    expect(d).toContain('90.0');
    expect(d.startsWith('M10.0 0.1')).toBe(true);
    expect(d.endsWith('20.0 5.0')).toBe(true);
  });
  it('allège un long profil sans le déformer', () => {
    const pts = Array.from({ length: 2727 }, (_, i) => ({
      x: 100 + 40 * Math.sin(i / 90),
      y: (i / 2726) * 300,
    }));
    const d = linePath(pts, 1);
    expect((d.match(/[ML]/g) ?? []).length).toBeLessThan(1300);
    expect(linePath([], 1)).toBe('');
  });
});

describe('la couleur de la colonne', () => {
  it('croît en luminosité du froid au chaud, bornée', () => {
    const lum = (css: string): number => {
      const [r, g, b] = (css.match(/\d+/g) ?? []).map(Number) as [
        number,
        number,
        number,
      ];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    let last = -1;
    for (let f = 0; f <= 1; f += 0.1) {
      const l = lum(rampColor(f));
      expect(l).toBeGreaterThan(last);
      last = l;
    }
    expect(rampColor(-3)).toBe(rampColor(0));
    expect(rampColor(7)).toBe(rampColor(1));
  });
  it('la fraction de température est logarithmique et bornée', () => {
    expect(temperatureFraction(107, 107, 900)).toBe(0);
    expect(temperatureFraction(900, 107, 900)).toBe(1);
    expect(temperatureFraction(Math.sqrt(107 * 900), 107, 900)).toBeCloseTo(
      0.5,
      9
    );
    expect(temperatureFraction(50, 107, 900)).toBe(0);
    expect(temperatureFraction(5, 5, 5)).toBe(0);
  });
});
