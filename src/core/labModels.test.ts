import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { measured } from '@/config/factSources';
import type { CelestialBodyConfig } from '@/types';
import { calculated, labFact, radiusConventionOf } from './labFacts';
import {
  escapeSpeedMs,
  fallOf,
  freeFall,
  gravityRow,
  isGravityEligible,
  weightN,
  weightOf,
} from './labGravityModel';
import {
  AU_KM,
  SPEED_OF_LIGHT_KM_S,
  commonScale,
  distanceAU,
  drawBodies,
  lightTimeSeconds,
  logPosition,
  niceLength,
  volumeRatio,
  volumeRatioJustified,
  zoomedScale,
} from './labScaleModel';
import {
  exactGanymedePeriod,
  laplaceAngle,
  laplaceCombination,
  laplaceDriftDegPerDay,
  laplaceUncertaintyDegPerDay,
  longitudes,
  periodRatios,
  periodSet,
  synodicPeriod,
  tripleSpreadDeg,
} from './labOrbitModel';

const bodies = flattenBodies(CELESTIAL_CONFIG);
const body = (name: string): CelestialBodyConfig => {
  const cfg = bodies.get(name);
  if (!cfg) throw new Error(`corps absent du catalogue : ${name}`);
  return cfg;
};

/*
 * VALEURS DE RÉFÉRENCE ÉCRITES À LA MAIN, hors du code testé : vitesses de libération publiées par
 * la NASA (Terre 11,186 km/s, Lune 2,38 km/s, Jupiter 59,5 km/s), durée d'une chute de 10 m calculée
 * à la main (√(20/9,82) = 1,4272 s). Un facteur d'unité (km pris pour des m), un signe ou un carré
 * oublié fait sortir ces nombres de leur tolérance.
 */
describe('laboratoire gravitationnel : formules', () => {
  it('la vitesse de libération de la Terre vaut 11,19 km/s (masse et rayon du catalogue)', () => {
    const row = gravityRow(body('earth'));
    expect(row.escapeSpeedMs.ok).toBe(true);
    if (row.escapeSpeedMs.ok) {
      expect(row.escapeSpeedMs.quantity.value).toBeGreaterThan(11_150);
      expect(row.escapeSpeedMs.quantity.value).toBeLessThan(11_220);
      expect(row.escapeSpeedMs.quantity.nature).toBe('calculated');
    }
  });

  it('Lune 2,38 km/s et Jupiter 59,5 km/s (niveau de 1 bar)', () => {
    expect(escapeSpeedMs(7.346e22, 1_737_400)).toBeCloseTo(2375.8, -1);
    const jupiter = gravityRow(body('jupiter'));
    expect(jupiter.oneBarReference).toBe(true);
    expect(jupiter.radiusConvention).toBe('equatorial1Bar');
    expect(
      jupiter.escapeSpeedMs.ok && jupiter.escapeSpeedMs.quantity.value
    ).toBeGreaterThan(59_000);
  });

  it('une chute de 10 m dure 1,427 s sur Terre et 3,514 s sur la Lune, v = g·t', () => {
    const earth = freeFall(9.82, 10, 6_371_000);
    const moon = freeFall(1.62, 10, 1_737_400);
    expect(earth?.timeS).toBeCloseTo(1.4272, 3);
    expect(earth?.impactSpeedMs).toBeCloseTo(9.82 * 1.4272, 2);
    expect(moon?.timeS).toBeCloseTo(3.5136, 3);
    // Le rapport des durées vaut √(g_T / g_L), pas g_T / g_L : le carré oublié se voit ici.
    expect((moon?.timeS ?? 0) / (earth?.timeS ?? 1)).toBeCloseTo(
      Math.sqrt(9.82 / 1.62),
      6
    );
  });

  it('la masse ne change pas, le poids oui : 70 kg font 113 N sur la Lune et 687 N sur Terre', () => {
    expect(weightN(70, 1.62)).toBeCloseTo(113.4, 1);
    expect(weightN(70, 9.82)).toBeCloseTo(687.4, 1);
    const moon = weightOf(gravityRow(body('moon')), 70);
    expect(moon.ok && moon.quantity.value).toBeCloseTo(113.4, 1);
    expect(moon.ok && moon.quantity.nature).toBe('calculated');
  });

  it("signale la chute qui sort de l'approximation de g constante, sans la masquer", () => {
    // Bennu, rayon 245 m : 10 m de chute font perdre 7,7 % de gravité.
    const small = freeFall(1e-5, 10, 245);
    expect(small?.gravityChange).toBeCloseTo(1 - (245 / 255) ** 2, 6);
    expect(small?.withinValidity).toBe(false);
    expect(freeFall(9.82, 1000, 6_371_000)?.withinValidity).toBe(true);
    // Sans rayon, la validité ne peut pas être affirmée.
    expect(freeFall(9.82, 10, null)?.withinValidity).toBe(false);
    expect(freeFall(0, 10, 1)).toBeNull();
    expect(freeFall(9.82, -1, 1)).toBeNull();
  });
});

describe('laboratoire gravitationnel : provenance et données absentes', () => {
  it('garde une gravité déclarée inconnue indisponible, sans la remplacer par GM/R²', () => {
    // Éros : masse et rayon publiés, gravité déclarée inconnue.
    const row = gravityRow(body('eros'));
    expect(row.mass.ok).toBe(true);
    expect(row.radius.ok).toBe(true);
    expect(row.gravity.ok).toBe(false);
    const weight = weightOf(row, 70);
    expect(weight.ok).toBe(false);
    if (!weight.ok) {
      expect(weight.why.reason).toBe('missingInput');
      expect(weight.why.missing).toEqual(['gravity']);
    }
    expect(fallOf(row, 10)).toBeNull();
    // La vitesse de libération (sphère) reste calculable, et dite calculée.
    expect(row.escapeSpeedMs.ok).toBe(true);
  });

  it("n'admet pas un corps sans masse ou sans rayon publiés", () => {
    expect(isGravityEligible(body('earth'))).toBe(true);
    expect(isGravityEligible(body('arrokoth'))).toBe(false);
    expect(isGravityEligible(body('namaka'))).toBe(false);
    // Orcus a sa masse et sa taille depuis qu'ALMA le sépare de Vanth.
    expect(isGravityEligible(body('orcus'))).toBe(true);
  });

  it('distingue une grandeur mesurée, déduite et calculée', () => {
    const io = gravityRow(body('io'));
    // g d'Io est déduite par le registre (g = GM/R²) : `derived`, pas `measured`.
    expect(io.gravity.ok && io.gravity.quantity.nature).toBe('derived');
    const earth = gravityRow(body('earth'));
    expect(earth.gravity.ok && earth.gravity.quantity.nature).toBe('measured');
    expect(earth.mass.ok && earth.mass.quantity.source).toBe(
      'nssdca-fact-sheets'
    );
  });

  it('refuse une valeur sans source ou illustrative', () => {
    const cfg = {
      kind: 'planet',
      rotationSpeed: 0,
      realData: {
        massKg: 1,
        gravity: 2,
        radiusKm: 3,
        sources: {
          massKg: measured('jpl-sbdb'),
          gravity: { source: 'jpl-sbdb', method: 'illustrative' },
        },
        unknown: { radiusKm: { message: 'detail.surfaceTemperature' } },
      },
    } as unknown as CelestialBodyConfig;
    const g = labFact(cfg, 'gravity');
    expect(g.ok).toBe(false);
    expect(!g.ok && g.why.reason).toBe('illustrative');
    expect(labFact(cfg, 'radiusKm').ok).toBe(false);
    expect(
      calculated([['massKg', labFact(cfg, 'massKg')]], ([m]) => m * 2).ok
    ).toBe(true);
  });

  it('lit la convention du rayon dans la provenance, jamais dans le nom du corps', () => {
    expect(radiusConventionOf({ message: 'detail.equatorialRadius1Bar' })).toBe(
      'equatorial1Bar'
    );
    expect(radiusConventionOf(undefined)).toBe('published');
    expect(
      radiusConventionOf({ message: 'detail.volumetricRadiusFromDiameter' })
    ).toBe('volumetric');
    expect(gravityRow(body('saturn')).radiusConvention).toBe('equatorial1Bar');
  });
});

describe('laboratoire des échelles', () => {
  it('la lumière met 499 s du Soleil à la Terre et 1,28 s de la Terre à la Lune', () => {
    expect(SPEED_OF_LIGHT_KM_S).toBe(299_792.458);
    expect(lightTimeSeconds(AU_KM)).toBeCloseTo(499.005, 2);
    expect(lightTimeSeconds(384_400)).toBeCloseTo(1.2823, 3);
  });

  it('les rapports de diamètre et de volume : Jupiter/Terre', () => {
    // 71 492 / 6 371 = 11,2215 en rayon, donc 11,2215³ = 1 413,1 en volume de sphère.
    expect(71_492 / 6_371).toBeCloseTo(11.2215, 3);
    expect(volumeRatio(71_492, 6_371)).toBeCloseTo(1413.1, 0);
  });

  it("n'autorise le rapport de volume que pour un rayon de sphère de même volume ou non qualifié", () => {
    expect(volumeRatioJustified('volumetric')).toBe(true);
    expect(volumeRatioJustified('published')).toBe(true);
    expect(volumeRatioJustified('equatorial1Bar')).toBe(false);
    expect(volumeRatioJustified('equatorial')).toBe(false);
    expect(volumeRatioJustified('halfDiameter')).toBe(false);
  });

  it("l'échelle commune garde les rapports : le zoom change tous les corps de la même façon", () => {
    const radii = [6371, 1737.4, 0.245];
    const k = commonScale(radii, 100);
    const px = drawBodies(radii, k, 100);
    expect(px[0]!.radiusPx).toBeCloseTo(100, 6);
    expect(px[1]!.radiusPx / px[0]!.radiusPx).toBeCloseTo(1737.4 / 6371, 9);
    expect(px[2]!.belowPixel).toBe(true);
    // Zoom sur le petit corps : 40 px, et le grand sort du cadre au lieu d'être déformé.
    const kz = zoomedScale(0.245, 40);
    const zoomed = drawBodies(radii, kz, 100);
    expect(zoomed[2]!.radiusPx).toBeCloseTo(40, 9);
    expect(zoomed[2]!.belowPixel).toBe(false);
    expect(zoomed[0]!.offFrame).toBe(true);
    expect(zoomed[0]!.radiusPx / zoomed[2]!.radiusPx).toBeCloseTo(
      6371 / 0.245,
      6
    );
  });

  it('la graduation arrondit par défaut à 1, 2 ou 5 × 10ⁿ', () => {
    expect(niceLength(7300)).toBe(5000);
    expect(niceLength(2400)).toBe(2000);
    expect(niceLength(999)).toBe(500);
    expect(niceLength(0)).toBe(0);
  });

  it("l'axe logarithmique place les bornes à 0 et 1, et un facteur 10 à égale distance", () => {
    expect(logPosition(1, 1, 1000)).toBe(0);
    expect(logPosition(1000, 1, 1000)).toBe(1);
    expect(logPosition(10, 1, 1000)).toBeCloseTo(1 / 3, 9);
    expect(logPosition(100, 1, 1000)).toBeCloseTo(2 / 3, 9);
  });

  it('la distance entre deux positions en UA', () => {
    expect(distanceAU([3, 4, 0])).toBe(5);
    expect(distanceAU([1, 0, 0], [1, 0, 2])).toBe(2);
  });
});

describe('laboratoire orbital : résonance de Laplace', () => {
  const published: [number, number, number] = [1.769, 3.551, 7.155];

  it('les périodes publiées sont dans le rapport voisin de 1 : 2 : 4', () => {
    const r = periodRatios(...published);
    expect(r.p2OverP1).toBeCloseTo(2.007, 3);
    expect(r.p3OverP2).toBeCloseTo(2.015, 3);
    expect(r.p3OverP1).toBeCloseTo(4.045, 3);
  });

  it('les périodes synodiques : Io-Europe 3,53 j, Europe-Ganymède 7,05 j', () => {
    expect(synodicPeriod(1.769, 3.551)).toBeCloseTo(3.5251, 3);
    expect(synodicPeriod(3.551, 7.155)).toBeCloseTo(7.0498, 3);
  });

  it("le reste de n₁ − 3n₂ + 2n₃ des périodes publiées est au plus de l'ordre de l'incertitude d'arrondi", () => {
    const residual = laplaceCombination(...published);
    const bound = laplaceUncertaintyDegPerDay(...published, 0.0005);
    expect(Math.abs(residual)).toBeLessThan(bound);
    // Un rapport 1:2:4 exact serait un faux accord : n₁ − 3n₂ + 2n₃ = 4 − 6 + 2·1 vaut 0 aussi, mais à 1:2:4
    // exact P₃/P₂ = 2 ; le rapport publié vaut 2,015 et la combinaison reste nulle à l'arrondi près.
    expect(bound).toBeGreaterThan(0.05);
  });

  it("la période de Ganymède qui annule la combinaison reste dans l'arrondi publié", () => {
    const exact = exactGanymedePeriod(1.769, 3.551);
    expect(Math.abs(exact - 7.155)).toBeLessThan(0.0005 + 1e-9);
    expect(laplaceCombination(1.769, 3.551, exact)).toBeCloseTo(0, 9);
    expect(laplaceDriftDegPerDay(periodSet(published, 'exact'))).toBeCloseTo(
      0,
      9
    );
    expect(periodSet(published, 'published')[2]).toBe(7.155);
  });

  it('dans le jeu exact, φ reste à 180° pendant 10 000 jours et les trois lunes ne se rejoignent jamais', () => {
    const periods = periodSet(published, 'exact');
    let minSpread = 180;
    for (let day = 0; day <= 10_000; day += 0.37) {
      const l = longitudes(day, periods);
      expect(laplaceAngle(l)).toBeCloseTo(180, 5);
      minSpread = Math.min(minSpread, tripleSpreadDeg(l));
    }
    // La plus petite ouverture des trois ne tombe jamais à 0 : pas de conjonction triple.
    expect(minSpread).toBeGreaterThan(30);
  });

  it('dans le jeu publié, φ dérive au rythme de la combinaison : ce n’est pas une libration', () => {
    const periods = periodSet(published, 'published');
    const drift = laplaceDriftDegPerDay(periods);
    expect(drift).not.toBe(0);
    const l = longitudes(1000, periods);
    const expected = (180 + drift * 1000) % 360;
    expect(laplaceAngle(l)).toBeCloseTo(((expected % 360) + 360) % 360, 5);
  });

  it("à l'instant 0, Io et Europe sont en conjonction et φ vaut 180°", () => {
    const l = longitudes(0, published);
    expect(l[0]).toBe(l[1]);
    expect(laplaceAngle(l)).toBe(180);
  });
});
