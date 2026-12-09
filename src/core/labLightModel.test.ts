import { describe, expect, it } from 'vitest';
import {
  MOON_INCLINATION_DEG,
  MOON_MEAN_APOGEE_KM,
  MOON_MEAN_PERIGEE_KM,
  angularDiameterDeg,
  earthShadow,
  eclipseLimits,
  eclipseShare,
  geometry,
  illuminatedFraction,
  lunarEclipse,
  lunationsPerYear,
  moonLatitudeDeg,
  nodeElongationDeg,
  orbitLatitudeAtDeg,
  nodeWindowDeg,
  phaseAngleDeg,
  phaseName,
  solarEclipse,
  synodicMonthDays,
  type LightBodies,
  type LightState,
} from './labLightModel';

const BODIES: LightBodies = {
  sunRadiusKm: 695_700,
  earthRadiusKm: 6371,
  moonRadiusKm: 1737.4,
};
const MEAN: LightState = {
  elongationDeg: 0,
  argumentOfLatitudeDeg: 0,
  moonDistanceKm: 384_400,
  sunDistanceKm: 149_597_870.7,
  inclinationDeg: MOON_INCLINATION_DEG,
};
const at = (patch: Partial<LightState>): LightState => ({ ...MEAN, ...patch });
const RAD = Math.PI / 180;

/** Aire d'intersection de deux disques par INTÉGRATION NUMÉRIQUE (somme de cordes), sans la formule du module. */
function overlapByIntegration(r1: number, r2: number, d: number): number {
  const lo = Math.max(-r1, d - r2);
  const hi = Math.min(r1, d + r2);
  if (hi <= lo) return 0;
  const n = 40_000;
  const h = (hi - lo) / n;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const x = lo + (i + 0.5) * h;
    const c1 = Math.sqrt(Math.max(0, r1 * r1 - x * x));
    const c2 = Math.sqrt(Math.max(0, r2 * r2 - (x - d) * (x - d)));
    area += 2 * Math.min(c1, c2) * h;
  }
  return area;
}

describe('latitude et séparation', () => {
  it('la latitude suit sin β = sin i sin u', () => {
    expect(moonLatitudeDeg(0, 5.145)).toBeCloseTo(0, 10);
    expect(moonLatitudeDeg(180, 5.145)).toBeCloseTo(0, 10);
    expect(moonLatitudeDeg(90, 5.145)).toBeCloseTo(5.145, 10);
    expect(moonLatitudeDeg(270, 5.145)).toBeCloseTo(-5.145, 10);
    // Calculé à la main : sin 5,145° = 0,089676 ; la moitié = 0,044838 ; arcsin = 0,044853 rad = 2,5699°.
    expect(moonLatitudeDeg(30, 5.145)).toBeCloseTo(2.57, 2);
  });

  it("la séparation est la latitude à la syzygie et l'élongation dans l'écliptique", () => {
    expect(
      geometry(at({ argumentOfLatitudeDeg: 90 }), BODIES).separationDeg
    ).toBeCloseTo(5.145, 8);
    expect(
      geometry(at({ elongationDeg: 37 }), BODIES).separationDeg
    ).toBeCloseTo(37, 8);
    // Une élongation de 350° est une séparation de 10°, jamais de 350°.
    expect(
      geometry(at({ elongationDeg: 350 }), BODIES).separationDeg
    ).toBeCloseTo(10, 8);
  });
});

describe('phases', () => {
  it("l'angle de phase tient compte de la distance finie du Soleil (Meeus ch. 48)", () => {
    // ψ = 90° : tan i = R / Δ = 389,15 -> i = 89,8527° ; la Lune est un peu PLUS qu'à moitié éclairée.
    const i = phaseAngleDeg(90, 149_597_870.7, 384_400);
    expect(i).toBeCloseTo(89.8527, 3);
    expect(illuminatedFraction(i)).toBeCloseTo(0.5013, 4);
    expect(illuminatedFraction(phaseAngleDeg(0, 1.496e8, 384_400))).toBeCloseTo(
      0,
      10
    );
    expect(
      illuminatedFraction(phaseAngleDeg(180, 1.496e8, 384_400))
    ).toBeCloseTo(1, 10);
  });

  it('la fraction éclairée croît de la nouvelle à la pleine Lune', () => {
    let previous = -1;
    for (let e = 0; e <= 180; e += 15) {
      const k = geometry(at({ elongationDeg: e }), BODIES).illuminated;
      expect(k).toBeGreaterThan(previous);
      previous = k;
    }
  });

  it('nomme les huit phases et distingue croissante et décroissante', () => {
    const name = (e: number): string =>
      geometry(at({ elongationDeg: e }), BODIES).phase;
    expect(name(0)).toBe('new');
    expect(name(45)).toBe('waxingCrescent');
    expect(name(90)).toBe('firstQuarter');
    expect(name(135)).toBe('waxingGibbous');
    expect(name(180)).toBe('full');
    expect(name(225)).toBe('waningGibbous');
    expect(name(270)).toBe('lastQuarter');
    expect(name(315)).toBe('waningCrescent');
    expect(phaseName(90, 0.3)).toBe('waxingCrescent');
  });

  it("la phase n'est pas une occultation : la Lune à 5° du Soleil est presque nouvelle, sans éclipse", () => {
    const g = geometry(at({ argumentOfLatitudeDeg: 90 }), BODIES);
    expect(g.illuminated).toBeLessThan(0.01);
    expect(solarEclipse(g).kind).toBe('none');
  });
});

describe('diamètres apparents', () => {
  it('donne ceux du Soleil et de la Lune, et leur variation entre périgée et apogée', () => {
    expect(angularDiameterDeg(695_700, 149_597_870.7)).toBeCloseTo(0.5329, 3);
    expect(angularDiameterDeg(1737.4, 384_400)).toBeCloseTo(0.5179, 3);
    expect(angularDiameterDeg(1737.4, MOON_MEAN_PERIGEE_KM)).toBeCloseTo(
      0.548,
      3
    );
    expect(angularDiameterDeg(1737.4, MOON_MEAN_APOGEE_KM)).toBeCloseTo(
      0.491,
      3
    );
  });
});

describe('éclipse de Soleil', () => {
  it('à la distance moyenne la Lune est un peu plus petite que le Soleil : annulaire, obscuration (rapport)²', () => {
    const eclipse = solarEclipse(geometry(MEAN, BODIES));
    expect(eclipse.kind).toBe('annular');
    expect(eclipse.sizeRatio).toBeCloseTo(0.9719, 3);
    expect(eclipse.obscuration).toBeCloseTo(0.9446, 3);
    expect(eclipse.magnitude).toBeCloseTo(0.9719, 3);
  });

  it('au périgée elle est plus grande : totale, obscuration 1, magnitude au-dessus de 1', () => {
    const eclipse = solarEclipse(
      geometry(at({ moonDistanceKm: MOON_MEAN_PERIGEE_KM }), BODIES)
    );
    expect(eclipse.kind).toBe('total');
    expect(eclipse.obscuration).toBe(1);
    expect(eclipse.magnitude).toBeCloseTo(1.0283, 3);
  });

  it("l'obscuration d'une éclipse partielle égale l'aire de recouvrement intégrée à part", () => {
    for (const offset of [0.1, 0.25, 0.4, 0.5]) {
      const state = at({
        moonDistanceKm: MOON_MEAN_PERIGEE_KM,
        elongationDeg: offset,
      });
      const g = geometry(state, BODIES);
      const eclipse = solarEclipse(g);
      const wanted =
        overlapByIntegration(g.sunRadiusDeg, g.moonRadiusDeg, g.separationDeg) /
        (Math.PI * g.sunRadiusDeg ** 2);
      expect(eclipse.obscuration).toBeCloseTo(wanted, 3);
    }
    const partial = solarEclipse(
      geometry(at({ moonDistanceKm: 363_300, elongationDeg: 0.4 }), BODIES)
    );
    expect(partial.kind).toBe('partial');
    expect(partial.obscuration).toBeGreaterThan(0);
    expect(partial.obscuration).toBeLessThan(1);
  });

  it('la magnitude (diamètre) et l’obscuration (aire) ne se confondent pas', () => {
    const g = geometry(
      at({ moonDistanceKm: MOON_MEAN_PERIGEE_KM, elongationDeg: 0.114 }),
      BODIES
    );
    const eclipse = solarEclipse(g);
    expect(eclipse.kind).toBe('partial');
    // Une éclipse à magnitude 0,8 cache MOINS de 80 % de la surface du Soleil.
    expect(eclipse.magnitude).toBeCloseTo(0.8, 2);
    expect(eclipse.obscuration).toBeLessThan(eclipse.magnitude);
  });

  it("aucune éclipse quand la Lune est loin de l'écliptique, ou loin du Soleil", () => {
    expect(
      solarEclipse(geometry(at({ argumentOfLatitudeDeg: 90 }), BODIES)).kind
    ).toBe('none');
    expect(
      solarEclipse(geometry(at({ elongationDeg: 180 }), BODIES)).kind
    ).toBe('none');
  });

  it('la dernière séparation éclipsante est la somme des rayons apparents', () => {
    const g0 = geometry(at({ moonDistanceKm: 363_300 }), BODIES);
    const edge = g0.sunRadiusDeg + g0.moonRadiusDeg;
    const inside = solarEclipse(
      geometry(
        at({ moonDistanceKm: 363_300, elongationDeg: edge - 0.001 }),
        BODIES
      )
    );
    const outside = solarEclipse(
      geometry(
        at({ moonDistanceKm: 363_300, elongationDeg: edge + 0.001 }),
        BODIES
      )
    );
    expect(inside.kind).toBe('partial');
    expect(outside.kind).toBe('none');
  });
});

describe('ombre de la Terre et éclipse de Lune', () => {
  it("le rayon de l'ombre suit la formule de Danjon π_L + π☉ − s☉ à 10⁻³ ° près", () => {
    const shadow = earthShadow(MEAN, BODIES);
    const piMoon = Math.asin(6371 / 384_400) / RAD;
    const piSun = Math.asin(6371 / 149_597_870.7) / RAD;
    const sSun = Math.asin(695_700 / 149_597_870.7) / RAD;
    expect(shadow.umbraRadiusDeg).toBeCloseTo(piMoon + piSun - sSun, 3);
    expect(shadow.penumbraRadiusDeg).toBeCloseTo(piMoon + piSun + sSun, 3);
    // L'ombre à la distance de la Lune fait environ 2,6 diamètres lunaires.
    expect(
      shadow.umbraRadiusDeg / (angularDiameterDeg(1737.4, 384_400) / 2)
    ).toBeGreaterThan(2.5);
    expect(
      shadow.umbraRadiusDeg / (angularDiameterDeg(1737.4, 384_400) / 2)
    ).toBeLessThan(2.8);
  });

  it('une pleine Lune sur le nœud traverse le cœur de l’ombre : totale, magnitude près de 1,82', () => {
    const state = at({ elongationDeg: 180 });
    const eclipse = lunarEclipse(
      geometry(state, BODIES),
      earthShadow(state, BODIES)
    );
    expect(eclipse.kind).toBe('total');
    expect(eclipse.axisSeparationDeg).toBeCloseTo(0, 8);
    expect(eclipse.umbralCoverage).toBe(1);
    expect(eclipse.umbralMagnitude).toBeCloseTo(1.8235, 3);
  });

  it("la Lune passe de totale à partielle, pénombrale puis rien quand elle s'écarte de l'axe", () => {
    const kind = (axis: number): string => {
      const state = at({ elongationDeg: 180 - axis });
      return lunarEclipse(geometry(state, BODIES), earthShadow(state, BODIES))
        .kind;
    };
    expect(kind(0.2)).toBe('total');
    expect(kind(0.7)).toBe('partial');
    expect(kind(1.3)).toBe('penumbral');
    expect(kind(1.6)).toBe('none');
  });

  it("la part de la Lune dans l'ombre vaut l'aire de recouvrement intégrée à part", () => {
    const state = at({ elongationDeg: 180 - 0.8 });
    const g = geometry(state, BODIES);
    const shadow = earthShadow(state, BODIES);
    const eclipse = lunarEclipse(g, shadow);
    const wanted =
      overlapByIntegration(g.moonRadiusDeg, shadow.umbraRadiusDeg, 0.8) /
      (Math.PI * g.moonRadiusDeg ** 2);
    expect(eclipse.umbralCoverage).toBeCloseTo(wanted, 3);
    expect(eclipse.penumbralCoverage).toBeGreaterThanOrEqual(
      eclipse.umbralCoverage
    );
  });

  it('pas de lune éclipsée à la nouvelle Lune', () => {
    const state = at({ elongationDeg: 0 });
    expect(
      lunarEclipse(geometry(state, BODIES), earthShadow(state, BODIES)).kind
    ).toBe('none');
  });
});

describe('la rareté des éclipses : le décalage au nœud', () => {
  it('les limites de latitude sont les sommes des rayons apparents (et la parallaxe pour « quelque part sur Terre »)', () => {
    const limits = eclipseLimits(MEAN, BODIES);
    expect(limits.solarGeocentricDeg).toBeCloseTo(0.5254, 3);
    expect(limits.solarEarthDeg).toBeCloseTo(0.5254 + 0.9496 - 0.0024, 3);
    expect(limits.lunarPartialDeg).toBeCloseTo(0.6856 + 0.259, 3);
    expect(limits.lunarTotalDeg).toBeCloseTo(0.6856 - 0.259, 3);
    expect(limits.lunarPenumbralDeg).toBeGreaterThan(limits.lunarPartialDeg);
  });

  it('la fenêtre de part et d’autre du nœud et la part des syzygies, calculées à la main', () => {
    // sin(0,5254°) / sin(5,145°) = 0,0091697 / 0,089676 = 0,10225 ; asin = 0,10243 rad = 5,869°.
    expect(nodeWindowDeg(0.5254, 5.145)).toBeCloseTo(5.869, 1);
    expect(eclipseShare(0.5254, 5.145)).toBeCloseTo(0.0652, 3);
    // Avec la parallaxe : sin(1,4727°) / 0,089676 = 0,28661 ; asin = 0,29078 rad ; (2/π) = 0,1851.
    expect(eclipseShare(1.4727, 5.145)).toBeCloseTo(0.1851, 3);
  });

  it("une limite au-delà de l'inclinaison couvre toute l'orbite, une limite nulle aucune", () => {
    expect(nodeWindowDeg(6, 5.145)).toBe(90);
    expect(eclipseShare(6, 5.145)).toBeCloseTo(1, 10);
    expect(nodeWindowDeg(0, 5.145)).toBe(0);
    expect(eclipseShare(0, 5.145)).toBe(0);
  });

  it("l'ordre de grandeur annuel : de l'ordre de deux éclipses de Soleil par an", () => {
    const synodic = synodicMonthDays(27.3217, 365.256);
    expect(synodic).toBeCloseTo(29.5306, 2);
    const perYear =
      eclipseShare(1.4727, 5.145) * lunationsPerYear(365.256, synodic);
    expect(perYear).toBeGreaterThan(2);
    expect(perYear).toBeLessThan(2.6);
  });

  it('une inclinaison nulle donnerait une éclipse à CHAQUE syzygie (la raison de la rareté)', () => {
    const flat = eclipseShare(0.5254, 0.0001);
    expect(flat).toBeCloseTo(1, 6);
  });
});

describe("l'orbite inclinée vue par la tranche", () => {
  it('la latitude lue sur l’orbite redonne celle de l’état, pour tout couple (E, u)', () => {
    for (const e of [0, 40, 123, 180, 300])
      for (const u of [10, 75, 160, 215, 340]) {
        const node = nodeElongationDeg(e, u, 5.145);
        expect(orbitLatitudeAtDeg(e, node, 5.145)).toBeCloseTo(
          moonLatitudeDeg(u, 5.145),
          9
        );
      }
  });

  it("les nœuds sont dans l'écliptique et l'écart maximal est l'inclinaison, à 90° du nœud", () => {
    const node = nodeElongationDeg(30, 100, 5.145);
    expect(orbitLatitudeAtDeg(node, node, 5.145)).toBeCloseTo(0, 9);
    expect(orbitLatitudeAtDeg(node + 180, node, 5.145)).toBeCloseTo(0, 9);
    expect(orbitLatitudeAtDeg(node + 90, node, 5.145)).toBeCloseTo(5.145, 2);
  });
});
