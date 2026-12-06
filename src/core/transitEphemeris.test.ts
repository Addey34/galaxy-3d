import { describe, expect, it } from 'vitest';
import {
  LIGHT_SECONDS_PER_AU,
  PHASE_KNOWN_FRACTION,
  axisOverStarRadius,
  barycentricJdFromEarthMs,
  earthMsFromBarycentricJd,
  ephemerisStatus,
  transitImpossible,
  buildEphemeris,
  classifyFrame,
  earthArrivalShiftDays,
  epochAt,
  impliedDuration,
  modelFlux,
  phaseAt,
  sigmaOf,
  tdbMinusUtcDays,
  transitKind,
  transitModel,
  transitTime,
  transitsAround,
  type EphemerisInput,
  type TransitEphemeris,
} from './transitEphemeris';

const m = (value: number, err: number | null = null) => ({
  value,
  errUpper: err,
  errLower: err === null ? null : -err,
});

/** Une éphéméride de référence : P = 2 j, T0 = 2 460 000,5, σ(T0) = 1e-4 j, σ(P) = 1e-5 j, référentiel BJD-TDB. */
function eph(over: Partial<EphemerisInput> = {}): TransitEphemeris {
  const r = buildEphemeris({
    t0: m(2_460_000.5, 1e-4),
    t0Ref: 3,
    frame: 'BJD-TDB',
    period: m(2, 1e-5),
    periodRef: 3,
    ...over,
  });
  if (!r.ok) throw new Error(`refus ${r.reason}`);
  return r.ephemeris;
}

describe('les référentiels de temps', () => {
  it('chaque libellé de l’archive est rangé, un libellé absent ou inconnu n’est PAS deviné', () => {
    for (const l of [
      'BJD-TDB',
      'BJD-TT',
      'BJD-UTC',
      'BJD',
      'HJD-TDB',
      'HJD-UTC',
      'HJD',
      'JD',
    ])
      expect(classifyFrame(l)).not.toBeNull();
    expect(classifyFrame(null)).toBeNull();
    expect(classifyFrame('')).toBeNull();
    expect(classifyFrame('MJD')).toBeNull();
  });

  it('BJD-TDB est sans plancher ; un BJD sans échelle dite et un JD ont un plancher, et le disent', () => {
    expect(classifyFrame('BJD-TDB')).toMatchObject({
      scale: 'tdb',
      assumed: false,
      systematicDays: 0,
    });
    const bjd = classifyFrame('BJD')!;
    expect(bjd.assumed).toBe(true);
    expect(bjd.systematicDays * 86_400).toBeCloseTo(70, 6);
    const jd = classifyFrame('JD')!;
    expect(jd.origin).toBe('unstated');
    expect(jd.systematicDays * 86_400).toBeCloseTo(570, 6);
    expect(classifyFrame('HJD-UTC')!.systematicDays * 86_400).toBeCloseTo(5, 6);
  });

  it('TDB - UTC vaut ~69,18 s en 2018 (secondes intercalaires + 32,184 s)', () => {
    expect(tdbMinusUtcDays(2_458_000.5) * 86_400).toBeCloseTo(69.184, 2);
  });

  it('un T0 en UTC est ramené en TDB, un T0 en TDB ne bouge pas', () => {
    const utc = eph({ frame: 'BJD-UTC' });
    const tdb = eph({ frame: 'BJD-TDB' });
    expect((utc.t0Jd - tdb.t0Jd) * 86_400).toBeCloseTo(69.184, 2);
  });
});

describe('quand il n’y a pas d’éphéméride (refus, jamais une estimation)', () => {
  const base: EphemerisInput = {
    t0: m(2_460_000.5, 1e-4),
    t0Ref: 3,
    frame: 'BJD-TDB',
    period: m(2, 1e-5),
    periodRef: 3,
  };
  it('sans T0, sans période, sans référentiel', () => {
    expect(buildEphemeris({ ...base, t0: null })).toMatchObject({
      ok: false,
      reason: 'noT0',
    });
    expect(buildEphemeris({ ...base, period: null })).toMatchObject({
      ok: false,
      reason: 'noPeriod',
    });
    expect(buildEphemeris({ ...base, period: m(0) })).toMatchObject({
      ok: false,
      reason: 'noPeriod',
    });
    expect(buildEphemeris({ ...base, frame: null })).toMatchObject({
      ok: false,
      reason: 'noFrame',
    });
  });
  it('T0 et période de deux publications : refus, avec les deux noms', () => {
    const r = buildEphemeris({
      ...base,
      periodRef: 4,
      t0RefLabel: 'Ducrot et al. 2020',
      periodRefLabel: 'Agol et al. 2021',
    });
    expect(r).toMatchObject({
      ok: false,
      reason: 'mixedReferences',
      t0RefLabel: 'Ducrot et al. 2020',
      periodRefLabel: 'Agol et al. 2021',
    });
  });
  it('une référence inconnue d’un côté est aussi un refus (on ne suppose pas la même publication)', () => {
    expect(buildEphemeris({ ...base, periodRef: null })).toMatchObject({
      ok: false,
      reason: 'mixedReferences',
    });
    expect(buildEphemeris({ ...base, t0Ref: null })).toMatchObject({
      ok: false,
      reason: 'mixedReferences',
    });
  });
  it('une planète non détectée en transit : l’éphéméride est une CONJONCTION, dite telle', () => {
    expect(eph({ transiting: false }).transiting).toBe(false);
    expect(eph().transiting).toBe(true);
  });
  it('sigmaOf prend la plus grande des deux incertitudes, null sans aucune', () => {
    expect(sigmaOf({ errUpper: 2, errLower: -5 })).toBe(5);
    expect(sigmaOf({ errUpper: null, errLower: -3 })).toBe(3);
    expect(sigmaOf({ errUpper: null, errLower: null })).toBeNull();
  });
});

describe('la phase et les instants de transit', () => {
  const e = eph();
  it('phase 0 au milieu de transit, 0,5 une demi-période plus tard', () => {
    expect(phaseAt(e, e.t0Jd).phase).toBeCloseTo(0, 12);
    expect(phaseAt(e, e.t0Jd + 1).phase).toBeCloseTo(0.5, 12);
    expect(phaseAt(e, e.t0Jd + 7.5).phase).toBeCloseTo(0.75, 12);
  });
  it('avant l’époque de référence, la phase est la même fonction (époque négative)', () => {
    expect(phaseAt(e, e.t0Jd - 0.5).phase).toBeCloseTo(0.75, 12);
    expect(epochAt(e, e.t0Jd - 10)).toBeCloseTo(-5, 12);
    expect(transitTime(e, -5).jdTdb).toBeCloseTo(e.t0Jd - 10, 9);
  });
  it('une orbite excentrique ne change pas l’instant du transit : la phase est en TEMPS, pas en anomalie', () => {
    // Même éphéméride (T0, P) quelle que soit l'excentricité : le module n'a pas de paramètre d'excentricité.
    expect(phaseAt(e, e.t0Jd + 0.4).phase).toBeCloseTo(0.2, 8);
  });
  it('l’incertitude croît avec le nombre de périodes écoulées, la borne dépasse toujours le cas indépendant', () => {
    const t0 = transitTime(e, 0);
    expect(t0.sigmaIndependentDays).toBeCloseTo(1e-4, 12);
    expect(t0.sigmaBoundDays).toBeCloseTo(1e-4, 12);
    const t100 = transitTime(e, 100);
    expect(t100.sigmaIndependentDays).toBeCloseTo(
      Math.hypot(1e-4, 100 * 1e-5),
      12
    );
    expect(t100.sigmaBoundDays).toBeCloseTo(1e-4 + 100 * 1e-5, 12);
    let last = 0;
    for (const n of [0, 1, 10, 100, 1000, 10_000]) {
      const t = transitTime(e, n);
      expect(t.sigmaBoundDays!).toBeGreaterThanOrEqual(last);
      expect(t.sigmaBoundDays!).toBeGreaterThanOrEqual(t.sigmaIndependentDays!);
      last = t.sigmaBoundDays!;
    }
    // Symétrique : le passé s'éloigne comme l'avenir.
    expect(transitTime(e, -100).sigmaBoundDays).toBeCloseTo(
      t100.sigmaBoundDays!,
      12
    );
  });
  it('l’extrapolation lointaine n’est plus « connue » : la vue dit phase non connue', () => {
    expect(phaseAt(e, e.t0Jd + 20).known).toBe(true);
    // σ(n) = 1e-4 + n 1e-5 ; seuil 5 % de 2 j = 0,1 j => n > ~9 990.
    expect(phaseAt(e, e.t0Jd + 2 * 5_000).known).toBe(true);
    expect(phaseAt(e, e.t0Jd + 2 * 20_000).known).toBe(false);
    expect(PHASE_KNOWN_FRACTION).toBe(0.05);
  });
  it('sans incertitude de période : l’époque de T0 reste, tout transit extrapolé est SANS incertitude (null), jamais zéro', () => {
    const noP = eph({ period: m(2) });
    expect(transitTime(noP, 0).sigmaBoundDays).toBeCloseTo(1e-4, 12);
    expect(transitTime(noP, 3).sigmaBoundDays).toBeNull();
    expect(phaseAt(noP, noP.t0Jd + 6).known).toBe(false);
    const noT0 = eph({ t0: m(2_460_000.5) });
    expect(transitTime(noT0, 0).sigmaBoundDays).toBeNull();
  });
  it('le plancher du référentiel s’ajoute à toute incertitude (JD sans échelle ni origine : 570 s)', () => {
    const jd = eph({ frame: 'JD' });
    expect(transitTime(jd, 0).sigmaBoundDays).toBeCloseTo(
      1e-4 + 570 / 86_400,
      10
    );
  });
  it('transitsAround rend des époques consécutives qui encadrent la date', () => {
    const list = transitsAround(e, e.t0Jd + 1, 2, 3);
    expect(list.map((t) => t.cycles)).toEqual([-1, 0, 1, 2, 3]);
    expect(list[1]!.jdTdb).toBeLessThanOrEqual(e.t0Jd + 1);
    expect(list[2]!.jdTdb).toBeGreaterThan(e.t0Jd + 1);
  });
  it('transit de référence, calculé (passé) ou prédit (futur) : jamais « observé »', () => {
    const now = e.t0Jd + 100;
    expect(transitKind(0, e.t0Jd, now)).toBe('reference');
    expect(transitKind(10, e.t0Jd + 20, now)).toBe('calculated');
    expect(transitKind(80, e.t0Jd + 160, now)).toBe('predicted');
  });
});

describe('l’heure d’arrivée de la lumière à la Terre', () => {
  it('Terre à 1 UA vers l’étoile : la lumière arrive 499 s AVANT le passage au barycentre ; à l’opposé, 499 s après', () => {
    const toward = earthArrivalShiftDays([1, 0, 0], 0, 0);
    expect(toward * 86_400).toBeCloseTo(-LIGHT_SECONDS_PER_AU, 6);
    const away = earthArrivalShiftDays([-1, 0, 0], 0, 0);
    expect(away * 86_400).toBeCloseTo(LIGHT_SECONDS_PER_AU, 6);
    // Perpendiculaire à la direction de l'étoile : aucun décalage.
    expect(earthArrivalShiftDays([0, 1, 0], 0, 0)).toBeCloseTo(0, 12);
    // Étoile au pôle nord céleste, Terre dans le plan équatorial : aucun décalage.
    expect(earthArrivalShiftDays([0.7, 0.7, 0], 10, 90)).toBeCloseTo(0, 12);
  });
});

/**
 * Comparaison à des références INDÉPENDANTES : des éphémérides publiées par des équipes différentes (NASA Exoplanet
 * Archive, table `ps`, lue le 2026-12-06). La prédiction de l'une à l'époque de T0 de l'autre doit tomber dans les
 * incertitudes combinées. L'archive ne donne le référentiel qu'à la composite : ces séries sont toutes BJD_TDB, c'est
 * une hypothèse du test (écrite ici), pas une propriété de la table `ps`.
 */
describe('contre des éphémérides publiées par d’autres équipes', () => {
  type Set = { p: number; pe: number; t: number; te: number };
  const predict = (a: Set, b: Set) => {
    const e = eph({ t0: m(a.t, a.te), period: m(a.p, a.pe) });
    const n = Math.round((b.t - a.t) / a.p);
    const tt = transitTime(e, n);
    const d = Math.abs(b.t - tt.jdTdb);
    return {
      n,
      zIndependent: d / Math.hypot(tt.sigmaIndependentDays!, b.te),
      zBound: d / (tt.sigmaBoundDays! + b.te),
    };
  };
  const cases: [string, Set, Set][] = [
    [
      'HD 209458 b : Kokori 2022 → Kokori 2023',
      { p: 3.5247499, pe: 3.0e-7, t: 2455015.49844, te: 1.2e-4 },
      { p: 3.52474955, pe: 3.2e-7, t: 2455420.84456, te: 1.6e-4 },
    ],
    [
      'HD 189733 b : Kokori 2022 → Kokori 2023',
      { p: 2.21857519, pe: 1.4e-7, t: 2454403.677711, te: 2.5e-5 },
      { p: 2.218574944, pe: 3.0e-8, t: 2456194.067619, te: 3.4e-5 },
    ],
    [
      'GJ 1214 b : Kokori 2022 → Mahajan 2024',
      { p: 1.58040454, pe: 4.0e-8, t: 2455881.57931, te: 2.2e-5 },
      { p: 1.580404531, pe: 1.8e-8, t: 2459639.7812619, te: 9.0e-6 },
    ],
    [
      'HD 209458 b : Evans 2015 → Kokori 2022',
      { p: 3.52475, pe: 1.0e-6, t: 2454560.80588, te: 8.0e-5 },
      { p: 3.5247499, pe: 3.0e-7, t: 2455015.49844, te: 1.2e-4 },
    ],
  ];
  for (const [name, a, b] of cases)
    it(`${name} : la prédiction retombe dans les incertitudes combinées`, () => {
      const r = predict(a, b);
      expect(Math.abs(r.n)).toBeGreaterThan(100);
      expect(r.zBound).toBeLessThan(3);
    });
  it('WASP-12 b : une éphéméride LINÉAIRE ne retombe pas sur un T0 de 2024 (la période de ce monde décroît : le modèle le dit en ne prolongeant pas sans borne)', () => {
    const r = predict(
      { p: 1.091419179, pe: 4.3e-8, t: 2457036.706177, te: 5.5e-5 },
      { p: 1.091418901, pe: 1.8e-8, t: 2457607.519305, te: 3.2e-5 }
    );
    expect(r.zBound).toBeGreaterThan(3);
  });
  it('TRAPPIST-1 b : l’éphéméride de Ducrot 2020 ne retombe PAS sur le T0 de Rathcke 2025 (les mêler serait faux)', () => {
    const r = predict(
      { p: 1.51088432, pe: 1.5e-7, t: 2457322.514193, te: 3.0e-6 },
      { p: 1.5108261, pe: 5.8e-6, t: 2460501.405464, te: 1.1e-5 }
    );
    expect(r.zBound).toBeGreaterThan(10);
  });
});

describe('le modèle de forme d’un transit (un MODÈLE, pas un relevé)', () => {
  it('sans durée, ou sans profondeur ni rapport des rayons : pas de modèle', () => {
    expect(
      transitModel({
        ratio: 0.1,
        depthPercent: 1,
        durationHours: null,
        impact: 0.3,
      })
    ).toBeNull();
    expect(
      transitModel({
        ratio: null,
        depthPercent: null,
        durationHours: 3,
        impact: 0.3,
      })
    ).toBeNull();
    expect(
      transitModel({
        ratio: 0.1,
        depthPercent: 1,
        durationHours: 0,
        impact: 0.3,
      })
    ).toBeNull();
  });
  it('la profondeur publiée prime ; sinon k²', () => {
    const a = transitModel({
      ratio: 0.1,
      depthPercent: 1.4,
      durationHours: 3,
      impact: 0.2,
    })!;
    expect(a.depth).toBeCloseTo(0.014, 12);
    expect(a.depthSource).toBe('published');
    const b = transitModel({
      ratio: 0.1,
      depthPercent: null,
      durationHours: 3,
      impact: 0.2,
    })!;
    expect(b.depth).toBeCloseTo(0.01, 12);
    expect(b.depthSource).toBe('ratioSquared');
    expect(b.depthConsistent).toBeNull();
  });
  it('profondeur et k² incompatibles (facteur > 2) : signalé, la valeur publiée reste celle dessinée', () => {
    const a = transitModel({
      ratio: 0.05,
      depthPercent: 1.4,
      durationHours: 3,
      impact: 0.2,
    })!;
    expect(a.depthConsistent).toBe(false);
    expect(a.depth).toBeCloseTo(0.014, 12);
    expect(
      transitModel({
        ratio: 0.1,
        depthPercent: 1.2,
        durationHours: 3,
        impact: 0.2,
      })!.depthConsistent
    ).toBe(true);
  });
  it('trapèze (b < 1 - k) : τ = T14 k / (1 - b² + k), plateau non nul', () => {
    const a = transitModel({
      ratio: 0.1,
      depthPercent: 1,
      durationHours: 3,
      impact: 0.3,
    })!;
    expect(a.contacts).toBe('trapezoid');
    expect(a.ingressDays! * 24).toBeCloseTo((3 * 0.1) / (1 - 0.09 + 0.1), 10);
    expect(modelFlux(a, 0)).toBeCloseTo(1 - 0.01, 12);
    expect(modelFlux(a, a.durationDays)).toBe(1);
    expect(modelFlux(a, a.durationDays / 2)).toBe(1);
    // Au milieu de l'entrée, la moitié de la profondeur.
    const mid = a.durationDays / 2 - a.ingressDays! / 2;
    expect(modelFlux(a, mid)).toBeCloseTo(1 - 0.005, 9);
    expect(modelFlux(a, -mid)).toBeCloseTo(modelFlux(a, mid), 12);
  });
  it('rasant (b ≥ 1 - k) : forme en V, jamais de plateau', () => {
    const a = transitModel({
      ratio: 0.1,
      depthPercent: 0.5,
      durationHours: 1,
      impact: 0.95,
    })!;
    expect(a.contacts).toBe('vShaped');
    expect(a.ingressDays).toBeCloseTo(a.durationDays / 2, 12);
    expect(modelFlux(a, 0)).toBeCloseTo(1 - 0.005, 12);
  });
  it('sans paramètre d’impact : une BOÎTE sans entrée, dite telle', () => {
    const a = transitModel({
      ratio: 0.1,
      depthPercent: 1,
      durationHours: 3,
      impact: null,
    })!;
    expect(a.contacts).toBe('boxNoIngress');
    expect(a.ingressDays).toBeNull();
    expect(modelFlux(a, 0.01)).toBeCloseTo(0.99, 12);
    expect(modelFlux(a, a.durationDays)).toBe(1);
    expect(a.limbDarkening).toBe(false);
  });
});

describe('cohérence géométrique : la durée que la géométrie publiée implique', () => {
  it('la Terre devant le Soleil : ~13 h (Winn 2010)', () => {
    const t = impliedDuration({
      periodDays: 365.25,
      semiMajorAxisAu: 1,
      starRadiusSun: 1,
      ratio: 0.009168,
      impact: 0,
      eccentricity: null,
      omegaDeg: null,
    })!;
    expect(t.hours).toBeGreaterThan(12.8);
    expect(t.hours).toBeLessThan(13.3);
  });
  it('HD 209458 b : T14 = 3,07 h publié (Knutson 2007), à 3 % près, a/R* = 8,76 b = 0,5 k = 0,1207', () => {
    const star = 1.155; // rayons solaires
    const aAu = 8.76 * star * (6.957e8 / 1.495978707e11);
    const t = impliedDuration({
      periodDays: 3.52474859,
      semiMajorAxisAu: aAu,
      starRadiusSun: star,
      ratio: 0.1207,
      impact: 0.5,
      eccentricity: null,
      omegaDeg: null,
    })!;
    expect(Math.abs(t.hours - 3.07) / 3.07).toBeLessThan(0.03);
    expect(t.assumedCircular).toBe(true);
    expect(
      axisOverStarRadius({ semiMajorAxisAu: aAu, starRadiusSun: star })
    ).toBeCloseTo(8.76, 9);
  });
  it('excentricité : sin ω = 1 raccourcit le transit, sin ω = -1 l’allonge', () => {
    const base = {
      periodDays: 10,
      semiMajorAxisAu: 0.09,
      starRadiusSun: 1,
      ratio: 0.1,
      impact: 0.3,
    };
    const circ = impliedDuration({
      ...base,
      eccentricity: null,
      omegaDeg: null,
    })!;
    const short = impliedDuration({
      ...base,
      eccentricity: 0.3,
      omegaDeg: 90,
    })!;
    const long = impliedDuration({
      ...base,
      eccentricity: 0.3,
      omegaDeg: 270,
    })!;
    expect(short.hours).toBeLessThan(circ.hours);
    expect(long.hours).toBeGreaterThan(circ.hours);
    expect(short.assumedCircular).toBe(false);
  });
  it('donnée manquante ou transit impossible : null', () => {
    const ok = {
      periodDays: 10,
      semiMajorAxisAu: 0.09,
      starRadiusSun: 1,
      ratio: 0.1,
      impact: 0.3,
      eccentricity: null,
      omegaDeg: null,
    };
    expect(impliedDuration({ ...ok, semiMajorAxisAu: null })).toBeNull();
    expect(impliedDuration({ ...ok, starRadiusSun: null })).toBeNull();
    expect(impliedDuration({ ...ok, impact: null })).toBeNull();
    expect(impliedDuration({ ...ok, ratio: null })).toBeNull();
    expect(impliedDuration({ ...ok, impact: 99 })).toBeNull();
  });
});

describe('finalisation : époque fractionnaire, états, conversions, validité', () => {
  const e = eph();
  it('l’incertitude de phase suit l’époque FRACTIONNAIRE, pas l’entier le plus proche', () => {
    // À 0,4 période de T0 : n = 0,4 (et non 0) : σ_bound = σ_T0 + 0,4 σ_P.
    const ph = phaseAt(e, e.t0Jd + 0.4 * 2);
    expect(ph.sigmaBound).toBeCloseTo((1e-4 + 0.4 * 1e-5) / 2, 12);
    // À 100,4 périodes : 100,4 et non 100.
    const far = phaseAt(e, e.t0Jd + 100.4 * 2);
    expect(far.sigmaBound).toBeCloseTo((1e-4 + 100.4 * 1e-5) / 2, 12);
    // Les instants de transit restent aux époques ENTIÈRES.
    expect(transitTime(e, 100).sigmaBoundDays).toBeCloseTo(
      1e-4 + 100 * 1e-5,
      12
    );
  });
  it('sans σ de période, tout instant hors T0 exact est sans borne, même à 0,01 période', () => {
    const noP = eph({ period: m(2) });
    expect(phaseAt(noP, noP.t0Jd + 0.02).sigmaBound).toBeNull();
    expect(phaseAt(noP, noP.t0Jd + 0.02).known).toBe(false);
    expect(phaseAt(noP, noP.t0Jd).sigmaBound).not.toBeNull();
  });
  it('trois états : propagable, nominal (calculable sans incertitude), refusé', () => {
    const ok = buildEphemeris({
      t0: m(2_460_000.5, 1e-4),
      t0Ref: 3,
      frame: 'BJD-TDB',
      period: m(2, 1e-5),
      periodRef: 3,
    });
    const nominal = buildEphemeris({
      t0: m(2_460_000.5),
      t0Ref: 3,
      frame: 'BJD-TDB',
      period: m(2, 1e-5),
      periodRef: 3,
    });
    const refused = buildEphemeris({
      t0: m(2_460_000.5, 1e-4),
      t0Ref: 3,
      frame: 'BJD-TDB',
      period: m(2, 1e-5),
      periodRef: 4,
    });
    expect(ephemerisStatus(ok)).toBe('propagable');
    expect(ephemerisStatus(nominal)).toBe('nominal');
    expect(ephemerisStatus(refused)).toBe('refused');
  });
  it('origine : seul le BJD est une origine exacte ; JD, HJD sont approchés par un plancher, pas convertis', () => {
    expect(classifyFrame('BJD-TDB')!.originExact).toBe(true);
    expect(classifyFrame('BJD-UTC')!.originExact).toBe(true);
    for (const l of ['JD', 'HJD', 'HJD-UTC', 'HJD-TDB'])
      expect(classifyFrame(l)!.originExact).toBe(false);
    // Un JD n'est PAS déplacé vers le barycentre : seul l'échelle (UTC -> TDB) l'est.
    const jd = eph({ frame: 'JD' });
    expect((jd.t0Jd - 2_460_000.5) * 86_400).toBeCloseTo(69.184, 2);
  });
  it('les deux sens de la conversion Terre <-> barycentre s’annulent (échelle de temps ET décalage de lumière)', () => {
    const shift = (jdUtc: number) => 0.0035 * Math.sin(jdUtc / 58); // un décalage qui varie avec la date
    for (const ms of [
      Date.UTC(2020, 0, 1),
      Date.UTC(2026, 11, 6, 13, 7),
      Date.UTC(2000, 5, 30),
    ]) {
      const jd = barycentricJdFromEarthMs(ms, shift);
      const back = earthMsFromBarycentricJd(jd, shift);
      expect(Math.abs(back - ms)).toBeLessThan(50); // moins de 50 ms
    }
    // Sans décalage, l'écart est exactement TDB - UTC.
    const jd = barycentricJdFromEarthMs(Date.UTC(2018, 0, 1), () => 0);
    expect((jd - 2_458_119.5) * 86_400).toBeCloseTo(69.184, 2);
  });
  it('un modèle invalide n’existe pas : non fini, durée nulle, profondeur non physique', () => {
    const ok = { ratio: 0.1, depthPercent: 1, durationHours: 3, impact: 0.3 };
    expect(transitModel({ ...ok, durationHours: NaN })).toBeNull();
    expect(transitModel({ ...ok, durationHours: -1 })).toBeNull();
    expect(transitModel({ ...ok, depthPercent: 100, ratio: null })).toBeNull();
    expect(transitModel({ ...ok, depthPercent: 150, ratio: null })).toBeNull();
    expect(transitModel({ ...ok, depthPercent: NaN, ratio: 1.2 })).toBeNull();
    expect(transitModel({ ...ok, ratio: NaN, depthPercent: null })).toBeNull();
  });
  it('b >= 1 + k : aucun transit possible, pas de modèle, et la raison se dit', () => {
    expect(
      transitModel({
        ratio: 0.1,
        depthPercent: 1,
        durationHours: 3,
        impact: 1.1,
      })
    ).toBeNull();
    expect(
      transitModel({
        ratio: 0.1,
        depthPercent: 1,
        durationHours: 3,
        impact: 1.5,
      })
    ).toBeNull();
    expect(transitImpossible(0.1, 1.1)).toBe(true);
    expect(transitImpossible(0.1, 1.09)).toBe(false);
    expect(transitImpossible(null, 1.5)).toBe(false);
    expect(
      transitModel({
        ratio: 0.1,
        depthPercent: 1,
        durationHours: 3,
        impact: 1.09,
      })
    ).not.toBeNull();
  });
  it('transit rasant : k² est une borne haute dite, la profondeur publiée reste la valeur', () => {
    const g = transitModel({
      ratio: 0.1,
      depthPercent: null,
      durationHours: 1,
      impact: 1.0,
    })!;
    expect(g.grazing).toBe(true);
    expect(g.depthSource).toBe('ratioSquared');
    const p = transitModel({
      ratio: 0.1,
      depthPercent: 0.3,
      durationHours: 1,
      impact: 1.0,
    })!;
    expect(p.depthSource).toBe('published');
    expect(p.depth).toBeCloseTo(0.003, 12);
    expect(
      transitModel({
        ratio: 0.1,
        depthPercent: 1,
        durationHours: 3,
        impact: 0.3,
      })!.grazing
    ).toBe(false);
  });
  it('durée impliquée : e publiée non nulle sans ω = refus ; e absente = hypothèse circulaire dite ; e = 0 est une vraie circulaire', () => {
    const base = {
      periodDays: 10,
      semiMajorAxisAu: 0.09,
      starRadiusSun: 1,
      ratio: 0.1,
      impact: 0.3,
    };
    expect(
      impliedDuration({ ...base, eccentricity: 0.2, omegaDeg: null })
    ).toBeNull();
    expect(
      impliedDuration({ ...base, eccentricity: null, omegaDeg: 90 })!
        .assumedCircular
    ).toBe(true);
    expect(
      impliedDuration({ ...base, eccentricity: 0, omegaDeg: null })!
        .assumedCircular
    ).toBe(false);
    expect(
      impliedDuration({ ...base, eccentricity: 0.2, omegaDeg: 30 })!
        .assumedCircular
    ).toBe(false);
    expect(
      impliedDuration({
        ...base,
        ratio: NaN,
        eccentricity: null,
        omegaDeg: null,
      })
    ).toBeNull();
  });
});
