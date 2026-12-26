import * as THREE from 'three';
import { Body } from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import { EphemerisService } from '@/core/EphemerisService';
import { equatorialToScene } from '@/core/frames';
import { horizonsServiceFromDisk } from '@/core/horizonsTestFixture';
import { denseRingIoverF, slantOpacity, tauAt } from '@/core/denseRing';
import { ARTICLE_SHAPES } from './articleShapes';
import { figureRadiiKm } from './bodyFigure';
import { CELESTIAL_CONFIG } from './bodies';
import { flattenBodies } from './catalog';
import { PUBLISHED_ROTATIONS } from './datedRotation';
import { measuredRing } from './measuredRing';
import { HAUMEA_OCCULTATION, HAUMEA_RING } from './ringStructures';
import snapshot from './factSources.snapshot.json';

/**
 * HAUMÉA REJOUE SON OCCULTATION (2026-12-26). Le 21 janvier 2017, des télescopes d'Europe ont vu l'ombre d'un ovale de 1 704 km sur
 * 1 138 km et d'un anneau, avec leur orientation dans le ciel. La scène ne reçoit que les trois demi-axes, le pôle et une phase :
 * placée par sa propre éphéméride, vue depuis la Terre de ce soir-là, elle doit projeter ce que les télescopes ont vu.
 */
const ephemeris = new EphemerisService();
const horizons = horizonsServiceFromDisk();
const rotation = PUBLISHED_ROTATIONS.get('haumea')!;
const radii = figureRadiiKm('haumea')!;
const DEG = Math.PI / 180;

/** Hauméa vue de la Terre à cet instant : la direction du regard, et la date où la lumière est partie. */
function seenFromEarth(iso: string): {
  sight: THREE.Vector3;
  left: Date;
  distanceAu: number;
} {
  const at = new Date(iso);
  const earth = ephemeris.getHeliocentricAU(Body.Earth, at);
  let left = at;
  let sight = new THREE.Vector3();
  for (let i = 0; i < 3; i++) {
    sight = horizons.getHeliocentricAU('haumea', left)!.clone().sub(earth);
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
function limb(iso: string): { major: number; minor: number; angle: number } {
  const { sight, left } = seenFromEarth(iso);
  const pole = ephemeris.getPublishedPole(rotation, left);
  const long = ephemeris.getPublishedMeridian(rotation, left);
  const axes = [long, pole.clone().cross(long), pole];
  const [a, b, c] = radii;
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

/** Hauteur de la Terre au-dessus du plan de l'anneau, en degrés, signe ignoré. */
const opening = (iso: string): number => {
  const { sight, left } = seenFromEarth(iso);
  const pole = ephemeris.getPublishedPole(rotation, left);
  return Math.abs(Math.asin(pole.dot(sight)) / DEG);
};

const NIGHT = '2017-01-21T03:09:00Z';
/** Les images de Hubble dont l'article tire l'amplitude (sa référence 10) : début février 2009. */
const HUBBLE = '2009-02-04T00:00:00Z';

describe('Hauméa le soir de son occultation', () => {
  it('est là où l’article la met', () => {
    expect(Math.abs(seenFromEarth(NIGHT).distanceAu - 50.4847)).toBeLessThan(
      0.001
    );
  });

  it('projette l’ovale mesuré : 1 704 ± 4 km sur 1 138 ± 26 km, penché comme son anneau', () => {
    const { major, minor, angle } = limb(NIGHT);
    expect(Math.abs(2 * major - 1704)).toBeLessThan(4);
    expect(Math.abs(2 * minor - 1138)).toBeLessThan(26);
    // L'anneau, qui donne le pôle : −74,3 ± 1,3 degrés. Le limbe, plus difficile à mesurer : −76,3 ± 1,2.
    expect(Math.abs(angle + 74.3)).toBeLessThan(1.3);
    expect(Math.abs(angle + 76.3)).toBeLessThan(2 * 1.2);
  });

  it('montrait alors sa plus petite face', () => {
    const area = (minutes: number): number => {
      const at = new Date(Date.parse(NIGHT) + minutes * 60_000).toISOString();
      return limb(at).major * limb(at).minor;
    };
    for (const minutes of [-10, 10])
      expect(area(minutes)).toBeGreaterThan(area(0));
  });

  // L'article tire le grand axe de cette amplitude : ce test vérifie le placement, pas la forme.
  it('varie de 0,32 magnitude en un tour en 2009, comme Hubble l’a vue', () => {
    const turnMs = (360 / rotation.model.pmRateDegPerDay) * 86_400_000;
    const areas = Array.from({ length: 72 }, (_, i) => {
      const at = new Date(Date.parse(HUBBLE) + (i / 72) * turnMs).toISOString();
      return limb(at).major * limb(at).minor;
    });
    const amplitude = 2.5 * Math.log10(Math.max(...areas) / Math.min(...areas));
    expect(Math.abs(amplitude - 0.32)).toBeLessThan(0.006);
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
