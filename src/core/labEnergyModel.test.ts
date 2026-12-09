import { describe, expect, it } from 'vitest';
import { cardEn } from '../i18n/dict-card-en';
import { cardFr } from '../i18n/dict-card-fr';
import { cardEs } from '../i18n/dict-card-es';
import { cardPtBR } from '../i18n/dict-card-pt-BR';
import {
  EARTH_NASA,
  bondAlbedoForTemperature,
  SOLAR_IRRADIANCE_W_M2,
  STEFAN_BOLTZMANN,
  distanceForTemperatureAu,
  equilibriumTemperatureK,
  fluxWm2,
  fromLogSlider,
  inverseSquareRatio,
  planetEnergy,
  starScenario,
  toLogSlider,
  zoneEdgeTemperatures,
  type Radiative,
} from './labEnergyModel';

const uniform = (bondAlbedo: number, emissivity = 1): Radiative => ({
  bondAlbedo,
  redistribution: 'uniform',
  emissivity,
});

describe('flux et loi en inverse du carré', () => {
  it('le flux du Soleil à 1 UA est la constante nominale', () => {
    expect(fluxWm2(1, 1)).toBe(SOLAR_IRRADIANCE_W_M2);
    expect(fluxWm2(1, 1)).toBe(1361);
  });

  it('doubler la distance divise le flux par 4, la tripler par 9', () => {
    expect(inverseSquareRatio(2)).toBe(0.25);
    expect(inverseSquareRatio(3)).toBeCloseTo(1 / 9, 12);
    expect(fluxWm2(1, 2)).toBeCloseTo(340.25, 10);
    expect(fluxWm2(1, 3) * 9).toBeCloseTo(1361, 8);
  });

  it('le flux est proportionnel à la luminosité', () => {
    expect(fluxWm2(4, 1) / fluxWm2(1, 1)).toBe(4);
    expect(fluxWm2(0.001267, 0.0485)).toBeCloseTo(1361 * 0.5386, -1);
  });
});

describe("température d'équilibre", () => {
  it('reproduit la valeur de la NASA pour la Terre : 254,0 K avec A = 0,306 (et 255,1 K avec le 0,294 imprimé)', () => {
    // Calculé à part : (0,694 × 1361 / (4 × 5,670374e-8))^(1/4) = (4,16442e9)^(1/4) = 254,03 K.
    expect(equilibriumTemperatureK(1361, uniform(0.306))).toBeCloseTo(254.0, 0);
    // L'écart avec l'albédo imprimé sur la même fiche : 255,12 K. Le laboratoire dit les deux.
    expect(
      equilibriumTemperatureK(1361, uniform(EARTH_NASA.bondAlbedo))
    ).toBeCloseTo(255.1, 0);
  });

  it('les trois répartitions de la chaleur à 1 UA sans albédo : 278,3 / 331,0 / 393,6 K', () => {
    const at = (redistribution: Radiative['redistribution']): number =>
      equilibriumTemperatureK(1361, {
        bondAlbedo: 0,
        redistribution,
        emissivity: 1,
      });
    expect(at('uniform')).toBeCloseTo(278.3, 1);
    expect(at('dayside')).toBeCloseTo(331.0, 1);
    expect(at('substellar')).toBeCloseTo(393.6, 1);
    // Rapports exacts : 2^(1/4) et 4^(1/4) = √2.
    expect(at('substellar') / at('dayside')).toBeCloseTo(Math.pow(2, 0.25), 10);
    expect(at('substellar') / at('uniform')).toBeCloseTo(Math.SQRT2, 10);
  });

  it('un albédo de 1 ne laisse aucune chaleur, un albédo plus fort refroidit', () => {
    expect(equilibriumTemperatureK(1361, uniform(1))).toBe(0);
    expect(equilibriumTemperatureK(1361, uniform(0.6))).toBeLessThan(
      equilibriumTemperatureK(1361, uniform(0.3))
    );
  });

  it("une émissivité plus faible réchauffe : T ∝ ε^(−1/4), et le bilan d'énergie se referme", () => {
    const hot = equilibriumTemperatureK(1361, uniform(0.3, 0.5));
    const base = equilibriumTemperatureK(1361, uniform(0.3, 1));
    expect(hot / base).toBeCloseTo(Math.pow(2, 0.25), 10);
    // Puissance absorbée par la section = puissance émise par la sphère.
    const t = base;
    expect(4 * STEFAN_BOLTZMANN * t ** 4).toBeCloseTo(0.7 * 1361, 6);
  });

  it('refuse les domaines non physiques', () => {
    expect(equilibriumTemperatureK(1361, uniform(-0.1))).toBeNaN();
    expect(equilibriumTemperatureK(1361, uniform(1.1))).toBeNaN();
    expect(equilibriumTemperatureK(1361, uniform(0.3, 0))).toBeNaN();
    expect(equilibriumTemperatureK(-5, uniform(0.3))).toBeNaN();
  });

  it("l'inverse retrouve la distance : T à d puis d à T", () => {
    for (const au of [0.05, 0.4, 1, 5.2, 30]) {
      const radiative = uniform(0.25);
      const lum = 0.8;
      const t = equilibriumTemperatureK(fluxWm2(lum, au), radiative);
      expect(distanceForTemperatureAu(lum, t, radiative)).toBeCloseTo(au, 8);
    }
    expect(distanceForTemperatureAu(1, 273, uniform(1))).toBeNull();
    expect(distanceForTemperatureAu(1, 0, uniform(0.3))).toBeNull();
    expect(distanceForTemperatureAu(1, 278.3, uniform(0))).toBeCloseTo(1, 2);
  });
});

describe('étoiles et zone habitable (Kopparapu, importée de core/habitableZone)', () => {
  it('le Soleil : luminosité 1, zone conservatrice 0,95 à 1,67 UA, optimiste 0,75 à 1,77 UA', () => {
    const sun = starScenario(5772, 1)!;
    expect(sun.luminositySun).toBeCloseTo(1, 10);
    expect(sun.zoneStatus).toBe('ok');
    expect(sun.zone!.conservative.innerAu).toBeGreaterThan(0.94);
    expect(sun.zone!.conservative.innerAu).toBeLessThan(0.97);
    expect(sun.zone!.conservative.outerAu).toBeGreaterThan(1.65);
    expect(sun.zone!.conservative.outerAu).toBeLessThan(1.69);
    expect(sun.zone!.optimistic.innerAu).toBeGreaterThan(0.74);
    expect(sun.zone!.optimistic.innerAu).toBeLessThan(0.76);
    expect(sun.zone!.optimistic.outerAu).toBeGreaterThan(1.75);
    expect(sun.zone!.optimistic.outerAu).toBeLessThan(1.78);
  });

  it('hors du domaine de validité de Kopparapu (2600 à 7200 K) la zone est ABSENTE, avec sa raison', () => {
    const trappist = starScenario(2566, 0.119)!;
    expect(trappist.zone).toBeNull();
    expect(trappist.zoneStatus).toBe('outOfDomain');
    expect(trappist.luminositySun).not.toBeNull();
    expect(starScenario(7300, 1.5)!.zoneStatus).toBe('outOfDomain');
    expect(starScenario(2600, 0.1)!.zoneStatus).toBe('ok');
    expect(starScenario(7200, 1.6)!.zoneStatus).toBe('ok');
  });

  it("sans température ou sans rayon, l'étoile n'existe pas : aucune valeur n'est supposée", () => {
    expect(starScenario(null, 1)).toBeNull();
    expect(starScenario(5772, null)).toBeNull();
  });

  it('une planète à distance égale reçoit plus de flux d’une étoile plus lumineuse et la zone recule', () => {
    const cool = starScenario(3800, 0.5)!;
    const hot = starScenario(6500, 1.4)!;
    expect(hot.zone!.conservative.innerAu).toBeGreaterThan(
      cool.zone!.conservative.innerAu
    );
    expect(hot.luminositySun!).toBeGreaterThan(cool.luminositySun!);
  });

  it('Proxima b (0,0485 UA) tombe dans la zone conservatrice de Proxima, pas de TRAPPIST-1 (hors domaine)', () => {
    const proxima = starScenario(2900, 0.141)!;
    const b = planetEnergy(proxima, 0.04848, 0, uniform(0.3))!;
    expect(b.placement).toBe('conservative');
    const trappist = starScenario(2566, 0.119)!;
    expect(
      planetEnergy(trappist, 0.02925, 0.0051, uniform(0.3))!.placement
    ).toBeNull();
  });

  it("la température d'équilibre n'est pas la même aux bords de la zone, et diffère d'une étoile à l'autre", () => {
    const sun = zoneEdgeTemperatures(starScenario(5772, 1)!, uniform(0.3))!;
    expect(sun.optimisticInnerK).toBeGreaterThan(sun.conservativeInnerK);
    expect(sun.conservativeInnerK).toBeGreaterThan(sun.conservativeOuterK);
    expect(sun.conservativeOuterK).toBeGreaterThan(sun.optimisticOuterK);
    // Indépendant : au bord interne conservateur (0,95 UA), S = 1361 / 0,95² et T = ((0,7 S) / (4 σ))^(1/4).
    const d = starScenario(5772, 1)!.zone!.conservative.innerAu;
    const wanted = Math.pow(
      (0.7 * (1361 / (d * d))) / (4 * STEFAN_BOLTZMANN),
      0.25
    );
    expect(sun.conservativeInnerK).toBeCloseTo(wanted, 8);
    const proxima = zoneEdgeTemperatures(
      starScenario(2900, 0.141)!,
      uniform(0.3)
    )!;
    expect(
      Math.abs(proxima.conservativeInnerK - sun.conservativeInnerK)
    ).toBeGreaterThan(1);
    expect(
      zoneEdgeTemperatures(starScenario(2566, 0.119)!, uniform(0.3))
    ).toBeNull();
  });
});

describe("l'énergie d'une planète sur une orbite", () => {
  const sun = starScenario(5772, 1)!;

  it('une orbite circulaire : flux moyen = flux au demi-grand axe', () => {
    const earth = planetEnergy(sun, 1, 0, uniform(0.306))!;
    expect(earth.atAxisWm2).toBeCloseTo(1361, 6);
    expect(earth.atAxisEarth).toBeCloseTo(1, 12);
    expect(earth.meanWm2).toBeCloseTo(1361, 6);
    expect(earth.equilibriumK).toBeCloseTo(254.0, 0);
    expect(earth.placement).toBe('conservative');
  });

  it("une excentricité inconnue ne suppose jamais un cercle ; une excentricité nulle publiée n'est pas une inconnue", () => {
    const unknown = planetEnergy(sun, 1, null, uniform(0.3))!;
    expect(unknown.meanWm2).toBeNull();
    expect(unknown.periastronWm2).toBeNull();
    expect(unknown.atAxisWm2).toBeCloseTo(1361, 6);
    expect(planetEnergy(sun, 1, 0, uniform(0.3))!.meanWm2).toBeCloseTo(1361, 6);
  });

  it("l'excentricité augmente le flux moyen de 1 / √(1 − e²) et écarte périastre et apoastre", () => {
    const eccentric = planetEnergy(sun, 1, 0.6, uniform(0.3))!;
    expect(eccentric.meanWm2! / 1361).toBeCloseTo(1 / Math.sqrt(1 - 0.36), 10);
    expect(eccentric.periastronWm2! / eccentric.apoastronWm2!).toBeCloseTo(
      (1.6 / 0.4) ** 2,
      8
    );
  });

  it('Vénus : T_éq avec son albédo de Bond publié (≈ 0,77) est de l’ordre de 230 K, loin des 737 K mesurés', () => {
    // Le laboratoire ne publie PAS cet albédo (hors catalogue) : le test fixe seulement la physique.
    const venus = planetEnergy(sun, 0.72333199, 0.0068, uniform(0.77))!;
    expect(venus.equilibriumK).toBeGreaterThan(225);
    expect(venus.equilibriumK).toBeLessThan(235);
    expect(venus.placement).toBe('tooHot');
  });

  it('refuse une distance nulle ou négative', () => {
    expect(planetEnergy(sun, 0, 0, uniform(0.3))).toBeNull();
    expect(planetEnergy(sun, -1, 0, uniform(0.3))).toBeNull();
  });
});

describe('curseur logarithmique', () => {
  it("c'est une bijection entre [0, 1] et [min, max]", () => {
    expect(fromLogSlider(0, 0.01, 100)).toBeCloseTo(0.01, 12);
    expect(fromLogSlider(1, 0.01, 100)).toBeCloseTo(100, 8);
    expect(fromLogSlider(0.5, 0.01, 100)).toBeCloseTo(1, 10);
    for (const v of [0.02, 0.3, 1, 7, 55])
      expect(fromLogSlider(toLogSlider(v, 0.01, 100), 0.01, 100)).toBeCloseTo(
        v,
        9
      );
    expect(fromLogSlider(-3, 0.01, 100)).toBeCloseTo(0.01, 12);
    expect(fromLogSlider(9, 0.01, 100)).toBeCloseTo(100, 8);
  });
});

describe("l'albédo qui correspond à la température imprimée par la NASA", () => {
  it('254,0 K à 1361 W/m² correspond à un albédo de 0,306, pas aux 0,294 de la même fiche', () => {
    const a = bondAlbedoForTemperature(1361, EARTH_NASA.blackBodyK);
    expect(a).toBeCloseTo(0.306, 3);
    expect(Math.abs(a - EARTH_NASA.bondAlbedo)).toBeGreaterThan(0.01);
    // Aller-retour avec la température d'équilibre.
    expect(equilibriumTemperatureK(1361, uniform(a))).toBeCloseTo(254, 8);
  });
});

describe('la note « pas une température de surface » (GAL-UNIVERSE-EXPANSION-001)', () => {
  const dicts = { en: cardEn, fr: cardFr, es: cardEs, 'pt-BR': cardPtBR };

  it("n'écrit aucun nombre : l'équilibre de la Terre est calculé, la valeur mesurée est lue", () => {
    for (const [lang, dict] of Object.entries(dicts))
      for (const key of ['lab.e.assume2', 'lab.e.assume2b'] as const) {
        const text = dict[key].replace(/\{[a-zA-Z]+\}/g, '');
        expect(text, `${lang} ${key}`).not.toMatch(/\d/);
      }
    expect(cardEn['lab.e.assume2']).toContain('{teq}');
    expect(cardEn['lab.e.assume2']).toContain('{measured}');
    expect(cardEn['lab.e.assume2b']).not.toContain('{measured}');
  });

  it('le nombre que la vue y met est celui du modèle, à 3 chiffres (255 K, mesuré par le calcul et non recopié)', () => {
    const teq = equilibriumTemperatureK(SOLAR_IRRADIANCE_W_M2, {
      bondAlbedo: EARTH_NASA.bondAlbedo,
      redistribution: 'uniform',
      emissivity: 1,
    });
    expect(Number(teq.toPrecision(3))).toBe(255);
  });
});
