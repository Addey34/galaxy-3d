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
import { PUBLISHED_ROTATIONS } from './datedRotation';
import published from './publishedOrbits.json';
import snapshot from './factSources.snapshot.json';
import { cardFr } from '@/i18n/dict-card-fr';
import galileoTour from '@/registry/tours/galileo-jupiter.json';
import moonSightings from '../../scripts/moon-sightings.json';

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
    ['queta', 'eurybates'],
    ['dactyl', 'ida'],
    ['remus', 'sylvia'],
    ['romulus', 'sylvia'],
    ['cleoselene', 'kleopatra'],
    ['alexhelios', 'kleopatra'],
    ['petit-prince', 'eugenia'],
    ['skamandrios', 'hektor'],
    ['actaea', 'salacia'],
    ['ilmare', 'varda'],
    ['peneius', 'daphne'],
    ['huya-moon', 'huya'],
    ['goe-hu', 'gkunhomdima'],
    ['linus', 'kalliope'],
    ['camilla-s1', 'camilla'],
    ['camilla-s2', 'camilla'],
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
  ['queta', 'eurybates', 'Brown et al. 2021'],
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
  ['actaea', 'salacia'],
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
 * QUETA, LA LUNE D'EURYBATE (2026-12-29) : neuf positions de Hubble. La table de l'article a perdu trois signes moins ; ce qui le
 * prouve est la colonne d'écarts qu'elle imprime à côté, et que l'orbite ajustée doit retrouver ligne par ligne.
 */
describe('Queta, la lune d’Eurybate', () => {
  const cfg = CELESTIAL_CONFIG.bodies.eurybates.satellites!.queta!;
  const { elements, errors, gap, published: rows } = published.fixed.queta;
  /** L'écart de chaque position à l'orbite, en incertitudes de l'article, et en kilomètres. */
  const against = (southUp: readonly number[] = []) =>
    rows.map(({ at, eastArcsec, northArcsec, sigmaArcsec, xi }, i) => {
      const seen = inTheSky('queta', at, 'eurybates', cfg);
      const north = southUp.includes(i) ? -northArcsec : northArcsec;
      const off = Math.hypot(seen.x - eastArcsec, seen.y - north);
      return { km: off * seen.km, sigmas: off / sigmaArcsec, xi };
    });

  it('est où Hubble l’a vue, neuf fois, à l’écart annoncé près', () => {
    expect(rows).toHaveLength(9);
    const seen = against();
    const mean = seen.reduce((sum, { km }) => sum + km, 0) / rows.length;
    expect(Math.abs(mean - gap.meanKm)).toBeLessThan(3);
    // Dix-huit mesures, sept inconnues : onze de marge.
    const chiSquare = seen.reduce((sum, { sigmas }) => sum + sigmas ** 2, 0);
    expect(chiSquare).toBeLessThan(20);
  });

  it('retrouve la colonne d’écarts que l’article imprime, ce que la table telle qu’imprimée ne fait pas', () => {
    for (const { sigmas, xi } of against())
      expect(Math.abs(sigmas - xi)).toBeLessThan(0.25);
    // Les trois déclinaisons négatives, rendues à la valeur imprimée : des dizaines d'incertitudes d'écart.
    const south = rows.flatMap((row, i) => (row.northArcsec < 0 ? [i] : []));
    expect(south.slice(0, 3)).toEqual([0, 1, 2]);
    for (const i of [0, 1, 2])
      expect(against([i])[i]!.sigmas).toBeGreaterThan(5);
  });

  it('retombe sur l’orbite que l’article publie', () => {
    // Table 3, avec ses incertitudes. L'ajustement ne la lit pas.
    for (const [ours, theirs, sigma] of [
      [elements.semiMajorAxisKm, 2350, 11],
      [elements.periodDays, 82.46, 0.06],
      [elements.eccentricity, 0.125, 0.009],
      [elements.inclinationDeg, 155, 0.2],
      [elements.ascendingNodeDeg, 207, 1],
    ] as const)
      expect(Math.abs(ours - theirs)).toBeLessThan(sigma);
  });

  it('est à la place que lui donne la mission, à la marge annoncée près, jusqu’au survol', () => {
    // `lcy_260916_280705_queta_v4.bsp`, écliptique J2000, en kilomètres. Rien ici n'a servi à l'ajustement.
    for (const [day, x, y, z] of [
      ['2026-10-01', 1763, -1610, -1086],
      ['2026-12-29', 841, -2123, -1074],
      ['2027-04-15', -1975, 62, 502],
      ['2027-08-11', 2542, 525, -397],
      ['2027-12-01', -345, -2194, -817],
      ['2028-06-01', -1951, 193, 550],
    ] as const) {
      const at = new Date(`${day}T00:00:00Z`);
      // Écliptique vers la scène : le pôle nord est +Y, et Y écliptique devient −Z.
      const mission = new THREE.Vector3(x, z, -y);
      const ours = resolver.resolve('queta', cfg, at)!.clone();
      expect(ours.multiplyScalar(AU_KM).distanceTo(mission), day).toBeLessThan(
        300
      );
    }
    const days =
      (Date.parse('2026-12-29') - Date.parse(elements.epoch)) / 86_400_000;
    const drift = ((days * 360) / elements.periodDays ** 2) * errors.periodDays;
    const margin =
      Math.hypot(drift, errors.phaseDeg) * DEG * elements.semiMajorAxisKm;
    expect(Math.abs(margin - 300)).toBeLessThan(25);
    const { fr, en } = cfg.realData!.description!;
    expect(fr).toContain('à environ 300 km près');
    expect(en).toContain('within about 300 km');
  });

  it('donne la masse d’Eurybate que sa fiche affiche', () => {
    // Troisième loi de Kepler, sur la distance et la période ajustées ici ; G : CODATA 2018.
    const meters = elements.semiMajorAxisKm * 1000;
    const seconds = elements.periodDays * 86_400;
    const mass = (4 * Math.PI ** 2 * meters ** 3) / (6.6743e-11 * seconds ** 2);
    const shown = CELESTIAL_CONFIG.bodies.eurybates.realData!.massKg!;
    expect(Math.abs(mass / shown - 1)).toBeLessThan(0.02);
  });
});

/**
 * DACTYLE, LA LUNE D'IDA (2026-12-29) : mesurée ici, sur trente-deux photos de Galileo (`scripts/spice-pose/moon.py`). La scène doit la
 * mettre sur chaque ligne de visée, et la confrontation à ce que les astronomes avaient publié ne sert à aucun calcul.
 */
describe('Dactyle, la lune d’Ida', () => {
  const cfg = CELESTIAL_CONFIG.bodies.ida.satellites!.dactyl!;
  const { sightings, atEpoch, elements, gmKm3S2 } = moonSightings.dactyl;
  const place = (at: string): THREE.Vector3 =>
    resolver
      .resolve('dactyl', cfg, new Date(at))!
      .clone()
      .multiplyScalar(AU_KM);

  it('porte dans sa fiche l’orbite mesurée, et le nombre de photos', () => {
    const e = cfg.relativeOrbitalElements!;
    expect(e.semiMajorAxisAU * AU_KM).toBeCloseTo(elements.semiMajorAxisKm, 3);
    expect(e.eccentricity).toBe(elements.eccentricity);
    expect(e.periodDays).toBe(elements.periodDays);
    for (const [ours, deg] of [
      [e.inclinationRad, elements.inclinationDeg],
      [e.ascendingNodeRad, elements.ascendingNodeDeg],
      [e.argPerihelionRad, elements.argPericentreDeg],
      [e.meanAnomalyAtEpochRad, elements.meanAnomalyDeg],
    ] as const)
      expect(ours / DEG).toBeCloseTo(deg, 6);
    expect(cfg.publishedOrbit).toEqual({
      article: 'Galileo',
      from: '1993-08-28',
      to: '1993-08-28',
      meanKm: atEpoch.sigmaKm,
      photos: sightings.length,
    });
    expect(published.fixed.dactyl.elements).toEqual(elements);
  });

  it('est sur la ligne de visée de chaque photo, à une fraction de kilomètre', () => {
    expect(sightings).toHaveLength(32);
    for (const { at, probeKm, toward } of sightings) {
      const probe = equatorialToScene(...(probeKm as [number, number, number]));
      const sight = equatorialToScene(...(toward as [number, number, number]));
      const left = new Date(
        Date.parse(at) - (probe.length() / 299_792.458) * 1000
      );
      const miss = place(left.toISOString()).sub(probe).cross(sight).length();
      // Le pixel vaut 1,4 km sur la plus lointaine, 0,1 km sur la plus proche.
      expect(miss, at).toBeLessThan(0.4 + 0.5 * (probe.length() / 98_493));
    }
  });

  it('retombe sur ce que Belton et al. (1996) publient : 85 km, environ 6 m/s, dans le sens où Ida tourne', () => {
    const [before, after] = [
      place('1993-08-28T16:37:00Z'),
      place('1993-08-28T16:39:00Z'),
    ];
    const at = place('1993-08-28T16:38:00Z');
    expect(at.length()).toBeCloseTo(atEpoch.distanceKm, 0);
    expect(Math.abs(at.length() - 85)).toBeLessThan(3);
    const speed = (after.clone().sub(before).length() / 120) * 1000;
    expect(Math.abs(speed - 6)).toBeLessThan(1.5);
    const { fr } = cfg.realData!.description!;
    expect(fr).toContain(`${Math.round(at.length())} km du centre d’Ida`);
    expect(fr).toContain(`environ ${Math.round(speed)} m/s`);
    // Le pôle de l'orbite contre l'axe de rotation publié d'Ida : neuf degrés, le même sens.
    const spin = ephemeris.getPublishedPole(
      PUBLISHED_ROTATIONS.get('ida')!,
      new Date('1993-08-28T16:38:00Z')
    );
    // La carte d'Ida met le nord à l'opposé de son moment cinétique (`mapFrameOf`).
    const tilt = before.cross(after).normalize().angleTo(spin.negate()) / DEG;
    expect(Math.abs(tilt - atEpoch.tiltToSpinDeg)).toBeLessThan(0.5);
  });

  it('tourne autour de la masse qu’affiche la fiche d’Ida', () => {
    const seconds = elements.periodDays * 86_400;
    const gm =
      (4 * Math.PI ** 2 * elements.semiMajorAxisKm ** 3) / seconds ** 2;
    expect(gm / gmKm3S2).toBeCloseTo(1, 3);
    const mass = CELESTIAL_CONFIG.bodies.ida.realData!.massKg!;
    expect((mass * 6.6743e-20) / gmKm3S2).toBeCloseTo(1, 3);
  });

  it('est à la distance que dit la visite de Galileo, à l’heure de cette étape', () => {
    // L'étape est à l'instant de la photo la plus proche.
    const { at } = moonSightings.dactyl.closeUp;
    expect(JSON.stringify(galileoTour)).toContain(`"$date":"${at}"`);
    const km = place(at).length();
    expect(Math.abs((km % 1) - 0.5)).toBeGreaterThan(0.001);
    const text = JSON.stringify(galileoTour);
    expect(text).toContain(`Dactyle, à ${Math.round(km)} km du centre d’Ida`);
  });

  it('est vue par la visite depuis le côté d’où Galileo la voyait', () => {
    const last = sightings.at(-1)!;
    const at = new Date(last.at);
    const probe = horizons
      .getHeliocentricAU('galileo', at)!
      .clone()
      .sub(horizons.getHeliocentricAU('ida', at)!);
    const measured = equatorialToScene(
      ...(last.probeKm as [number, number, number])
    );
    // L'écart entre les deux trajectoires, ramené aux 3 900 km de la photo : quelques degrés au plus sur la direction.
    const gapKm = probe.multiplyScalar(AU_KM).distanceTo(measured);
    expect(gapKm).toBeGreaterThan(0);
    expect(Math.atan(gapKm / 3_900) / DEG).toBeLessThan(4);
  });

  it('dit que cette orientation est supposée, tant que la photo ne la prouve pas', () => {
    // Plus d'une orientation tirée au hasard sur vingt ressemble davantage à la photo la plus proche.
    expect(moonSightings.dactyl.closeUp.randomBetterPercent).toBeGreaterThan(5);
    expect(cardFr['bi.shapeOrigin.closeUp']).toContain('C’est une supposition');
    expect(JSON.stringify(galileoTour)).toContain('est une supposition');
  });

  it('pointe son grand axe vers Ida le jour des photos', () => {
    const at = new Date(elements.epoch);
    const long = ephemeris.getPublishedMeridian(
      PUBLISHED_ROTATIONS.get('dactyl')!,
      at
    );
    const toIda = place(elements.epoch).negate().normalize();
    expect(long.angleTo(toIda) / DEG).toBeLessThan(1);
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

/**
 * LES LUNES DES ASTÉROÏDES CÉLÈBRES ET CELLE DE VARDA (2026-12-29) : l'orbite d'un article, relue ici contre chaque position observée
 * qu'il publie, par le chemin livré.
 */
describe.each([
  ['remus', 'sylvia', 25, 'Berthier et al. 2014'],
  ['romulus', 'sylvia', 67, 'Berthier et al. 2014'],
  ['cleoselene', 'kleopatra', 6, 'Brož et al. 2022'],
  ['alexhelios', 'kleopatra', 9, 'Brož et al. 2022'],
  ['petit-prince', 'eugenia', 34, 'Marchis et al. 2010'],
  ['skamandrios', 'hektor', 13, 'Marchis et al. 2014'],
  ['ilmare', 'varda', 15, 'Proudfoot et al. 2026'],
  ['peneius', 'daphne', 30, 'Carry et al. 2019'],
  ['huya-moon', 'huya', 8, 'Rommel et al. 2025'],
  ['goe-hu', 'gkunhomdima', 7, 'Grundy et al. 2019'],
  ['linus', 'kalliope', 46, 'Marchis et al. 2008'],
  ['camilla-s1', 'camilla', 80, 'Pajuelo et al. 2018'],
  ['camilla-s2', 'camilla', 11, 'Pajuelo et al. 2018'],
] as const)('%s, la lune de %s', (name, primary, count, article) => {
  const { elements, gap, published: rows } = published.fixed[name];
  const cfg = CELESTIAL_CONFIG.bodies[primary]!.satellites![name]!;

  it('porte dans sa fiche les éléments écrits par le générateur, et l’écart mesuré', () => {
    const e = cfg.relativeOrbitalElements!;
    const deg = (rad: number): number => Number((rad / DEG).toFixed(4));
    const turning = e.precession;
    expect({
      semiMajorAxisKm: Number((e.semiMajorAxisAU * AU_KM).toFixed(1)),
      eccentricity: e.eccentricity,
      inclinationDeg: deg(e.inclinationRad),
      ascendingNodeDeg: deg(e.ascendingNodeRad),
      argPericentreDeg: deg(e.argPerihelionRad),
      meanAnomalyDeg: deg(e.meanAnomalyAtEpochRad),
      epoch: e.epoch.toISOString(),
      periodDays: e.periodDays,
      ...(turning
        ? {
            poleLongitudeDeg: deg(turning.poleLongitudeRad),
            poleLatitudeDeg: deg(turning.poleLatitudeRad),
            nodeDegPerYear: deg(turning.nodeRadPerYear),
            periapsisDegPerYear: deg(turning.periapsisRadPerYear),
          }
        : {}),
    }).toEqual(elements);
    const { from, to, meanKm } = gap;
    expect(cfg.publishedOrbit).toEqual({ article, from, to, meanKm });
  });

  it('est où on l’a vue, à l’écart annoncé près', () => {
    expect(rows).toHaveLength(count);
    const off = rows.map(({ at, eastArcsec, northArcsec }) => {
      const seen = inTheSky(name, at, primary, cfg);
      return Math.hypot(seen.x - eastArcsec, seen.y - northArcsec) * seen.km;
    });
    const mean = off.reduce((sum, km) => sum + km, 0) / off.length;
    expect(Math.abs(mean - gap.meanKm)).toBeLessThan(2 + gap.meanKm * 0.05);
    // Une orbite lue de travers mettrait la lune n'importe où : ici elle reste à moins d'un dixième de sa distance.
    expect(mean).toBeLessThan(elements.semiMajorAxisKm * 0.1);
  });
});

it('Skamandrios tourne à la distance que donnent la masse et la période de son article, pas à celle qu’il imprime', () => {
  const { elements } = published.fixed.skamandrios;
  const mass = CELESTIAL_CONFIG.bodies.hektor!.realData!.massKg!;
  const axisKm =
    Math.cbrt(
      (6.6743e-11 * mass * (2.9651 * 86_400) ** 2) / (4 * Math.PI ** 2)
    ) / 1000;
  expect(Math.abs(axisKm / elements.semiMajorAxisKm - 1)).toBeLessThan(0.01);
});

/**
 * LINUS, QUINZE ANS PLUS TARD (2026-12-30). Son orbite est ajustée sur des photos de 2001 à 2006. Brož et al. (2023, tableau 2) l'ont
 * retrouvée fin 2021, quand elle passait devant Calliope et derrière elle, sans qu'aucune de leurs mesures serve ici : même tour moyen, même
 * plan, et une place à quelques degrés près. La fiche annonce cet écart.
 */
it('Linus est encore à cinq degrés près là où une autre équipe l’a vue en 2021', () => {
  const { elements } = published.fixed.linus;
  // Leur période de rotation de Linus, supposée égale à son tour moyen (« Prot2 »).
  expect(Math.abs(elements.periodDays - 3.595713)).toBeLessThan(1e-5);
  // Leur nœud se compte à 90 degrés du nôtre, comme pour Cléopâtre ; leur longitude vraie part du même point.
  const theirs = {
    node: 373.127 - 90,
    inclination: 88.774,
    along: 359.793 - 373.127 + 180,
  };
  const epochJd = 2459546.692102;
  const days = epochJd - 2440587.5 - Date.parse(elements.epoch) / 86_400_000;
  const along =
    elements.argPericentreDeg +
    elements.meanAnomalyDeg +
    (360 * days) / elements.periodDays;
  const gap = ((((theirs.along - along) % 360) + 540) % 360) - 180;
  expect(gap).toBeGreaterThan(4);
  expect(gap).toBeLessThan(6);
  expect(Math.abs(elements.ascendingNodeDeg - theirs.node)).toBeLessThan(3);
  expect(Math.abs(elements.inclinationDeg - theirs.inclination)).toBeLessThan(
    1
  );
});
