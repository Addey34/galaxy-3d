import { describe, expect, it } from 'vitest';
import { Body } from 'astronomy-engine';
import * as THREE from 'three';
import { EphemerisService } from '@/core/EphemerisService';
import { eclipticToScene, equatorialToScene } from '@/core/frames';
import { horizonsServiceFromDisk } from '@/core/horizonsTestFixture';
import { OrbitalElementsService } from '@/core/OrbitalElementsService';
import { jdTdbFromDate } from '@/core/timeScale';
import { BodyPositionResolver } from '@/core/BodyPositionResolver';
import { CELESTIAL_CONFIG } from './bodies';
import published from './publishedOrbits.json';
import snapshot from './factSources.snapshot.json';

/**
 * LES LUNES D'HAUMÉA SONT-ELLES OÙ ON LES A PUBLIÉES ? (2026-12-26). Horizons ne les sert pas : leur orbite vient de la table d'un
 * article (`scripts/generate-published-orbits.mjs`). Ici la position passe par le chemin livré (la fiche, le résolveur, la date
 * où la lumière est partie), vue de la Terre, et se compare aux lignes mêmes de la table, puis à un article qui ne la cite pas.
 */
const DEG = Math.PI / 180;
const AU_KM = 149_597_870.7;
const ephemeris = new EphemerisService();
const horizons = horizonsServiceFromDisk();
const resolver = new BodyPositionResolver(
  ephemeris,
  new OrbitalElementsService(),
  horizons,
  new Map([
    ['hiiaka', 'haumea'],
    ['namaka', 'haumea'],
    ['dysnomia', 'eris'],
    ['vanth', 'orcus'],
    ['weywot', 'quaoar'],
    ['mk2', 'makemake'],
    ['xiangliu', 'gonggong'],
    ['selam', 'dinkinesh'],
  ]),
  new Map()
);
const moons = CELESTIAL_CONFIG.bodies.haumea.satellites!;

/** Écart de la lune à Hauméa dans le ciel de la Terre, en secondes d'arc : vers l'est, vers le nord. */
function inTheSky(
  name: string,
  iso: string,
  primary = 'haumea',
  cfg = moons[name]!
): { x: number; y: number; km: number } {
  const seen = Date.parse(iso);
  const earth = ephemeris.getHeliocentricAU(Body.Earth, new Date(seen));
  let left = new Date(seen);
  let sight = new THREE.Vector3();
  for (let pass = 0; pass < 3; pass++) {
    sight = horizons.getHeliocentricAU(primary, left)!.clone().sub(earth);
    left = new Date(seen - sight.length() * 499_004.784);
  }
  const distance = sight.length();
  sight.normalize();
  const up = equatorialToScene(0, 0, 1);
  up.addScaledVector(sight, -up.dot(sight)).normalize();
  const east = up.clone().cross(sight).normalize();
  const moon = resolver.resolve(name, cfg, left)!;
  const arcsec = 3600 / DEG / distance;
  return {
    x: moon.dot(east) * arcsec,
    y: moon.dot(up) * arcsec,
    km: (distance * AU_KM) / (3600 / DEG),
  };
}

describe.each(['hiiaka', 'namaka'] as const)('%s', (name) => {
  const {
    elements,
    gap,
    published: rows,
    siderealPeriodDays,
  } = published.moons[name];

  it('porte dans sa fiche les éléments ajustés, au chiffre près', () => {
    const e = moons[name]!.relativeOrbitalElements!;
    expect({
      semiMajorAxisKm: Math.round(e.semiMajorAxisAU * AU_KM),
      eccentricity: e.eccentricity,
      inclinationDeg: Number((e.inclinationRad / DEG).toFixed(4)),
      ascendingNodeDeg: Number((e.ascendingNodeRad / DEG).toFixed(4)),
      argPericentreDeg: Number((e.argPerihelionRad / DEG).toFixed(4)),
      meanAnomalyDeg: Number((e.meanAnomalyAtEpochRad / DEG).toFixed(4)),
      epoch: e.epoch.toISOString(),
      periodDays: e.periodDays,
      poleLongitudeDeg: Number(
        (e.precession!.poleLongitudeRad / DEG).toFixed(4)
      ),
      poleLatitudeDeg: Number((e.precession!.poleLatitudeRad / DEG).toFixed(4)),
      nodeDegPerYear: Number((e.precession!.nodeRadPerYear / DEG).toFixed(4)),
      periapsisDegPerYear: Number(
        (e.precession!.periapsisRadPerYear / DEG).toFixed(4)
      ),
    }).toEqual(elements);
  });

  it('est à la place publiée, à l’écart annoncé près', () => {
    expect(rows.length).toBeGreaterThan(45);
    const gaps = rows.map(({ at, eastArcsec, northArcsec }) => {
      const { x, y, km } = inTheSky(name, at);
      return Math.hypot(x - eastArcsec, y - northArcsec) * km;
    });
    const mean = gaps.reduce((sum, value) => sum + value, 0) / gaps.length;
    expect(mean / gap.meanKm).toBeGreaterThan(0.6);
    expect(mean / gap.meanKm).toBeLessThan(1.5);
    expect(Math.max(...gaps)).toBeLessThanOrEqual(gap.maxKm);
  });

  it('annonce sur sa fiche l’écart mesuré, et sa fenêtre', () => {
    const { from, to, meanKm } = gap;
    expect(moons[name]!.publishedOrbit).toEqual({
      article: 'Proudfoot et al. 2024',
      from,
      to,
      meanKm,
    });
  });

  it('fait un tour complet dans la période de sa fiche', () => {
    const { epoch } = moons[name]!.relativeOrbitalElements!;
    const at = (turns: number): THREE.Vector3 =>
      resolver.resolve(
        name,
        moons[name]!,
        new Date(epoch.getTime() + turns * siderealPeriodDays * 86_400_000)
      )!;
    expect(moons[name]!.realData!.orbitPeriodDays).toBeCloseTo(
      siderealPeriodDays,
      2
    );
    expect(at(0).angleTo(at(1)) / DEG).toBeLessThan(0.2);
  });
});

it('Hi’iaka est où un autre article la met le 4 mai 2026', () => {
  const quote = snapshot.articles['ortiz-2026-haumea'].verifiedQuotes
    .join(' ')
    .match(/\(-0\.03", \+1\.02"\)/);
  expect(quote).not.toBeNull();
  const { x, y, km } = inTheSky('hiiaka', '2026-05-04T20:16:00Z');
  expect(Math.hypot(x + 0.03, y - 1.02) * km).toBeLessThan(1000);
});

/**
 * DYSNOMIE, VANTH, WEYWOT ET LA LUNE DE MAKÉMAKÉ : une ellipse fixe. Les deux premières suivent Horizons, qui ne les sert que de 2000 à 2030 ; la
 * troisième suit les positions observées, parce qu'Horizons s'en écarte ; la quatrième aussi, parce qu'il ne la sert pas.
 */
describe.each([
  ['dysnomia', 'eris', 'JPL Horizons'],
  ['vanth', 'orcus', 'JPL Horizons'],
  ['weywot', 'quaoar', 'Proudfoot et al. 2025'],
  ['mk2', 'makemake', 'Bamberger 2025'],
  ['xiangliu', 'gonggong', 'Kiss et al. 2019'],
] as const)('%s, autour de %s', (name, primary, article) => {
  const { elements, gap, siderealPeriodDays } = published.fixed[name];
  const cfg = CELESTIAL_CONFIG.bodies[primary]!.satellites![name]!;

  it('porte dans sa fiche les éléments ajustés, au chiffre près, et l’écart mesuré', () => {
    const e = cfg.relativeOrbitalElements!;
    const deg = (rad: number): number => Number((rad / DEG).toFixed(4));
    expect({
      semiMajorAxisKm: Math.round(e.semiMajorAxisAU * AU_KM),
      eccentricity: e.eccentricity,
      inclinationDeg: deg(e.inclinationRad),
      ascendingNodeDeg: deg(e.ascendingNodeRad),
      argPericentreDeg: deg(e.argPerihelionRad),
      meanAnomalyDeg: deg(e.meanAnomalyAtEpochRad),
      epoch: e.epoch.toISOString(),
      periodDays: e.periodDays,
    }).toEqual(elements);
    expect(e.precession).toBeUndefined();
    const { from, to, meanKm } = gap;
    expect(cfg.publishedOrbit).toEqual({ article, from, to, meanKm });
    // La période de la fiche vient d'un autre article que l'orbite : les deux se confirment, à un tour sur dix mille près.
    expect(
      Math.abs(cfg.realData!.orbitPeriodDays! / siderealPeriodDays - 1)
    ).toBeLessThan(1e-4);
  });
});

it.each([
  ['dysnomia', 'eris'],
  ['vanth', 'orcus'],
] as const)(
  '%s est où Horizons la met, à un kilomètre près',
  (name, primary) => {
    const cfg = CELESTIAL_CONFIG.bodies[primary]!.satellites![name]!;
    const rows = published.fixed[name].published;
    expect(rows.length).toBeGreaterThan(20);
    for (const { jdTdb, km } of rows) {
      const near = new Date((jdTdb - 2_440_587.5) * 86_400_000);
      const at = new Date(
        near.getTime() - (jdTdbFromDate(near) - jdTdb) * 86_400_000
      );
      const drawn = resolver.resolve(name, cfg, at)!.multiplyScalar(AU_KM);
      const [x, y, z] = km as [number, number, number];
      expect(
        drawn.distanceTo(eclipticToScene(x, y, z)),
        `${name} ${at.toISOString()}`
      ).toBeLessThan(1);
    }
  }
);

it('Weywot est où on l’a observée, là où l’orbite d’Horizons se trompe de bord', () => {
  const cfg = CELESTIAL_CONFIG.bodies.quaoar.satellites!.weywot!;
  const { gap, published: rows } = published.fixed.weywot;
  const gaps = rows.map(({ at, eastArcsec, northArcsec }) => {
    const { x, y, km } = inTheSky('weywot', at, 'quaoar', cfg);
    return Math.hypot(x - eastArcsec, y - northArcsec) * km;
  });
  expect(gaps).toHaveLength(18);
  const mean = gaps.reduce((sum, value) => sum + value, 0) / gaps.length;
  expect(Math.abs(mean - gap.meanKm)).toBeLessThan(2);
  expect(Math.max(...gaps)).toBeLessThan(gap.maxKm + 2);
  // La solution d'Horizons, mesurée par le même outil sur les mêmes positions : plus loin que Weywot ne l'est de Quaoar.
  expect(gap.horizonsMaxKm).toBeGreaterThan(cfg.realData!.distanceAU! * AU_KM);
});

describe('MK2, la lune de Makémaké', () => {
  const cfg = CELESTIAL_CONFIG.bodies.makemake.satellites!.mk2!;
  const {
    elements,
    errors,
    gap,
    mirror,
    published: rows,
  } = published.fixed.mk2;
  const meanGap = (
    relativeOrbitalElements: typeof cfg.relativeOrbitalElements
  ) => {
    const gaps = rows.map(({ at, eastKm, northKm }) => {
      const { x, y, km } = inTheSky('mk2', at, 'makemake', {
        ...cfg,
        relativeOrbitalElements,
      });
      return Math.hypot(x * km - eastKm, y * km - northKm);
    });
    return gaps.reduce((sum, value) => sum + value, 0) / gaps.length;
  };

  it('est où Hubble l’a vue, douze fois, à moins d’un pixel en moyenne', () => {
    expect(rows).toHaveLength(12);
    const mean = meanGap(cfg.relativeOrbitalElements);
    expect(Math.abs(mean - gap.meanKm)).toBeLessThan(5);
    // Un pixel de Hubble : 0,04 seconde d'arc, soit 1 500 km à cette distance.
    expect(mean).toBeLessThan(
      0.04 * inTheSky('mk2', rows[1]!.at, 'makemake', cfg).km
    );
  });

  it('a une orbite en miroir presque aussi bonne, et la fiche le dit', () => {
    const { elements: m, chiSquare } = mirror;
    expect(chiSquare).toBeLessThan(2 * gap.chiSquare);
    const mean = meanGap({
      ...cfg.relativeOrbitalElements!,
      semiMajorAxisAU: m.semiMajorAxisKm / AU_KM,
      inclinationRad: m.inclinationDeg * DEG,
      ascendingNodeRad: m.ascendingNodeDeg * DEG,
      meanAnomalyAtEpochRad: m.meanAnomalyDeg * DEG,
      periodDays: m.periodDays,
    });
    expect(mean).toBeLessThan(1.5 * gap.meanKm);
    // Elle tourne dans l'autre sens autour du Soleil : l'article dit la même ambiguïté.
    expect(elements.inclinationDeg).toBeLessThan(90);
    expect(m.inclinationDeg).toBeGreaterThan(90);
    const { en, fr } = cfg.realData!.description!;
    expect(en).toContain('mirror image');
    expect(fr).toContain('en miroir');
    expect(
      snapshot.articles['bamberger-2025-mk2'].verifiedQuotes.join(' ')
    ).toContain('is ambiguous');
  });

  it('donne à Makémaké la densité que l’équipe de la découverte annonçait en 2018, sans la citer dans le calcul', () => {
    const { radiusKm } = CELESTIAL_CONFIG.bodies.makemake.realData!;
    const seconds = elements.periodDays * 86_400;
    const gm =
      (4 * Math.PI ** 2 * elements.semiMajorAxisKm ** 3) / seconds ** 2;
    const massKg = gm / 6.6743e-20;
    const density =
      massKg / (((4 / 3) * Math.PI * (radiusKm! * 1e5) ** 3) / 1e3);
    expect(density).toBeCloseTo(2.1, 1);
    expect(massKg / 1e21).toBeCloseTo(3.2, 0);
  });

  it('n’a plus aujourd’hui qu’une place à un vingtième de tour près, comme la fiche le dit', () => {
    const days =
      (Date.parse('2026-12-26') - Date.parse(elements.epoch)) / 86_400_000;
    const drift = ((days * 360) / elements.periodDays ** 2) * errors.periodDays;
    const turns = Math.hypot(drift, errors.phaseDeg) / 360;
    expect(1 / turns).toBeGreaterThan(17);
    expect(1 / turns).toBeLessThan(24);
    expect(cfg.realData!.description!.fr).toContain('un vingtième de tour');
    // 7,80 magnitudes de moins que Makémaké.
    expect(10 ** (0.4 * 7.8)).toBeCloseTo(1318, 0);
  });
});

describe('Xiangliu, la lune de Gonggong', () => {
  const cfg = CELESTIAL_CONFIG.bodies.gonggong.satellites!.xiangliu!;
  const {
    elements,
    errors,
    gap,
    mirror,
    published: rows,
  } = published.fixed.xiangliu;
  type Elements = typeof elements;
  const withElements = (m: Elements): typeof cfg => ({
    ...cfg,
    relativeOrbitalElements: {
      ...cfg.relativeOrbitalElements!,
      semiMajorAxisAU: m.semiMajorAxisKm / AU_KM,
      eccentricity: m.eccentricity,
      inclinationRad: m.inclinationDeg * DEG,
      ascendingNodeRad: m.ascendingNodeDeg * DEG,
      argPerihelionRad: m.argPericentreDeg * DEG,
      meanAnomalyAtEpochRad: m.meanAnomalyDeg * DEG,
      periodDays: m.periodDays,
    },
  });
  /** L'écart moyen, et le khi-deux avec les incertitudes que l'article publie. */
  const against = (moon: typeof cfg) => {
    let [km, chiSquare] = [0, 0];
    for (const { at, eastArcsec, northArcsec, sigmaArcsec } of rows) {
      const seen = inTheSky('xiangliu', at, 'gonggong', moon);
      const [dx, dy] = [seen.x - eastArcsec, seen.y - northArcsec];
      km += (Math.hypot(dx, dy) * seen.km) / rows.length;
      chiSquare += (dx / sigmaArcsec[0]!) ** 2 + (dy / sigmaArcsec[1]!) ** 2;
    }
    return { km, chiSquare };
  };

  it('est où Hubble l’a vue, six fois, dans l’incertitude publiée', () => {
    expect(rows).toHaveLength(6);
    const { km, chiSquare } = against(cfg);
    expect(Math.abs(km - gap.meanKm)).toBeLessThan(5);
    // Douze mesures, sept inconnues : cinq de marge.
    expect(chiSquare).toBeLessThan(6);
  });

  it('retombe, par ses deux orbites, sur les deux que l’article publie', () => {
    // Table 2 : pôle écliptique, demi-grand axe et période, avec leurs incertitudes. Jamais lus par l'ajustement comme des mesures.
    for (const [m, lon, lat, a, e, days] of [
      [elements, 0.098, -32.101, 24274, 0.2828, 25.22385],
      [mirror.elements, 305.972, 26.447, 24021, 0.2908, 25.22073],
    ] as const) {
      const turn = (m.ascendingNodeDeg - 90 - lon + 540) % 360;
      expect(Math.abs(turn - 180)).toBeLessThan(1.5);
      expect(Math.abs(90 - m.inclinationDeg - lat)).toBeLessThan(1);
      expect(Math.abs(m.semiMajorAxisKm - a)).toBeLessThan(200);
      expect(Math.abs(m.eccentricity - e)).toBeLessThan(0.01);
      expect(Math.abs(m.periodDays - days)).toBeLessThan(0.001);
    }
  });

  it('peut être ailleurs si l’autre orbite est la vraie, et la fiche dit à quelle distance', () => {
    const other = withElements(mirror.elements);
    expect(against(other).chiSquare).toBeLessThan(10);
    expect(against(other).chiSquare).toBeGreaterThan(gap.chiSquare);
    const turn = Array.from({ length: 50 }, (_, k) => {
      const at = new Date(Date.parse('2026-12-26') + k * 0.5 * 86_400_000);
      const place = (moon: typeof cfg) =>
        resolver.resolve('xiangliu', moon, at)!.clone();
      return place(cfg).distanceTo(place(other)) * AU_KM;
    });
    // Un tour entier : l'écart va d'un millier de kilomètres au plus grand, celui que la fiche donne.
    expect(Math.min(...turn)).toBeLessThan(3_000);
    expect(Math.abs(Math.max(...turn) - 32_000)).toBeLessThan(1_000);
    const { fr, en } = cfg.realData!.description!;
    expect(fr).toContain('jusqu’à 32 000 km');
    expect(en).toContain('up to 32,000 km');
  });

  it('passe aux distances de Gonggong que la fiche annonce, et sa place le long de l’orbite est sûre à deux degrés près', () => {
    const { semiMajorAxisKm: a, eccentricity: e, periodDays } = elements;
    expect(Math.abs(a * (1 - e) - 17_000)).toBeLessThan(500);
    expect(Math.abs(a * (1 + e) - 31_000)).toBeLessThan(500);
    const days =
      (Date.parse('2026-12-26') - Date.parse(elements.epoch)) / 86_400_000;
    const drift = ((days * 360) / periodDays ** 2) * errors.periodDays;
    expect(Math.hypot(drift, errors.phaseDeg)).toBeLessThan(2);
  });
});

/**
 * SELAM, LA LUNE DE DINKINESH (2026-12-26) : aucune position publiée. Sa place vient de l'heure de ses éclipses ; elle est confrontée
 * ici à ce qui n'a pas servi à la calculer, les photos de Lucy, avec la trajectoire de la sonde que donne Horizons.
 */
describe('Selam, la lune de Dinkinesh', () => {
  const dinkinesh = CELESTIAL_CONFIG.bodies.dinkinesh;
  const cfg = dinkinesh.satellites!.selam!;
  const { elements, gap, errors } = published.fixed.selam;
  const at = (iso: string): Date => new Date(iso);
  const moon = (date: Date): THREE.Vector3 =>
    resolver.resolve('selam', cfg, date)!.clone().multiplyScalar(AU_KM);
  const primary = (date: Date): THREE.Vector3 =>
    horizons.getHeliocentricAU('dinkinesh', date)!.clone();
  const angle = (a: THREE.Vector3, b: THREE.Vector3): number =>
    a.angleTo(b) / DEG;

  it('porte dans sa fiche l’orbite calculée, au chiffre près', () => {
    const e = cfg.relativeOrbitalElements!;
    const deg = (rad: number): number => Number((rad / DEG).toFixed(4));
    expect({
      semiMajorAxisKm: Number((e.semiMajorAxisAU * AU_KM).toFixed(6)),
      eccentricity: e.eccentricity,
      inclinationDeg: deg(e.inclinationRad),
      ascendingNodeDeg: deg(e.ascendingNodeRad),
      argPericentreDeg: deg(e.argPerihelionRad),
      meanAnomalyDeg: deg(e.meanAnomalyAtEpochRad),
      epoch: e.epoch.toISOString(),
      periodDays: e.periodDays,
    }).toEqual(elements);
    const { from, to, meanKm } = gap;
    expect(cfg.publishedOrbit).toEqual({
      article: 'Levison et al. 2024',
      from,
      to,
      meanKm,
      eclipses: true,
    });
  });

  it('passe devant le Soleil à l’heure de la figure 2, et derrière une demi-période plus tard', () => {
    const front = at(elements.epoch);
    const back = new Date(
      front.getTime() + (elements.periodDays / 2) * 86_400_000
    );
    expect(angle(moon(front), primary(front).negate())).toBeLessThan(1);
    expect(angle(moon(back), primary(back))).toBeLessThan(1);
    // Les heures où Lucy a vu l'éclat du couple baisser (figure 1 étendue) : toutes pendant une éclipse, dont la demi-durée est au plus
    // de 1,3 heure, le temps de parcourir le rayon de Dinkinesh et la moitié de Selam.
    const speed = (2 * Math.PI * elements.semiMajorAxisKm) / 52.67;
    const half = (dinkinesh.realData!.radiusKm! + 0.11) / speed;
    expect(half).toBeCloseTo(1.3, 1);
    for (const hour of [13, 14, 40, 41, 66, 67]) {
      const seen = Date.parse('2023-11-02T00:00:00Z') + hour * 3_600_000;
      const turns =
        (seen - front.getTime()) / (elements.periodDays * 43_200_000);
      const late = Math.abs(turns - Math.round(turns)) * (52.67 / 2);
      expect(late, `${hour} h`).toBeLessThan(half);
    }
  });

  it('est là où Lucy l’a photographiée', () => {
    const photo = (iso: string) => {
      const date = at(iso);
      const look = primary(date)
        .sub(horizons.getHeliocentricAU('lucy', date)!)
        .normalize();
      const right = look
        .clone()
        .cross(new THREE.Vector3(0, 1, 0))
        .normalize();
      const to = moon(date);
      const depth = to.dot(look);
      return {
        depth,
        right: to.dot(right),
        apart: Math.sqrt(to.lengthSq() - depth ** 2),
        fromSight: angle(to, look),
      };
    };
    // Figure 1d, 2,4 s avant le plus près : Selam dépasse, à droite, de derrière Dinkinesh, son centre à 0,39 km.
    const behind = photo('2023-11-01T16:54:40Z');
    expect(behind.depth).toBeGreaterThan(3);
    expect(behind.right).toBeGreaterThan(0);
    expect(Math.abs(behind.apart - 0.39)).toBeLessThan(0.15);
    // Figures 1l et 1m, 5,46 minutes après : les deux lobes de côté, à 3,05 km de Dinkinesh, à droite.
    const aside = photo('2023-11-01T17:00:10Z');
    expect(aside.right).toBeGreaterThan(0);
    expect(Math.abs(aside.apart - 3.05)).toBeLessThan(0.05);
    expect(Math.abs(aside.fromSight - 90)).toBeLessThan(12);
  });

  it('tourne à l’envers, comme Dinkinesh, avec la masse que l’article en tire', () => {
    expect(elements.inclinationDeg).toBeGreaterThan(170);
    expect(dinkinesh.realData!.axialTilt! / DEG).toBeGreaterThan(170);
    const seconds = elements.periodDays * 86_400;
    const gm =
      (4 * Math.PI ** 2 * (elements.semiMajorAxisKm * 1e3) ** 3) / seconds ** 2;
    expect(gm).toBeCloseTo(33, 0);
    const together = dinkinesh.realData!.massKg! + cfg.realData!.massKg!;
    expect(gm / 6.6743e-11 / together).toBeCloseTo(1, 2);
  });

  it('perd sa place d’un huitième de tour par an, comme la fiche le dit', () => {
    const perYear =
      ((365.25 / elements.periodDays) * errors.periodDays) /
      elements.periodDays;
    expect(1 / perYear).toBeCloseTo(8, 0);
    const today =
      (perYear * (Date.parse('2026-12-26') - Date.parse(elements.epoch))) /
      (365.25 * 86_400_000);
    // Près d'un demi-tour dans chaque sens : autant dire n'importe où.
    expect(today).toBeGreaterThan(0.35);
  });
});
