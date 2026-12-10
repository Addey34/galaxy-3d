import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  adjustedBelowKm,
  profileRows,
  type AtmosphereProfile,
} from './atmosphereProfile';
import {
  axisDomain,
  axisValue,
  buildSeries,
  commonPressureRange,
  compareAtPressure,
  fractionOfPressure,
  indexAtProgress,
  landmarks,
  locatePressure,
  nearestByAxis,
  pressureAtFraction,
  progressOf,
  tableWindow,
} from './atmosphereExplorer';

/**
 * L'EXPLORATEUR DE PROFILS CONTRE LES DONNÉES LIVRÉES ET DES TÉMOINS INDÉPENDANTS (GAL-ATMOSPHERE-SCIENCE-002).
 *
 * Les profils sont ceux de `public/assets/atmosphere-profiles` (ASI de Galileo, HASI de Huygens). Les TÉMOINS ne viennent
 * pas de ces fichiers, ils ont été relus dans les publications le 2026-12-10 :
 *   - Seiff et al. 1998 (JGR 103, doi 10.1029/98JE01766), résumé : températures de 1029 km au-dessus à 133 km au-dessous du
 *     niveau de 1 bar ; exosphère d'environ 900 K à 1 nanobar ; 429 K à 22 bar ; près de l'adiabatique sèche de 6 à 16 bar,
 *     la mesure étant d'environ 3 K plus chaude que l'adiabatique sous 0,6 bar ;
 *   - Fulchignoni et al. 2005 (Nature 438, doi 10.1038/nature04314), résumé : surface à 93,65 ± 0,25 K et 1 467 ± 1 hPa ;
 *   - Ferri, Fulchignoni et al., EGU 2015-12703 : tropopause vers 44 km, 115 ± 1 hPa, 70,43 ± 0,25 K.
 */
const load = (body: string): AtmosphereProfile =>
  JSON.parse(
    readFileSync(
      resolve(
        import.meta.dirname,
        `../../public/assets/atmosphere-profiles/${body}.json`
      ),
      'utf-8'
    )
  ) as AtmosphereProfile;

const jupiterProfile = load('jupiter');
const titanProfile = load('titan');
const jupiter = buildSeries(jupiterProfile);
const titan = buildSeries(titanProfile);

describe('la série d’un profil', () => {
  it('a les effectifs publiés : 686 échantillons pour Jupiter, 2 727 pour Titan, plus le point de surface', () => {
    expect(jupiter.points).toHaveLength(686);
    expect(titan.points).toHaveLength(2728);
    const segmentSamples = titanProfile.segments.reduce(
      (n, s) => n + s.samples.length,
      0
    );
    expect(segmentSamples + 1).toBe(titan.points.length);
  });

  it('dit d’où l’altitude se compte : le niveau de 1 bar pour Jupiter, le sol pour Titan', () => {
    expect(jupiter.reference).toBe('bar1');
    expect(titan.reference).toBe('surface');
  });

  it('range les points de haut en bas, la pression croissant vers le bas', () => {
    for (const series of [jupiter, titan])
      for (let i = 1; i < series.points.length; i++) {
        expect(series.points[i]!.altitudeKm).toBeLessThanOrEqual(
          series.points[i - 1]!.altitudeKm
        );
        expect(series.points[i]!.pressureBar).toBeGreaterThanOrEqual(
          series.points[i - 1]!.pressureBar * (1 - 1e-9)
        );
      }
  });

  it('REFUSE un profil dont l’altitude remonte, au lieu de dessiner une courbe fausse', () => {
    const broken = structuredClone(jupiterProfile);
    const samples = broken.segments[0]!.samples as unknown as number[][];
    [samples[10], samples[11]] = [samples[11]!, samples[10]!];
    expect(() => buildSeries(broken)).toThrow(/altitude croissante/);
  });

  it('REFUSE un profil dont la pression décroît vers le bas', () => {
    const broken = structuredClone(titanProfile);
    const samples = broken.segments[1]!.samples as unknown as number[][];
    samples[100]![1] = samples[100]![1]! * 0.1;
    expect(() => buildSeries(broken)).toThrow(/pression décroissante/);
  });

  it('classe la nature de chaque point comme la source la décrit', () => {
    const natures = (series: typeof jupiter) =>
      [...new Set(series.points.map((p) => p.nature))].sort();
    // Galileo : l'entrée réduite, la descente AJUSTÉE (la source le dit). Huygens : l'entrée, la descente mesurée, le sol.
    expect(natures(jupiter)).toEqual(['entry', 'fitted']);
    expect(natures(titan)).toEqual(['descent', 'entry', 'surface']);
    // La limite de l'ajustement est celle de `adjustedBelowKm` : au plus haut point ajusté, rien au-dessus ne l'est.
    const fitted = jupiter.points.filter((p) => p.nature === 'fitted');
    expect(Math.max(...fitted.map((p) => p.altitudeKm))).toBe(
      adjustedBelowKm(jupiterProfile)
    );
    expect(adjustedBelowKm(titanProfile)).toBeNull();
    expect(titan.points.at(-1)!.nature).toBe('surface');
    expect(titan.points.filter((p) => p.nature === 'surface')).toHaveLength(1);
  });

  it('nomme les intervalles SANS échantillon : un entre l’entrée et la descente, pour chaque profil', () => {
    expect(jupiter.gaps).toHaveLength(1);
    expect(jupiter.gaps[0]).toMatchObject({ upperKm: 23.445, lowerKm: 17.291 });
    expect(titan.gaps).toHaveLength(1);
    expect(titan.gaps[0]!.upperKm).toBeCloseTo(157.3182, 3);
    expect(titan.gaps[0]!.lowerKm).toBeCloseTo(146.797, 3);
    // Le point de surface suit la descente à 3 m : ce n'est pas un intervalle absent.
    expect(titan.gaps.some((g) => g.toIndex === titan.points.length - 1)).toBe(
      false
    );
  });
});

describe('les témoins indépendants', () => {
  it('Jupiter : 1 029 km au-dessus à 133 km au-dessous du niveau de 1 bar (Seiff et al. 1998)', () => {
    expect(jupiter.points[0]!.altitudeKm).toBeCloseTo(1029, -1);
    expect(jupiter.points.at(-1)!.altitudeKm).toBeCloseTo(-133, -1);
    // Les deux bornes publiées, à un kilomètre près.
    expect(Math.abs(jupiter.points[0]!.altitudeKm - 1029)).toBeLessThan(1);
    expect(Math.abs(jupiter.points.at(-1)!.altitudeKm + 133)).toBeLessThan(1);
  });

  it('Jupiter : environ 900 K à 1 nanobar, 429 K à 22 bar', () => {
    const top = locatePressure(jupiter, 1e-9);
    expect(top.kind).toBe('sample');
    if (top.kind !== 'sample') return;
    expect(
      Math.abs(jupiter.points[top.index]!.temperatureK - 900)
    ).toBeLessThan(5);
    const deep = locatePressure(jupiter, 22);
    expect(deep.kind).toBe('sample');
    if (deep.kind !== 'sample') return;
    expect(
      Math.abs(jupiter.points[deep.index]!.temperatureK - 429)
    ).toBeLessThan(2);
  });

  it('Jupiter : le niveau de 1 bar est à l’altitude zéro par définition', () => {
    const one = locatePressure(jupiter, 1);
    expect(one.kind).toBe('sample');
    if (one.kind === 'sample') {
      expect(jupiter.points[one.index]!.altitudeKm).toBe(0);
      expect(one.offset).toBeLessThan(1e-3);
    }
  });

  it('Titan : le sol à 93,65 ± 0,25 K et 1 467 ± 1 hPa (Fulchignoni et al. 2005)', () => {
    const ground = titan.points.at(-1)!;
    expect(ground.altitudeKm).toBe(0);
    // Le point livré est la PREMIÈRE ligne de la phase au sol ; le résumé publie la valeur de l'ensemble : accord dans l'incertitude.
    expect(Math.abs(ground.temperatureK - 93.65)).toBeLessThanOrEqual(0.25);
    expect(Math.abs(ground.pressureBar * 1000 - 1467)).toBeLessThanOrEqual(1);
  });

  it('Titan : à 115 hPa, vers 44 km et 70,43 ± 0,25 K (tropopause publiée, EGU 2015)', () => {
    const where = locatePressure(titan, 0.115);
    expect(where.kind).toBe('sample');
    if (where.kind !== 'sample') return;
    const point = titan.points[where.index]!;
    expect(Math.abs(point.altitudeKm - 44)).toBeLessThan(1);
    expect(Math.abs(point.temperatureK - 70.43)).toBeLessThanOrEqual(0.25);
    expect(point.nature).toBe('descent');
  });

  it('Titan : le plus froid du profil échantillonné est dans la descente, à moins de 5 km de 44 km, sous 71 K', () => {
    const coldest = titan.points[titan.coldestIndex]!;
    expect(coldest.nature).toBe('descent');
    expect(Math.abs(coldest.altitudeKm - 44)).toBeLessThan(5);
    expect(coldest.temperatureK).toBeLessThan(71);
  });

  it('Jupiter : l’entrée mesurée est environ 3 K au-dessus de l’adiabatique sous 0,6 bar : on ne lit que la nature, pas ce nombre', () => {
    // On ne recalcule pas l'adiabatique : le témoin est que la limite des lignes AJUSTÉES est sous 0,6 bar, comme le résumé.
    const below = adjustedBelowKm(jupiterProfile)!;
    const first = jupiter.points.find((p) => p.altitudeKm <= below)!;
    expect(first.pressureBar).toBeLessThan(0.6);
    expect(first.nature).toBe('fitted');
  });
});

describe('lire un échantillon sans jamais en inventer', () => {
  it('nearestByAxis rend l’index d’un échantillon publié, à l’altitude ou à la pression demandée', () => {
    for (const series of [jupiter, titan]) {
      const published = new Set(series.points.map((p) => p.altitudeKm));
      for (const km of [900, 100.37, 44, 0.2, -50, -9999]) {
        const index = nearestByAxis(series, 'altitude', km);
        expect(published.has(series.points[index]!.altitudeKm)).toBe(true);
      }
    }
    // L'altitude exacte d'un échantillon se retrouve elle-même.
    const sample = jupiter.points[321]!;
    expect(nearestByAxis(jupiter, 'altitude', sample.altitudeKm)).toBe(321);
    expect(
      nearestByAxis(jupiter, 'pressure', Math.log10(sample.pressureBar))
    ).toBe(321);
  });

  it('une pression dans l’intervalle sans échantillon est « absente », pas une valeur lissée', () => {
    // Jupiter : entre 0,3495 bar (23,4 km) et 0,468 bar (17,3 km) il n'y a rien.
    const inside = locatePressure(jupiter, 0.4);
    expect(inside.kind).toBe('gap');
    if (inside.kind === 'gap') {
      expect(inside.gap.upperKm).toBe(23.445);
      expect(inside.gap.lowerKm).toBe(17.291);
    }
    // Titan : entre 157 et 147 km, soit 0,00207 et 0,00275 bar.
    expect(locatePressure(titan, 0.0024).kind).toBe('gap');
    // Les bords eux-mêmes sont des échantillons.
    expect(locatePressure(jupiter, 0.3495).kind).toBe('sample');
    expect(locatePressure(jupiter, 0.46809).kind).toBe('sample');
  });

  it('hors du profil, la pression est « hors profil », avec le côté', () => {
    expect(locatePressure(jupiter, 1e-12)).toEqual({
      kind: 'outside',
      side: 'above',
    });
    expect(locatePressure(jupiter, 100)).toEqual({
      kind: 'outside',
      side: 'below',
    });
    expect(locatePressure(titan, 1e-13).kind).toBe('outside');
    expect(locatePressure(titan, 2).kind).toBe('outside');
  });

  it('l’écart annoncé est celui de l’échantillon rendu, et reste petit là où le profil est dense', () => {
    for (const bar of [1e-8, 1e-5, 1e-3, 0.05, 0.2]) {
      const where = locatePressure(jupiter, bar);
      expect(where.kind).toBe('sample');
      if (where.kind !== 'sample') continue;
      const actual = Math.abs(
        jupiter.points[where.index]!.pressureBar / bar - 1
      );
      expect(where.offset).toBeCloseTo(actual, 12);
      expect(where.offset).toBeLessThan(0.1);
    }
  });
});

describe('la comparaison à pression égale', () => {
  it('le recouvrement des deux profils est de 1 nanobar à 1,47 bar (Jupiter monte moins haut, Titan descend moins bas)', () => {
    const range = commonPressureRange(jupiter, titan)!;
    expect(range[0]).toBe(jupiter.minPressureBar);
    expect(range[1]).toBe(titan.maxPressureBar);
    expect(range[0]).toBeCloseTo(9.665e-10, 12);
    expect(range[1]).toBeCloseTo(1.4672, 4);
    expect(commonPressureRange(titan, titan)).toEqual([
      titan.minPressureBar,
      titan.maxPressureBar,
    ]);
  });

  it('deux profils qui ne se recouvrent pas n’ont pas de pression commune', () => {
    const high = buildSeries({
      ...jupiterProfile,
      segments: [
        {
          ...jupiterProfile.segments[0]!,
          samples: [
            [10, 50, 300],
            [5, 60, 310],
          ],
        },
      ],
    });
    expect(commonPressureRange(high, titan)).toBeNull();
  });

  it('à 1 bar : Jupiter est à l’altitude 0 par définition, Titan à environ 7,5 km du sol : les deux « altitudes » ne se comparent pas', () => {
    const c = compareAtPressure(jupiter, titan, 1);
    expect(c.a.kind).toBe('sample');
    expect(c.b.kind).toBe('sample');
    if (c.a.kind !== 'sample' || c.b.kind !== 'sample') return;
    expect(jupiter.points[c.a.index]!.altitudeKm).toBe(0);
    expect(jupiter.points[c.a.index]!.temperatureK).toBe(166);
    expect(Math.abs(titan.points[c.b.index]!.altitudeKm - 7.5)).toBeLessThan(
      0.2
    );
    // Les températures à une même pression sont très différentes : c'est ce que la comparaison montre.
    expect(
      jupiter.points[c.a.index]!.temperatureK -
        titan.points[c.b.index]!.temperatureK
    ).toBeGreaterThan(70);
  });

  it('à 0,4 bar, Jupiter n’a pas d’échantillon (intervalle sans mesure), Titan en a un : l’un dit « absent », l’autre répond', () => {
    const c = compareAtPressure(jupiter, titan, 0.4);
    expect(c.a.kind).toBe('gap');
    expect(c.b.kind).toBe('sample');
  });

  it('le curseur logarithmique et sa lecture réciproque s’accordent', () => {
    const range: [number, number] = [1e-9, 1.4672];
    for (const f of [0, 0.25, 0.5, 0.8, 1])
      expect(
        fractionOfPressure(range, pressureAtFraction(range, f))
      ).toBeCloseTo(f, 12);
    expect(pressureAtFraction(range, 0)).toBeCloseTo(1e-9, 18);
    expect(pressureAtFraction(range, 1)).toBeCloseTo(1.4672, 9);
    expect(pressureAtFraction(range, -3)).toBeCloseTo(1e-9, 18);
  });
});

describe('les repères et la lecture animée', () => {
  it('les repères de pression sont ceux de la fiche (`profileRows`), échantillon pour échantillon', () => {
    for (const [series, profile] of [
      [jupiter, jupiterProfile],
      [titan, titanProfile],
    ] as const) {
      const fromCard = new Set(
        profileRows(profile).map(
          (r) => `${r.altitudeKm}|${r.pressureBar}|${r.temperatureK}`
        )
      );
      const marks = landmarks(series).filter(
        (m) =>
          m.kinds.includes('pressure') ||
          m.kinds.includes('top') ||
          m.kinds.includes('surface')
      );
      for (const m of marks) {
        const p = series.points[m.index]!;
        expect(
          fromCard.has(`${p.altitudeKm}|${p.pressureBar}|${p.temperatureK}`)
        ).toBe(true);
      }
      // Et la fiche ne montre rien que l'explorateur ne repère pas (hors le plus bas de Jupiter).
      expect(marks.length).toBeGreaterThanOrEqual(fromCard.size - 1);
    }
  });

  it('Jupiter n’a pas de sol : le plus bas est « bas du profil » ; Titan a un sol', () => {
    const kinds = (series: typeof jupiter) =>
      landmarks(series).flatMap((m) => m.kinds);
    expect(kinds(jupiter)).toContain('bottom');
    expect(kinds(jupiter)).not.toContain('surface');
    expect(kinds(titan)).toContain('surface');
    expect(kinds(titan)).not.toContain('bottom');
    // Les repères sont triés de haut en bas, sans doublon.
    for (const series of [jupiter, titan]) {
      const idx = landmarks(series).map((m) => m.index);
      expect(idx).toEqual([...new Set(idx)].sort((a, b) => a - b));
    }
  });

  it('la progression et l’échantillon se répondent sur chaque axe, et la lecture ne saute aucune borne', () => {
    for (const axis of ['altitude', 'pressure'] as const) {
      expect(indexAtProgress(jupiter, axis, 0)).toBe(0);
      expect(indexAtProgress(jupiter, axis, 1)).toBe(jupiter.points.length - 1);
      expect(indexAtProgress(jupiter, axis, -2)).toBe(0);
      let previous = -1;
      for (let step = 0; step <= 200; step++) {
        const index = indexAtProgress(titan, axis, step / 200);
        expect(index).toBeGreaterThanOrEqual(previous);
        previous = index;
      }
      for (const index of [0, 5, 400, 911, 2000, 2726]) {
        const p = progressOf(titan, axis, index);
        expect(p).toBeGreaterThanOrEqual(0);
        expect(p).toBeLessThanOrEqual(1);
        expect(indexAtProgress(titan, axis, p)).toBe(index);
      }
    }
  });

  it('la lecture d’une fenêtre basse ne sort jamais de la fenêtre', () => {
    const from = titan.gaps[0]!.toIndex;
    for (const axis of ['altitude', 'pressure'] as const) {
      expect(indexAtProgress(titan, axis, 0, from)).toBe(from);
      expect(indexAtProgress(titan, axis, 1, from)).toBe(
        titan.points.length - 1
      );
      for (let step = 0; step <= 50; step++)
        expect(
          indexAtProgress(titan, axis, step / 50, from)
        ).toBeGreaterThanOrEqual(from);
      expect(nearestByAxis(titan, 'altitude', 5000, from)).toBe(from);
      expect(progressOf(titan, axis, from, from)).toBe(0);
    }
  });

  it('axisValue : des kilomètres, ou le logarithme décimal de la pression', () => {
    const p = jupiter.points[0]!;
    expect(axisValue(p, 'altitude')).toBe(p.altitudeKm);
    expect(axisValue(p, 'pressure')).toBeCloseTo(Math.log10(p.pressureBar), 12);
    const [top, bottom] = axisDomain(titan, 'altitude');
    expect(top).toBeGreaterThan(bottom);
    // Un domaine restreint à la descente seule commence au premier point du segment.
    const [lowerTop] = axisDomain(titan, 'altitude', 911);
    expect(lowerTop).toBeCloseTo(146.797, 3);
  });

  it('la fenêtre du tableau tient dans la série, aux deux bouts comme au milieu', () => {
    expect(tableWindow(686, 0, 11)).toEqual([0, 11]);
    expect(tableWindow(686, 685, 11)).toEqual([675, 686]);
    expect(tableWindow(686, 300, 11)).toEqual([295, 306]);
    expect(tableWindow(5, 2, 11)).toEqual([0, 5]);
  });
});
