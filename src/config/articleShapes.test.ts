import * as THREE from 'three';
import { Body } from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import { EphemerisService } from '@/core/EphemerisService';
import { equatorialToScene } from '@/core/frames';
import { horizonsServiceFromDisk } from '@/core/horizonsTestFixture';
import { OrbitalElementsService } from '@/core/OrbitalElementsService';
import { KM_PER_AU } from '@/core/ScaleService';
import { denseRingIoverF, slantOpacity, tauAt } from '@/core/denseRing';
import { ARTICLE_SHAPES } from './articleShapes';
import { bodyFigure, figureRadiiKm } from './bodyFigure';
import { CELESTIAL_CONFIG } from './bodies';
import { flattenBodies } from './catalog';
import { PUBLISHED_ROTATIONS } from './datedRotation';
import { measuredRing } from './measuredRing';
import {
  CHARIKLO_OCCULTATION,
  CHARIKLO_RINGS,
  CHIRON_OCCULTATION,
  CHIRON_RINGS,
  HAUMEA_OCCULTATION,
  HAUMEA_RING,
  QUAOAR_OCCULTATION,
  QUAOAR_RINGS,
} from './ringStructures';
import snapshot from './factSources.snapshot.json';

/**
 * HAUMÉA REJOUE SON OCCULTATION (2026-12-26). Le 21 janvier 2017, des télescopes d'Europe ont vu l'ombre d'un ovale de 1 704 km sur
 * 1 138 km et d'un anneau, avec leur orientation dans le ciel. La scène ne reçoit que trois demi-axes, un pôle et une phase :
 * placée par sa propre éphéméride, vue depuis la Terre de ce soir-là, elle doit projeter ce que les télescopes ont vu. Et neuf ans
 * plus tard, montrer le profil qu'annonce une courbe de lumière de 2022.
 */
const ephemeris = new EphemerisService();
const horizons = horizonsServiceFromDisk();
const rotation = PUBLISHED_ROTATIONS.get('haumea')!;
const radii = figureRadiiKm('haumea')!;
const DEG = Math.PI / 180;

/** Le corps vu de la Terre à cet instant : la direction du regard, et la date où la lumière est partie. */
function seenFromEarth(
  iso: string,
  body = 'haumea'
): {
  sight: THREE.Vector3;
  left: Date;
  distanceAu: number;
} {
  const at = new Date(iso);
  const earth = ephemeris.getHeliocentricAU(Body.Earth, at);
  let left = at;
  let sight = new THREE.Vector3();
  for (let i = 0; i < 3; i++) {
    sight = horizons.getHeliocentricAU(body, left)!.clone().sub(earth);
    left = new Date(at.getTime() - sight.length() * 499_004.784);
  }
  return { sight: sight.clone().normalize(), left, distanceAu: sight.length() };
}

/** Le nord et l'est du ciel autour de ce regard. */
function sky(sight: THREE.Vector3): {
  north: THREE.Vector3;
  east: THREE.Vector3;
} {
  const north = equatorialToScene(0, 0, 1);
  north.addScaledVector(sight, -north.dot(sight)).normalize();
  return { north, east: north.clone().cross(sight).normalize() };
}

/** Demi-axes (km) de la silhouette, et angle de position du PETIT (degrés, du nord vers l'est, à 180 près), comme l'article. */
function limb(
  iso: string,
  body = 'haumea',
  /** Le corps que l'on vise, quand le premier est son compagnon tout proche. */
  aimedAt = body
): { major: number; minor: number; angle: number } {
  const { sight, left } = seenFromEarth(iso, aimedAt);
  const rotation = PUBLISHED_ROTATIONS.get(body)!;
  const pole = ephemeris.getPublishedPole(rotation, left);
  const long = ephemeris.getPublishedMeridian(rotation, left);
  const axes = [long, pole.clone().cross(long), pole];
  const [a, b, c] = figureRadiiKm(body)!;
  const { north, east } = sky(sight);
  let nn = 0;
  let ne = 0;
  let ee = 0;
  [a, b, c].forEach((radius, i) => {
    const n = radius * axes[i]!.dot(north);
    const e = radius * axes[i]!.dot(east);
    nn += n * n;
    ne += n * e;
    ee += e * e;
  });
  const mean = (nn + ee) / 2;
  const spread = Math.hypot((nn - ee) / 2, ne);
  return {
    major: Math.sqrt(mean + spread),
    minor: Math.sqrt(mean - spread),
    angle: Math.atan2(-2 * ne, ee - nn) / 2 / DEG,
  };
}

/** Longitude de la Terre comptée du grand axe, en degrés de −90 à 90 : positive quand il n'est pas encore passé devant nous. */
function sightLongitude(iso: string): number {
  const { sight, left } = seenFromEarth(iso);
  const pole = ephemeris.getPublishedPole(rotation, left);
  const long = ephemeris.getPublishedMeridian(rotation, left);
  const toEarth = sight.negate();
  const degrees =
    Math.atan2(toEarth.dot(pole.cross(long)), toEarth.dot(long)) / DEG;
  return degrees - 180 * Math.round(degrees / 180);
}

/** Hauteur de la Terre au-dessus du plan de l'anneau, en degrés, signe ignoré. */
const opening = (iso: string): number => {
  const { sight, left } = seenFromEarth(iso);
  const pole = ephemeris.getPublishedPole(rotation, left);
  return Math.abs(Math.asin(pole.dot(sight)) / DEG);
};

const NIGHT = '2017-01-21T03:09:00Z';
/** Les images de Hubble dont l'article tire l'amplitude (sa référence 10) : début février 2009. */
const HUBBLE = '2009-02-04T00:00:00Z';

/**
 * LES DEUX PLUS PETITES LUNES DE PLUTON (2026-12-26). L'article donne leur axe deux fois : une direction dans le ciel (table 2, celle que la
 * scène reçoit) et un angle avec l'axe de Pluton (dans le texte, celui de la fiche). Les deux doivent s'accorder dans la marge
 * annoncée, 10 degrés ; et l'angle se compte avec le pôle de Pluton que la scène dessine, pas avec un nombre recopié.
 */
describe('Les petites lunes de Pluton, photographiées par New Horizons', () => {
  const when = new Date('2015-07-14T12:00:00Z');
  const poleOf = (name: string) =>
    ephemeris.getPublishedPole(PUBLISHED_ROTATIONS.get(name)!, when);
  const moons = [...ARTICLE_SHAPES.values()].filter((shape) => shape.imaged);

  it('sont deux (Nix et Hydre ont un modèle de forme), et seule Kerbéros a deux lobes', () => {
    expect(moons.map(({ body }) => body).sort()).toEqual(['kerberos', 'styx']);
    expect(moons.filter((m) => m.twoLobes).map((m) => m.body)).toEqual([
      'kerberos',
    ]);
  });

  it.each(moons.map((m) => [m.body, m] as const))(
    '%s : couchée comme sa fiche le dit, et de la taille de sa fiche',
    (name, { radiiKm, rotation: spin }) => {
      const cfg = flattenBodies(CELESTIAL_CONFIG).get(name)!;
      const tilt = poleOf(name).angleTo(poleOf('pluto'));
      expect(Math.abs(tilt - cfg.realData!.axialTilt!) / DEG).toBeLessThan(10);
      // La période de la fiche est celle de l'article.
      const days = (2 * Math.PI) / cfg.rotationSpeed / 86_400;
      expect((days * spin.pmRateDegPerDay) / 360).toBeCloseTo(1, 2);
      // Le globe a le volume de la sphère de la fiche, à l'incertitude de l'article près (3 km de diamètre).
      const [a, b, c] = radiiKm;
      expect(
        Math.abs(2 * Math.cbrt(a * b * c) - 2 * cfg.realData!.radiusKm!)
      ).toBeLessThan(3);
    }
  );
});

describe('Hauméa le soir de son occultation', () => {
  it('est là où l’article la met', () => {
    expect(Math.abs(seenFromEarth(NIGHT).distanceAu - 50.4847)).toBeLessThan(
      0.001
    );
  });

  it('projette l’ovale mesuré : 1 704 ± 4 km sur 1 138 ± 26 km, penché de −76,3 ± 1,2°', () => {
    const { major, minor, angle } = limb(NIGHT);
    expect(Math.abs(2 * major - 1704)).toBeLessThan(4);
    expect(Math.abs(2 * minor - 1138)).toBeLessThan(26);
    expect(Math.abs(angle + 76.3)).toBeLessThan(1.2);
    // Le décalage de l'autre côté rend presque le même ovale, mais penché de −71 degrés : c'est l'angle qui les départage.
    const lag =
      2 * snapshot.articles['dunham-2019-haumea'].shapeOf[0]!.longAxisLagDeg;
    const later = (lag / rotation.model.pmRateDegPerDay) * 86_400_000;
    const mirrored = limb(new Date(Date.parse(NIGHT) + later).toISOString());
    expect(Math.abs(mirrored.angle + 76.3)).toBeGreaterThan(3 * 1.2);
  });

  it('a son pôle dans l’axe du petit côté de l’anneau, −74,3 ± 1,3°', () => {
    const { sight, left } = seenFromEarth(NIGHT);
    const { north, east } = sky(sight);
    const pole = ephemeris.getPublishedPole(rotation, left);
    const angle = Math.atan(pole.dot(east) / pole.dot(north)) / DEG;
    expect(Math.abs(angle + 74.3)).toBeLessThan(1.3);
  });

  it('avait encore 13,3 degrés à tourner pour montrer sa plus petite face', () => {
    const { longAxisLagDeg } =
      snapshot.articles['dunham-2019-haumea'].shapeOf[0]!;
    expect(sightLongitude(NIGHT)).toBeCloseTo(longAxisLagDeg, 1);
    const minutes = (longAxisLagDeg / rotation.model.pmRateDegPerDay) * 1440;
    const area = (after: number): number => {
      const at = new Date(Date.parse(NIGHT) + after * 60_000).toISOString();
      return limb(at).major * limb(at).minor;
    };
    for (const gap of [-3, 3])
      expect(area(minutes + gap)).toBeGreaterThan(area(minutes));
  });

  it('le 4 mai 2026, montre le profil qu’annonce une courbe de lumière de 2022', () => {
    const quotes =
      snapshot.articles['ortiz-2026-haumea'].verifiedQuotes.join(' ');
    const degrees = Number(quotes.match(/only (\d+) degrees from maximum/)![1]);
    const [, day, time] = quotes.match(/(\d{4}-\d\d-\d\d) (\d\d:\d\d) UTC/)!;
    // Ce qu'il reste à tourner pour présenter le grand axe de profil. Dix degrés : l'incertitude de la période depuis 2017.
    const left = 90 - Math.abs(sightLongitude(`${day}T${time}:00Z`));
    expect(Math.abs(left - degrees)).toBeLessThan(10);
    // Avec le grand axe droit vers nous en 2017, il en resterait 13,3 de moins, à 8 degrés du profil.
    expect(left).toBeGreaterThan(15);
  });

  it('ouvre son anneau de 13,8° ce soir-là, et de 6,5° en 2009, comme l’article le calcule', () => {
    expect(opening(NIGHT)).toBeCloseTo(13.8, 0);
    expect(Math.abs(opening(HUBBLE) - 6.5)).toBeLessThan(0.5);
  });
});

it('la face montrée dérive d’un degré par an au plus, comme la page Méthode le dit', () => {
  const [, hours, error] = snapshot.articles[
    'ortiz-2017-haumea-shape'
  ].verifiedQuotes
    .join(' ')
    .match(/rotation period \(([\d.]+) ± ([\d.]+) h\)/)!;
  const perYear =
    ARTICLE_SHAPES.get('haumea')!.rotation.pmRateDegPerDay *
    365.25 *
    (Number(error) / Number(hours));
  expect(perYear).toBeGreaterThan(0.95);
  expect(perYear).toBeLessThan(1.05);
});

describe('l’anneau d’Hauméa', () => {
  const ring = measuredRing('haumea');
  const mu = Math.sin(HAUMEA_OCCULTATION.openingDeg * DEG);

  it('a les nombres du relevé', () => {
    const [published] = snapshot.articles['ortiz-2017-haumea-shape'].ringOf;
    expect(published).toEqual({ body: 'haumea', ...HAUMEA_OCCULTATION });
  });

  it('cache la moitié de l’étoile sous l’inclinaison de l’occultation, et rien autour', () => {
    const { radiusKm, widthKm, apparentOpacity } = HAUMEA_OCCULTATION;
    for (const km of [-0.45, 0, 0.45].map((x) => radiusKm + x * widthKm))
      expect(slantOpacity(tauAt(ring.profile, km), mu)).toBeCloseTo(
        apparentOpacity,
        2
      );
    expect(tauAt(ring.profile, radiusKm + widthKm)).toBe(0);
    expect(tauAt(ring.profile, radiusKm - widthKm)).toBe(0);
  });

  it('renvoie la lumière publiée, avec un albédo possible', () => {
    const tau = tauAt(ring.profile, HAUMEA_OCCULTATION.radiusKm);
    const [red, green, blue] = ring.albedoAt(HAUMEA_OCCULTATION.radiusKm);
    expect(
      denseRingIoverF(green, tau, { phaseDeg: 0, mu, mu0: mu, lit: true })
    ).toBeCloseTo(HAUMEA_OCCULTATION.ioverF, 3);
    expect(green).toBeGreaterThan(0);
    expect(green).toBeLessThan(1);
    expect([red, blue]).toEqual([green, green]);
  });

  it('entoure le corps sans le toucher, dans le rayon de sa fiche', () => {
    const { realData, ring: declared } =
      flattenBodies(CELESTIAL_CONFIG).get('haumea')!;
    expect(HAUMEA_RING.planetRadiusKm).toBe(realData!.radiusKm);
    expect(declared!.innerRadius * realData!.radiusKm!).toBeGreaterThan(
      radii[0]
    );
  });
});

describe('Quaoar le 9 août 2022', () => {
  const { shapeOf, verifiedQuotes } =
    snapshot.articles['margoti-2026-quaoar-shape'];
  const rings = snapshot.articles['pereira-2023-quaoar-rings'];
  const quotes = verifiedQuotes.join(' ');
  const model = PUBLISHED_ROTATIONS.get('quaoar')!;
  const { seenAt } = shapeOf[0]!.occultation;
  const { sight, left, distanceAu } = seenFromEarth(seenAt, 'quaoar');

  it('est à la distance de l’article, et montre l’ovale mesuré ce jour-là par une autre équipe : demi-grand axe 579,5 ± 4 km', () => {
    expect(Math.abs(distanceAu - 41.983157)).toBeLessThan(0.001);
    const { major } = limb(seenAt, 'quaoar');
    expect(Math.abs(major - 579.5)).toBeLessThan(4);
    // Les trois autres lectures de la phase publiée manquent l'ovale de plus de trois erreurs : celle du petit axe, et les deux qui
    // la placent dans la lumière reçue plutôt qu'à l'horloge de Quaoar.
    const quarter = 90 / model.model.pmRateDegPerDay;
    const lightTime = (distanceAu * 499.004784) / 86_400;
    for (const days of [quarter, lightTime, quarter + lightTime]) {
      const turned = new Date(Date.parse(seenAt) + days * 86_400_000);
      const other = limb(turned.toISOString(), 'quaoar').major;
      expect(Math.abs(other - 579.5), `${days}`).toBeGreaterThan(12);
    }
  });

  it('a le bout de son grand axe là où la figure 4 de l’article le marque, à l’erreur publiée près', () => {
    // Lu sur la figure : 287 km à l'est et 217 km au nord du centre.
    const long = ephemeris.getPublishedMeridian(model, left);
    const pole = ephemeris.getPublishedPole(model, left);
    const { north, east } = sky(sight);
    const [a] = figureRadiiKm('quaoar')!;
    const side = long.dot(sight) < 0 ? a : -a;
    const marked = { east: 287, north: 217 };
    const at = (turnDeg: number): number => {
      const end = long.clone().applyAxisAngle(pole, turnDeg * DEG);
      return Math.hypot(
        side * end.dot(east) - marked.east,
        side * end.dot(north) - marked.north
      );
    };
    const best = Array.from({ length: 181 }, (_, i) => i - 90).reduce((x, y) =>
      at(y) < at(x) ? y : x
    );
    expect(at(best)).toBeLessThan(40);
    expect(Math.abs(best)).toBeLessThan(15.4);
  });

  it('a une période trop incertaine pour dater sa face : un tour d’erreur en moins de deux ans, comme la page Méthode le dit', () => {
    const { periodErrorHours } = ARTICLE_SHAPES.get('quaoar')!;
    expect(quotes).toContain(`+${periodErrorHours}`);
    expect(60 * periodErrorHours!).toBeCloseTo(1.3, 1);
    const turnsPerDay = model.model.pmRateDegPerDay / 360;
    const perDay = 360 * turnsPerDay * ((periodErrorHours! * turnsPerDay) / 24);
    expect(360 / perDay).toBeLessThan(730);
    expect(360 / perDay).toBeGreaterThan(365);
    // La forme rivale tourne deux fois plus vite.
    const rival = snapshot.articles['margoti-2026-quaoar'].verifiedQuotes
      .join(' ')
      .match(/([\d.]+) \+\/- [\d.]+ hours/)![1];
    expect(24 / turnsPerDay / Number(rival)).toBeCloseTo(2, 2);
    expect(quotes).toContain('37 stellar occultation events');
  });

  it('a les anneaux du relevé, à moins de 1 % d’opacité vus de face', () => {
    expect(rings.ringOf).toEqual(
      QUAOAR_OCCULTATION.rings.map((r) => ({ body: 'quaoar', ...r }))
    );
    const { profile, albedoAt } = measuredRing('quaoar');
    for (const { radiusKm, widthKm, tau } of QUAOAR_OCCULTATION.rings) {
      const half =
        widthKm.reduce((sum: number, w) => sum + w, 0) / widthKm.length / 2;
      expect(tauAt(profile, radiusKm)).toBeCloseTo(tau, 4);
      expect(slantOpacity(tau, 1)).toBeLessThan(0.01);
      expect(tauAt(profile, radiusKm - half - 2)).toBeCloseTo(0, 12);
      expect(tauAt(profile, radiusKm + half + 2)).toBeCloseTo(0, 12);
      // Chaque grain renvoie autant que le sol : la lumière est l'albédo fois la part de ciel couverte.
      const mu = Math.sin(20 * DEG);
      const [grey] = albedoAt(radiusKm);
      const view = { phaseDeg: 0, mu, mu0: mu, lit: true };
      expect(denseRingIoverF(grey, tau, view) / (tau / mu)).toBeCloseTo(
        QUAOAR_OCCULTATION.albedo,
        2
      );
    }
    const [published] = snapshot.articles['margoti-2026-quaoar-shape'].albedoOf;
    expect(published!.value).toBe(QUAOAR_OCCULTATION.albedo);
  });

  it('les porte dans son équateur, loin de lui, dans le rayon de sa fiche', () => {
    const { realData, ring } = flattenBodies(CELESTIAL_CONFIG).get('quaoar')!;
    expect(QUAOAR_RINGS.planetRadiusKm).toBe(realData!.radiusKm);
    expect(ring!.innerRadius).toBeGreaterThan(4);
    // L'inclinaison mesurée sur les anneaux ce jour-là : 20,0 degrés ; l'axe retenu depuis en est à 2.
    const pole = ephemeris.getPublishedPole(model, left);
    const tilt = Math.abs(Math.asin(pole.dot(sight)) / DEG);
    expect(Math.abs(tilt - 20)).toBeLessThan(3);
  });
});

describe.each([
  {
    body: 'chariklo',
    constants: CHARIKLO_OCCULTATION,
    drawn: CHARIKLO_RINGS,
    rings: snapshot.articles['morgado-2021-chariklo'].ringOf,
    quotes: snapshot.articles['morgado-2021-chariklo'].verifiedQuotes,
    ground: undefined,
  },
  {
    body: 'chiron',
    constants: CHIRON_OCCULTATION,
    drawn: CHIRON_RINGS,
    rings: snapshot.articles['pereira-2025-chiron-rings'].ringOf,
    quotes: snapshot.articles['pereira-2025-chiron-rings'].verifiedQuotes,
    ground: snapshot.articles['braga-ribas-2023-chiron'].albedoOf[0],
  },
])(
  'les anneaux de $body',
  ({ body, constants, drawn, rings, quotes, ground }) => {
    const { realData, ring } = flattenBodies(CELESTIAL_CONFIG).get(body)!;
    const { profile, albedoAt } = measuredRing(body);

    it('ont les nombres du relevé, cités dans l’article', () => {
      expect(rings).toEqual(constants.rings.map((r) => ({ body, ...r })));
      for (const r of constants.rings)
        if ('radiusKm' in r)
          expect(quotes.join(' ')).toContain(`${r.radiusKm}`);
      if ('albedo' in constants) expect(ground!.value).toBe(constants.albedo);
      else
        expect(quotes.join(' ')).toContain(
          `(I/F) as ${(100 * constants.ioverF).toFixed(1)}%`
        );
    });

    it('sont dessinés à leur place, hors du corps, avec un albédo possible', () => {
      for (const { innerKm, outerKm, tau } of drawn.bands) {
        const middle = (innerKm + outerKm) / 2;
        expect(tauAt(profile, middle)).toBeGreaterThan(tau * 0.5);
        const [grey] = albedoAt(middle);
        expect(grey).toBeGreaterThan(0);
        expect(grey).toBeLessThan(1);
      }
      expect(drawn.planetRadiusKm).toBeCloseTo(realData!.radiusKm!, -1);
      expect(ring!.innerRadius * realData!.radiusKm!).toBeGreaterThan(
        figureRadiiKm(body)![0]
      );
    });

    it('la fiche avoue que ni le sens ni la face ne sont connus', () => {
      expect(ARTICLE_SHAPES.get(body)!.ringed).toBe(true);
    });
  }
);

describe('Weywot, verrouillée sur Quaoar', () => {
  const orbits = new OrbitalElementsService();
  const quaoar = CELESTIAL_CONFIG.bodies.quaoar.satellites!;
  const spin = PUBLISHED_ROTATIONS.get('weywot')!;
  const orbit = quaoar.weywot!.relativeOrbitalElements!;
  const days = Array.from({ length: 25 }, (_, i) => i / 2);
  const at = (start: string, day: number): Date =>
    new Date(Date.parse(start) + day * 86_400_000);
  const offset = (date: Date): THREE.Vector3 =>
    orbits.getHeliocentricAU(orbit, date);

  it('tourne son grand axe vers Quaoar toute l’orbite, à la libration de son excentricité près', () => {
    for (const start of ['2006-02-14', '2026-12-26', '2045-01-01'])
      for (const day of days) {
        const date = at(start, day);
        const toQuaoar = offset(date).negate().normalize();
        const long = ephemeris.getPublishedMeridian(spin, date);
        expect(long.angleTo(toQuaoar) / DEG, `${start} + ${day}`).toBeLessThan(
          3
        );
      }
  });

  it('a son pôle perpendiculaire à l’orbite, à deux degrés près', () => {
    const date = at('2023-06-22', 0);
    const normal = offset(date)
      .cross(offset(at('2023-06-22', 3)))
      .normalize();
    const pole = ephemeris.getPublishedPole(spin, date);
    expect(pole.angleTo(normal) / DEG).toBeLessThan(2);
  });

  it('varie d’éclat comme Hubble l’a mesuré, 0,119 ± 0,036 magnitude', () => {
    const [a, b, c] = figureRadiiKm('weywot')!;
    const areas = days.map((day) => {
      const date = at('2023-06-22', day);
      const sight = horizons
        .getHeliocentricAU('quaoar', date)!
        .clone()
        .sub(ephemeris.getHeliocentricAU(Body.Earth, date))
        .normalize();
      const pole = ephemeris.getPublishedPole(spin, date);
      const long = ephemeris.getPublishedMeridian(spin, date);
      const side = pole.clone().cross(long);
      return Math.hypot(
        b * c * sight.dot(long),
        a * c * sight.dot(side),
        a * b * sight.dot(pole)
      );
    });
    const magnitudes =
      2.5 * Math.log10(Math.max(...areas) / Math.min(...areas));
    expect(Math.abs(magnitudes - 0.119)).toBeLessThan(0.036);
  });
});

describe('Selam, deux lobes tournés vers Dinkinesh', () => {
  const shape = ARTICLE_SHAPES.get('selam')!;
  const cfg = CELESTIAL_CONFIG.bodies.dinkinesh.satellites!.selam!;
  const orbits = new OrbitalElementsService();
  const offset = (date: Date): THREE.Vector3 =>
    orbits.getHeliocentricAU(cfg.relativeOrbitalElements!, date);
  const spin = PUBLISHED_ROTATIONS.get('selam')!;

  it('a les dimensions du relevé, et le volume de ses deux lobes', () => {
    const [near, far] = shape.lobesKm!;
    expect(near.map((km) => 2000 * km)).toEqual([240, 200, 200]);
    expect(far.map((km) => 2000 * km)).toEqual([280, 220, 210]);
    // L'enveloppe est celle du noyau de la mission (`selam_placeholder_v00.tpc`).
    expect(shape.radiiKm).toEqual([0.26, 0.11, 0.105]);
    const diameters = [near, far].map(
      ([a, b, c]) => 2000 * Math.cbrt(a * b * c)
    );
    expect(Math.abs(diameters[0]! - 212)).toBeLessThan(1);
    expect(Math.abs(diameters[1]! - 234)).toBeLessThan(1);
    expect(Math.cbrt(212 ** 3 + 234 ** 3) / 2000).toBeCloseTo(
      cfg.realData!.radiusKm!,
      4
    );
    const { lobes, a } = bodyFigure('selam', cfg.realData!.radiusKm)!;
    expect(lobes![0].a + lobes![1].a).toBeCloseTo(a, 9);
  });

  it('garde le petit lobe du côté de Dinkinesh, toute l’orbite', () => {
    for (const start of ['2023-11-01', '2026-12-26', '2040-01-01'])
      for (let hour = 0; hour < 53; hour += 6) {
        const date = new Date(Date.parse(start) + hour * 3_600_000);
        const toPrimary = offset(date).negate();
        const long = ephemeris.getPublishedMeridian(spin, date);
        const pole = ephemeris.getPublishedPole(spin, date);
        // 0,13° constant : la minute entre temps universel et temps des éphémérides. Aucune dérive.
        expect(long.angleTo(toPrimary) / DEG).toBeLessThan(0.15);
        const ahead = offset(new Date(date.getTime() + 3_600_000));
        const normal = offset(date).cross(ahead);
        expect(pole.angleTo(normal) / DEG).toBeLessThan(0.1);
      }
  });
});

describe('Dinkinesh, une toupie vue par Lucy', () => {
  const shape = ARTICLE_SHAPES.get('dinkinesh')!;
  const cfg = CELESTIAL_CONFIG.bodies.dinkinesh;
  const spin = PUBLISHED_ROTATIONS.get('dinkinesh')!;
  const closest = new Date(shape.occultation.seenAt);

  it('a la figure publiée, et son volume redonne la taille publiée', () => {
    expect(shape.radiiKm).toEqual([0.4, 0.4, 0.35]);
    expect(shape.polarExponent).toBe(1.35);
    const figure = bodyFigure('dinkinesh', cfg.realData!.radiusKm)!;
    expect(figure.polarExponent).toBe(1.35);
    // Volume de x²/a² + y²/b² + |z/c|^n = 1 : π·a·b·2c·n/(n + 1).
    const [a, b, c] = shape.radiiKm;
    const volume = (Math.PI * a * b * 2 * c * 1.35) / 2.35;
    const diameterM = 2000 * Math.cbrt((3 * volume) / (4 * Math.PI));
    // L'article : 719 ± 24 m, et 4,7 % de volume d'écart entre la toupie et le relief mesuré.
    expect(Math.abs(diameterM - 719)).toBeLessThan(24);
    expect(volume / ((4 / 3) * Math.PI * 0.3595 ** 3) - 1).toBeLessThan(0.047);
  });

  it('tourne à l’envers sur l’axe opposé à celui de son orbite, en 3,74 heures', () => {
    const pole = ephemeris.getPublishedPole(spin, closest);
    const at = (days: number): THREE.Vector3 =>
      horizons
        .getHeliocentricAU(
          'dinkinesh',
          new Date(closest.getTime() + days * 86_400_000)
        )!
        .clone();
    const orbitNorth = at(0).cross(at(30)).normalize();
    // L'article dit 178,7 ± 0,5 : la scène est à 180, l'écart est dit dans la fiche.
    expect(180 - pole.angleTo(orbitNorth) / DEG).toBeLessThan(0.2);
    const turn = spin.model.pmRateDegPerDay! / 24;
    expect(360 / turn).toBeCloseTo(3.7387, 6);
  });

  it('montre à Lucy, au plus près, la longitude calée sur un lieu de l’UAI', () => {
    const toLucy = horizons
      .getHeliocentricAU('lucy', closest)!
      .clone()
      .sub(horizons.getHeliocentricAU('dinkinesh', closest)!);
    const pole = ephemeris.getPublishedPole(spin, closest);
    const meridian = ephemeris.getPublishedMeridian(spin, closest);
    const east = pole.clone().cross(meridian);
    const lon = Math.atan2(toLucy.dot(east), toLucy.dot(meridian)) / DEG;
    // Deux chemins indépendants : la trajectoire d'Horizons ici, celle de la mission dans le relevé (`seenLongitudeDeg`).
    expect(Math.abs(lon + 6.2)).toBeLessThan(1);
    // Lucy passe un peu au nord de l'équateur, comme sur les photos.
    expect(90 - toLucy.angleTo(pole) / DEG).toBeCloseTo(3.2, 0);
  });

  it('a une période trop peu sûre pour dire la face d’aujourd’hui', () => {
    const turns =
      (Date.parse('2026-12-26') - closest.getTime()) / 3_600_000 / 3.7387;
    const driftDeg = (turns * shape.periodErrorHours! * 360) / 3.7387;
    expect(driftDeg).toBeGreaterThan(360);
  });
});

/**
 * PATROCLE ET MENOETIUS, DEUX ŒUFS FACE À FACE (2026-12-28). L'axe et la phase viennent de l'orbite livrée ; l'occultation du 21 octobre
 * 2013, elle, a vu les deux ombres : leur écart, leur taille et la direction de leur grand axe (Buie et al. 2015). Rien de tout cela
 * n'entre dans le calcul, sauf les trois axes.
 */
describe('Patrocle et Menoetius, face à face', () => {
  const STAR = '2013-10-21T06:43:02Z';
  const between = (date: Date): THREE.Vector3 =>
    horizons.getParentRelativeAU('menoetius', 'patroclus', date)!.clone();

  it('sont à la place que l’étoile a montrée', () => {
    const { sight, left } = seenFromEarth(STAR, 'patroclus');
    const { north, east } = sky(sight);
    const km = between(left).multiplyScalar(KM_PER_AU);
    const [x, y] = [km.dot(east), km.dot(north)];
    // Mesuré : 664,6 km à 265,7 degrés ; l'orbite du JPL dit 674,6 km à 266,1 degrés.
    expect(Math.abs(Math.hypot(x, y) - 664.6)).toBeLessThan(12);
    expect(Math.abs(Math.atan2(x, y) / DEG + 360 - 265.7)).toBeLessThan(1);
  });

  // Ce que l'article mesure : les deux largeurs de l'ombre (km), et la direction de la plus grande, du nord vers l'est.
  it.each([
    ['patroclus', 124.6, 98.2, 82.8],
    ['menoetius', 117.2, 93.0, 84.4],
  ] as const)(
    '%s : son ombre a la taille et la direction mesurées',
    (body, wide, high, angleDeg) => {
      // `limb` compte l'angle du petit axe.
      const { major, minor, angle } = limb(STAR, body, 'patroclus');
      const long = (((angle + 90) % 180) + 180) % 180;
      expect(Math.abs(2 * major - wide)).toBeLessThan(3);
      expect(Math.abs(2 * minor - high)).toBeLessThan(6);
      expect(Math.abs(long - angleDeg)).toBeLessThan(6);
    }
  );

  it('se montrent la même face de 2001 à 2050, à cinq degrés près', () => {
    for (let year = 2001; year < 2050; year += 3)
      for (let day = 0; day < 5; day += 0.5) {
        const date = new Date(Date.UTC(year, 0, 1) + day * 86_400_000);
        const way = between(date).normalize();
        for (const [body, side] of [
          ['patroclus', 1],
          ['menoetius', -1],
        ] as const) {
          const long = ephemeris.getPublishedMeridian(
            PUBLISHED_ROTATIONS.get(body)!,
            date
          );
          expect(
            long.angleTo(way.clone().multiplyScalar(side)) / DEG,
            `${body}, ${date.toISOString()}`
          ).toBeLessThan(5);
        }
      }
  });

  it('se désignent l’un l’autre : la fiche dit deux jumeaux, pas une lune', () => {
    expect(ARTICLE_SHAPES.get('patroclus')!.lockedTo).toBe('menoetius');
    expect(ARTICLE_SHAPES.get('menoetius')!.lockedTo).toBe('patroclus');
  });
});

/**
 * LES CIBLES QUE LUCY N'A PAS ENCORE VUES (2026-12-29). L'article écrit la même rotation deux fois, sur deux horloges : le pôle
 * écliptique avec un angle à une date des observations, et W0 au 1er janvier 2000. La scène ne reçoit que la seconde ; la première
 * est le témoin, et pour Eurybate le noyau de la mission en est un autre.
 */
describe('Eurybate, Orus et Leucus, que Lucy verra en 2027 et 2028', () => {
  const OBSERVED = [
    { body: 'eurybates', pole: [320, -60], t0: 2448765, phase: 65.418 },
    { body: 'orus', pole: [33, -59], t0: 2455116, phase: 60.854 },
    { body: 'leucus', pole: [208, 77], t0: 2456378, phase: -76.129 },
  ] as const;
  const quotes = (body: string): string =>
    Object.values(
      snapshot.articles as Record<
        string,
        { shapeOf?: { body: string }[]; verifiedQuotes: string[] }
      >
    )
      .find((article) => article.shapeOf?.some((s) => s.body === body))!
      .verifiedQuotes.join(' ')
      .replace(/(\d),(?=\d{3})/g, '$1');

  it.each(OBSERVED)(
    '$body montre la face que l’article donne à la date de ses observations',
    ({ body, pole: [lambda, beta], t0, phase }) => {
      for (const value of [Math.abs(lambda), Math.abs(beta), t0, phase])
        expect(quotes(body)).toContain(String(value));
      // Rz(λ)·Ry(90° − β)·Rz(φ0) : l'axe X du modèle ce jour-là, en écliptique, donc dans la scène (X, Z, −Y).
      const [l, b, f] = [lambda * DEG, beta * DEG, phase * DEG];
      const [x, y] = [Math.cos(f), Math.sin(f)];
      const tilted = [x * Math.sin(b), y, -x * Math.cos(b)] as const;
      const expected = new THREE.Vector3(
        tilted[0] * Math.cos(l) - tilted[1] * Math.sin(l),
        tilted[2],
        -(tilted[0] * Math.sin(l) + tilted[1] * Math.cos(l))
      );
      const drawn = ephemeris.getPublishedMeridian(
        PUBLISHED_ROTATIONS.get(body)!,
        new Date((t0 - 2440587.5) * 86_400_000 - 60_000)
      );
      expect(drawn.angleTo(expected) / DEG).toBeLessThan(2.5);
    }
  );

  it('Eurybate a l’axe et la rotation du noyau que la mission a publié depuis', () => {
    const { rotation: article, radiiKm } = ARTICLE_SHAPES.get('eurybates')!;
    const kernel = snapshot.naifRotation.bodies.eurybates.rotation!;
    const toward = (ra: number, dec: number): THREE.Vector3 =>
      new THREE.Vector3().setFromSphericalCoords(1, (90 - dec) * DEG, ra * DEG);
    expect(
      toward(article.poleRaDeg[0]!, article.poleDecDeg[0]!).angleTo(
        toward(kernel.poleRaDeg[0]!, kernel.poleDecDeg[0]!)
      ) / DEG
    ).toBeLessThan(0.5);
    expect(article.pmDeg).toBe(kernel.pmDeg);
    expect(article.pmRateDegPerDay).toBeCloseTo(kernel.pmRateDegPerDay, 4);
    expect(radiiKm).toEqual([38.75, 35.65, 30.9]);
  });

  /**
   * L'inclinaison sur l'orbite, imprimée dans l'article, est un troisième témoin du pôle. Pour Eurybate elle ne va pas avec l'axe
   * retenu mais avec l'autre solution, à 180 degrés de longitude, que les étoiles cachées ont écartée : la fiche ne la reprend pas.
   */
  it.each([
    { body: 'orus', printed: 154, turned: 0 },
    { body: 'leucus', printed: 10, turned: 0 },
    { body: 'eurybates', printed: 158, turned: 180 },
  ] as const)(
    '$body : $printed° imprimés, retrouvés depuis l’axe tourné de $turned°',
    ({ body, printed, turned }) => {
      const { orbitalElements, realData } = [
        ...flattenBodies(CELESTIAL_CONFIG),
      ].find(([name]) => name === body)![1];
      const { inclinationRad: i, ascendingNodeRad: om } = orbitalElements!;
      const normal = new THREE.Vector3(
        Math.sin(i) * Math.sin(om),
        Math.cos(i),
        Math.sin(i) * Math.cos(om)
      );
      const pole = ephemeris.getPublishedPole(
        PUBLISHED_ROTATIONS.get(body)!,
        new Date('2027-08-11T00:00:00Z')
      );
      const other = pole
        .clone()
        .applyAxisAngle(new THREE.Vector3(0, 1, 0), turned * DEG);
      expect(Math.abs(other.angleTo(normal) / DEG - printed)).toBeLessThan(1);
      expect(
        Math.abs(pole.angleTo(normal) - realData!.axialTilt!) / DEG
      ).toBeLessThan(1);
    }
  );

  it('l’œuf dessiné a la taille publiée : ses trois dimensions redonnent le diamètre de la fiche à 1,5 % près', () => {
    for (const { body } of OBSERVED) {
      const [a, b, c] = ARTICLE_SHAPES.get(body)!.radiiKm;
      const { radiusKm } = [...flattenBodies(CELESTIAL_CONFIG)].find(
        ([name]) => name === body
      )![1].realData!;
      expect(Math.abs(Math.cbrt(a * b * c) / radiusKm! - 1), body).toBeLessThan(
        0.015
      );
    }
  });
});

describe('Polymele, le disque épais', () => {
  it('a les rayons et l’axe du noyau de la mission, et tourne en deux fois la période de 2018', () => {
    expect(figureRadiiKm('polymele')).toEqual([14, 14, 5.6]);
    const { pmRateDegPerDay } = PUBLISHED_ROTATIONS.get('polymele')!.model;
    const hours = (360 * 24) / pmRateDegPerDay;
    expect(hours).toBeCloseTo(11.51, 2);
    expect(hours / snapshot.sbdb.polymele.rotationHours!.value).toBeCloseTo(
      2,
      1
    );
  });
});
