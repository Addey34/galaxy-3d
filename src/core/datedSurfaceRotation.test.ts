import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { Body, GeoVector, MakeTime, RotationAxis } from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import {
  DATED_ROTATION_BODIES,
  PUBLISHED_ROTATIONS,
} from '@/config/datedRotation';
import { ARTICLE_SHAPES } from '@/config/articleShapes';
import {
  PUBLISHED_ROTATION_BODIES,
  mapFrameOf,
} from '@/config/publishedRotationBodies';
import snapshot from '@/config/factSources.snapshot.json';
import { horizonsServiceFromDisk } from './horizonsTestFixture';
import { OrbitalMechanics } from './OrbitalMechanics';
import { KM_PER_AU } from './ScaleService';
import contacts from '@/seo/surfaceContacts.json';
import { parseShapeGlb } from '@/components/celestial/shapeGlb';
import measuredSpin from '../../scripts/measured-spin.json';
import { EphemerisService } from './EphemerisService';
import { northPoleEquatorial, primeMeridianEquatorial } from './bodyRotation';
import {
  equatorialToScene,
  geographicToLocalDirection,
  localDirectionToGeographic,
} from './frames';
import { forEachBody } from '@/config/catalog';

/**
 * LA PHASE DE ROTATION DES CORPS À MODÈLE IAU (GAL-IMMERSION-001).
 *
 * Défaut mesuré : la Lune et Mars n'intégraient que `rotationSpeed · Δt` depuis le chargement,
 * donc tournaient au bon rythme d'une phase arbitraire. À l'instant de l'alunissage d'Apollo 11
 * le point subsolaire rendu était faux de 15,4° (63,6° quatre jours plus tard), et le site de la
 * mer de la Tranquillité passait côté nuit alors que le Soleil y était à 10,7° au-dessus de
 * l'horizon. La référence ci-dessous n'emprunte rien au rendu ni à `frames.ts` : le repère fixe
 * IAU `Rz(W) · Rx(90° - δ0) · Rz(90° + α0)` appliqué aux vecteurs équatoriaux.
 */

const D = Math.PI / 180;
type V = { x: number; y: number; z: number };
const rz = (a: number, v: V): V => ({
  x: Math.cos(a) * v.x + Math.sin(a) * v.y,
  y: -Math.sin(a) * v.x + Math.cos(a) * v.y,
  z: v.z,
});
const rx = (a: number, v: V): V => ({
  x: v.x,
  y: Math.cos(a) * v.y + Math.sin(a) * v.z,
  z: -Math.sin(a) * v.y + Math.cos(a) * v.z,
});
const unit = (v: V): V => {
  const n = Math.hypot(v.x, v.y, v.z);
  return { x: v.x / n, y: v.y / n, z: v.z / n };
};

/** Direction EQJ -> repère fixe IAU du corps. */
function toBodyFixed(body: Body, date: Date, eqj: V): V {
  const ax = RotationAxis(body, MakeTime(date));
  return rz(
    ax.spin * D,
    rx(Math.PI / 2 - ax.dec * D, rz(Math.PI / 2 + ax.ra * 15 * D, eqj))
  );
}

const lonDeg = (v: V): number => Math.atan2(v.y, v.x) / D;
const wrap180 = (x: number): number => ((((x + 180) % 360) + 360) % 360) - 180;

describe('méridien origine IAU (core/bodyRotation)', () => {
  it('coïncide avec le repère fixe défini par les trois rotations de l’UAI', () => {
    for (const body of [Body.Moon, Body.Mars]) {
      for (const iso of [
        '1969-07-20T20:17:40Z',
        '2000-01-01T12:00:00Z',
        '2026-11-19T06:30:00Z',
      ]) {
        const date = new Date(iso);
        const ax = RotationAxis(body, MakeTime(date));
        const p = primeMeridianEquatorial(ax.ra * 15, ax.dec, ax.spin);
        // La direction du méridien origine, ramenée dans le repère fixe, vaut (1, 0, 0).
        const fixed = toBodyFixed(body, date, p);
        expect(fixed.x).toBeCloseTo(1, 12);
        expect(fixed.y).toBeCloseTo(0, 12);
        expect(fixed.z).toBeCloseTo(0, 12);
      }
    }
  });

  it('place le Soleil à 10,7° au-dessus du site d’Apollo 11 à l’alunissage', () => {
    const date = new Date('1969-07-20T20:17:40Z');
    const t = MakeTime(date);
    const sun = GeoVector(Body.Sun, t, false);
    const moon = GeoVector(Body.Moon, t, false);
    const toSun = unit({
      x: sun.x - moon.x,
      y: sun.y - moon.y,
      z: sun.z - moon.z,
    });
    // Base fixe construite UNIQUEMENT depuis `primeMeridianEquatorial` et le pôle.
    const ax = RotationAxis(Body.Moon, t);
    const x = primeMeridianEquatorial(ax.ra * 15, ax.dec, ax.spin);
    const z = { x: ax.north.x, y: ax.north.y, z: ax.north.z };
    const y = {
      x: z.y * x.z - z.z * x.y,
      y: z.z * x.x - z.x * x.z,
      z: z.x * x.y - z.y * x.x,
    };
    const lat = 0.674 * D;
    const lon = 23.473 * D;
    const site = {
      x:
        x.x * Math.cos(lat) * Math.cos(lon) +
        y.x * Math.cos(lat) * Math.sin(lon) +
        z.x * Math.sin(lat),
      y:
        x.y * Math.cos(lat) * Math.cos(lon) +
        y.y * Math.cos(lat) * Math.sin(lon) +
        z.y * Math.sin(lat),
      z:
        x.z * Math.cos(lat) * Math.cos(lon) +
        y.z * Math.cos(lat) * Math.sin(lon) +
        z.z * Math.sin(lat),
    };
    const dot = site.x * toSun.x + site.y * toSun.y + site.z * toSun.z;
    expect(Math.asin(dot) / D).toBeCloseTo(10.7, 1);
  });

  it('montre la Terre à moins de 8,5° du méridien 0 de la Lune (libration)', () => {
    for (let k = 0; k < 40; k += 1) {
      const date = new Date(Date.UTC(2026, 0, 1) + k * 17.3 * 86_400_000);
      const t = MakeTime(date);
      const moon = GeoVector(Body.Moon, t, false);
      const earth = toBodyFixed(
        Body.Moon,
        date,
        unit({ x: -moon.x, y: -moon.y, z: -moon.z })
      );
      expect(Math.abs(lonDeg(earth))).toBeLessThan(8.5);
    }
  });
});

/** Un corps de scène minimal qui reproduit la chaîne de `CelestialObject` : tilt puis rotation Y. */
class FakeSurfaceBody {
  readonly group = new THREE.Group();
  private readonly tilt = new THREE.Group();
  private readonly mesh = new THREE.Group();
  constructor() {
    this.group.add(this.tilt);
    this.tilt.add(this.mesh);
  }
  setAxisDirection(v: THREE.Vector3): void {
    this.tilt.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v);
  }
  getTiltQuaternion(out = new THREE.Quaternion()): THREE.Quaternion {
    return this.tilt.getWorldQuaternion(out);
  }
  setSurfaceRotation(radians: number): void {
    this.mesh.rotation.y = radians;
  }
  /** Longitude/latitude RENDUES (convention carte) d'une direction monde. */
  geographicOf(worldDirection: THREE.Vector3): {
    latitudeDeg: number;
    longitudeDeg: number;
  } {
    this.group.updateWorldMatrix(true, true);
    const local = worldDirection
      .clone()
      .applyQuaternion(
        this.mesh.getWorldQuaternion(new THREE.Quaternion()).invert()
      );
    return localDirectionToGeographic(local);
  }
}

describe('OrbitalMechanics.syncDatedSurfaceRotations', () => {
  const ephemeris = new EphemerisService();

  function harness(): { mechanics: OrbitalMechanics; moon: FakeSurfaceBody } {
    const mechanics = Object.create(
      OrbitalMechanics.prototype
    ) as OrbitalMechanics;
    const moon = new FakeSurfaceBody();
    Object.defineProperty(mechanics, 'config', { value: CELESTIAL_CONFIG });
    Object.defineProperty(mechanics, 'ephemeris', { value: ephemeris });
    Object.defineProperty(mechanics, 'bodies', { value: { moon } });
    return { mechanics, moon };
  }

  it('ne retient que des corps dont la carte est vérifiée, par classification', () => {
    const listed: string[] = [];
    forEachBody(CELESTIAL_CONFIG, ({ name, config }) => {
      if (config.astroBody && DATED_ROTATION_BODIES.has(config.astroBody))
        listed.push(name);
    });
    expect(listed.sort()).toEqual(['mars', 'mercury', 'moon', 'sun', 'venus']);
  });

  // Point subsolaire d'Horizons (quantité 15), relevé le 2026-12-24. Longitudes EST : Horizons donne Mercure en Ouest.
  it.each([
    [
      'mercury',
      Body.Mercury,
      '1989-08-25T04:00:00Z',
      360 - 90.098194,
      -0.025935,
    ],
    [
      'mercury',
      Body.Mercury,
      '2005-01-14T09:00:00Z',
      360 - 60.622283,
      -0.01427,
    ],
    [
      'mercury',
      Body.Mercury,
      '2026-12-24T00:00:00Z',
      360 - 268.734479,
      -0.025492,
    ],
    ['venus', Body.Venus, '1989-08-25T04:00:00Z', 60.214936, 0.305216],
    ['venus', Body.Venus, '2005-01-14T09:00:00Z', 113.160391, 0.574158],
    ['venus', Body.Venus, '2026-12-24T00:00:00Z', 342.44855, -2.492066],
  ] as const)(
    '%s : le point subsolaire rendu est celui d’Horizons, %s %s',
    (name, astroBody, iso, lonEast, lat) => {
      const date = new Date(iso);
      const { mechanics } = harness();
      const body = new FakeSurfaceBody();
      (mechanics as unknown as { bodies: Record<string, unknown> }).bodies[
        name
      ] = body;
      body.group.position.copy(ephemeris.getHeliocentricAU(astroBody, date));
      mechanics.syncAxesFromEphemeris(date);
      mechanics.syncDatedSurfaceRotations(date);
      const seen = body.geographicOf(
        body.group.position.clone().negate().normalize()
      );
      expect(Math.abs(wrap180(seen.longitudeDeg - lonEast))).toBeLessThan(0.1);
      expect(Math.abs(seen.latitudeDeg - lat)).toBeLessThan(0.1);
    }
  );

  it.each([
    '1969-07-20T20:17:40Z',
    '1969-07-24T12:00:00Z',
    '2000-01-06T18:14:00Z',
    '2026-11-20T06:00:00Z',
  ])('la face tournée vers la Terre est celle du modèle IAU, %s', (iso) => {
    const date = new Date(iso);
    const { mechanics, moon } = harness();
    // Position de la Lune rendue : la chaîne de scène réelle (héliocentrique, repère Three.js).
    moon.group.position.copy(ephemeris.getHeliocentricAU(Body.Moon, date));
    mechanics.syncAxesFromEphemeris(date);
    mechanics.syncDatedSurfaceRotations(date);

    const earth = ephemeris.getHeliocentricAU(Body.Earth, date);
    const toEarth = earth.sub(moon.group.position).normalize();
    const rendered = moon.geographicOf(toEarth);

    const t = MakeTime(date);
    const g = GeoVector(Body.Moon, t, false);
    const reference = toBodyFixed(
      Body.Moon,
      date,
      unit({ x: -g.x, y: -g.y, z: -g.z })
    );
    expect(wrap180(rendered.longitudeDeg - lonDeg(reference))).toBeCloseTo(
      0,
      1
    );
    expect(rendered.latitudeDeg).toBeCloseTo(Math.asin(reference.z) / D, 1);
  });

  it('place le point subsolaire d’Apollo 11 côté jour (10,7° d’altitude)', () => {
    const date = new Date('1969-07-20T20:17:40Z');
    const { mechanics, moon } = harness();
    moon.group.position.copy(ephemeris.getHeliocentricAU(Body.Moon, date));
    mechanics.syncAxesFromEphemeris(date);
    mechanics.syncDatedSurfaceRotations(date);

    const toSun = moon.group.position.clone().negate().normalize();
    const subsolar = moon.geographicOf(toSun);
    const lat = 0.674 * D;
    const lon = 23.473 * D;
    const sl = subsolar.latitudeDeg * D;
    const sn = subsolar.longitudeDeg * D;
    const sin =
      Math.sin(lat) * Math.sin(sl) +
      Math.cos(lat) * Math.cos(sl) * Math.cos(lon - sn);
    expect(Math.asin(sin) / D).toBeCloseTo(10.7, 0);
  });
});

describe('phase datée de Mars et sauts temporels (intégration)', () => {
  const ephemeris = new EphemerisService();

  function harness(): {
    mechanics: OrbitalMechanics;
    bodies: Record<'moon' | 'mars', FakeSurfaceBody>;
  } {
    const mechanics = Object.create(
      OrbitalMechanics.prototype
    ) as OrbitalMechanics;
    const bodies = { moon: new FakeSurfaceBody(), mars: new FakeSurfaceBody() };
    Object.defineProperty(mechanics, 'config', { value: CELESTIAL_CONFIG });
    Object.defineProperty(mechanics, 'ephemeris', { value: ephemeris });
    Object.defineProperty(mechanics, 'bodies', { value: bodies });
    return { mechanics, bodies };
  }

  /** Positionne les corps, applique l'axe puis la phase datée, comme une image de rendu. */
  function renderAt(h: ReturnType<typeof harness>, date: Date): void {
    h.bodies.moon.group.position.copy(
      ephemeris.getHeliocentricAU(Body.Moon, date)
    );
    h.bodies.mars.group.position.copy(
      ephemeris.getHeliocentricAU(Body.Mars, date)
    );
    h.mechanics.syncAxesFromEphemeris(date);
    h.mechanics.syncDatedSurfaceRotations(date);
  }

  /** Point subsolaire RENDU de Mars et celui de la référence IAU indépendante. */
  function marsSubsolar(h: ReturnType<typeof harness>, date: Date) {
    const toSun = h.bodies.mars.group.position.clone().negate().normalize();
    const rendered = h.bodies.mars.geographicOf(toSun);
    const t = MakeTime(date);
    const s = GeoVector(Body.Sun, t, false);
    const m = GeoVector(Body.Mars, t, false);
    const ref = toBodyFixed(
      Body.Mars,
      date,
      unit({ x: s.x - m.x, y: s.y - m.y, z: s.z - m.z })
    );
    return { rendered, refLon: lonDeg(ref), refLat: Math.asin(ref.z) / D };
  }

  const DATES = [
    '2000-01-01T12:00:00Z',
    '2018-07-31T00:00:00Z',
    '2026-06-01T00:00:00Z',
    '2026-11-19T18:00:00Z',
  ].map((iso) => new Date(iso));

  it.each(DATES.map((d) => [d.toISOString(), d] as const))(
    'le point subsolaire rendu de Mars est celui du modèle IAU, %s',
    (_iso, date) => {
      const h = harness();
      renderAt(h, date);
      const { rendered, refLon, refLat } = marsSubsolar(h, date);
      expect(wrap180(rendered.longitudeDeg - refLon)).toBeCloseTo(0, 1);
      expect(rendered.latitudeDeg).toBeCloseTo(refLat, 1);
    }
  );

  it('suit un saut de date, puis un retour en arrière, sans mémoire de la phase précédente', () => {
    const h = harness();
    const seen: number[] = [];
    // Vers l'avant, vers l'arrière (temps inversé), retour au point de départ.
    for (const date of [DATES[0], DATES[3], DATES[1], DATES[0]]) {
      renderAt(h, date);
      const { rendered, refLon } = marsSubsolar(h, date);
      expect(wrap180(rendered.longitudeDeg - refLon)).toBeCloseTo(0, 1);
      seen.push(rendered.longitudeDeg);
    }
    // Même date, même rendu : la phase n'est pas un cumul.
    expect(seen[3]).toBeCloseTo(seen[0], 9);
  });

  it('ignore une phase quelconque héritée (pause, images sautées, intégration)', () => {
    const fresh = harness();
    renderAt(fresh, DATES[2]);
    const dirty = harness();
    dirty.bodies.mars.setSurfaceRotation(2.3);
    dirty.bodies.moon.setSurfaceRotation(-4.1);
    renderAt(dirty, DATES[2]);
    const a = marsSubsolar(fresh, DATES[2]).rendered;
    const b = marsSubsolar(dirty, DATES[2]).rendered;
    expect(b.longitudeDeg).toBeCloseTo(a.longitudeDeg, 9);
    // Rappeler la synchronisation à la même date est idempotent (une image sans temps écoulé).
    dirty.mechanics.syncDatedSurfaceRotations(DATES[2]);
    expect(marsSubsolar(dirty, DATES[2]).rendered.longitudeDeg).toBeCloseTo(
      a.longitudeDeg,
      9
    );
  });

  it('pose la Lune et Mars indépendamment dans la même passe', () => {
    const h = harness();
    renderAt(h, DATES[2]);
    const moonBefore = h.bodies.moon.geographicOf(new THREE.Vector3(1, 0, 0));
    h.bodies.mars.setSurfaceRotation(1);
    h.mechanics.syncDatedSurfaceRotations(DATES[2]);
    expect(h.bodies.moon.geographicOf(new THREE.Vector3(1, 0, 0))).toEqual(
      moonBefore
    );
  });
});

/**
 * CÉRÈS, VESTA ET LES LUNES (2026-12-24) : l'axe et la phase d'un modèle publié, par la chaîne de scène réelle.
 *
 * La référence est le point subsolaire d'Horizons (quantité 15, pôle de l'UAI, lu le 2026-12-24 depuis le centre
 * de la Terre), qui ne doit rien à ce code. Horizons l'écrit à l'instant où la lumière QUITTE le corps, donc une
 * durée de trajet avant l'heure de la ligne, et en latitude planétographique de son ellipsoïde.
 */
describe('rotation publiée : Cérès, Vesta, Éros et les lunes', () => {
  const service = horizonsServiceFromDisk();
  const ephemeris = new EphemerisService();
  const published = snapshot.naifRotation.bodies as unknown as Record<
    string,
    {
      system: number | null;
      radiiKm: number[] | null;
      rotation: {
        poleRaDeg: number[];
        nutPrecPm: number[] | null;
        pmDeg: number;
        pmRateDegPerDay: number;
      };
    }
  >;

  function sceneSubsolar(name: string, date: Date, toSun: THREE.Vector3) {
    const mechanics = Object.create(
      OrbitalMechanics.prototype
    ) as OrbitalMechanics;
    const body = new FakeSurfaceBody();
    Object.defineProperty(mechanics, 'config', { value: CELESTIAL_CONFIG });
    Object.defineProperty(mechanics, 'ephemeris', { value: ephemeris });
    Object.defineProperty(mechanics, 'bodies', { value: { [name]: body } });
    mechanics.syncAxesFromEphemeris(date);
    mechanics.syncDatedSurfaceRotations(date);
    return body.geographicOf(toSun);
  }

  it('chaque modèle est celui du noyau relevé, termes périodiques compris', () => {
    expect([...PUBLISHED_ROTATIONS.keys()].sort()).toEqual(
      [...PUBLISHED_ROTATION_BODIES, ...ARTICLE_SHAPES.keys()].sort()
    );
    for (const [name, { model, angles }] of PUBLISHED_ROTATIONS) {
      // Hauméa n'est pas au noyau : `articleShapes.test.ts` la confronte à son occultation.
      if (ARTICLE_SHAPES.has(name)) continue;
      const { rotation, system } = published[name]!;
      // Ida et Lutetia sont écrites dans le repère de leur carte : Horizons les confronte ci-dessous.
      if (Object.keys(mapFrameOf(name)!).length > 0) continue;
      expect(model.poleRaDeg).toEqual(rotation.poleRaDeg);
      expect(model.pmDeg).toBe(rotation.pmDeg);
      expect(model.nutPrecPm ?? null).toEqual(rotation.nutPrecPm);
      // Un modèle à termes périodiques sans ses arguments lèverait ; un système oublié se verrait ici.
      expect(angles.length > 0, name).toBe(system !== null && system < 9);
    }
  });

  // [corps, date UT, longitude, latitude planétographique, trajet de la lumière en minutes]
  it.each([
    ['ceres', '2015-03-06T12:00:00Z', 97.382687, 4.189758, 27.71710258],
    ['ceres', '2016-06-28T00:00:00Z', 108.863157, 2.124106, 25.74620973],
    ['ceres', '2018-08-29T01:30:00Z', 324.727426, -2.228822, 29.0435451],
    ['vesta', '2011-07-16T04:00:00Z', 73.681262, -38.187224, 10.46606303],
    ['vesta', '2011-10-14T00:00:00Z', 257.904563, -38.709831, 14.88650272],
    ['vesta', '2012-06-10T00:00:00Z', 254.656581, -11.819055, 27.59200396],
    ['eros', '2000-02-14T15:33:00Z', 58.572107, 86.065464, 14.35687084],
    ['eros', '2000-07-24T00:00:00Z', 331.829068, -60.210129, 6.4032727],
    ['eros', '2001-02-12T19:44:00Z', 91.206308, -89.358327, 17.58630478],
    ['gaspra', '1991-10-29T22:26:00Z', 339.945498, 20.970797, 22.8288671],
    ['gaspra', '2005-01-14T09:00:00Z', 156.840922, -9.74483, 26.07393198],
    ['gaspra', '2026-12-24T00:00:00Z', 12.389631, 85.796857, 25.04022782],
    ['ida', '1993-08-28T16:48:00Z', 321.592245, -73.914003, 29.90512564],
    ['ida', '2005-01-14T09:00:00Z', 348.405708, -61.577794, 30.96938859],
    ['ida', '2026-12-24T00:00:00Z', 229.649204, -2.298391, 23.87191375],
    ['lutetia', '2010-07-10T15:40:00Z', 134.659295, 61.96528, 25.34091732],
    ['lutetia', '2005-01-14T09:00:00Z', 173.950641, -84.230604, 16.17188242],
    ['lutetia', '2026-12-24T00:00:00Z', 105.492422, 9.807479, 23.48560914],
    // Lus le 2026-12-27. Horizons porte pour ces deux-là le noyau de leur mission. Pour Bennu, la version 1.6 : elle ne diffère de
    // la 1.7, celle de la scène, que loin du séjour d'OSIRIS-REx (1,2° fin 2026).
    ['bennu', '2020-10-20T21:50:00Z', 20.060565, 1.428031, 18.51693318],
    ['bennu', '2019-06-12T00:00:00Z', 52.161616, 2.786216, 8.40882633],
    ['didymos', '2022-09-26T23:14:00Z', 318.570197, -15.074341, 0.62937581],
  ])(
    '%s, %s : le point subsolaire est celui d’Horizons',
    (name, iso, lon, latGraphic, lightMinutes) => {
      // Horizons convertit sur son rayon équatorial `a` et son rayon polaire, même pour Vesta et ses trois axes.
      const [a, c] = {
        ceres: [482.1, 445.94],
        vesta: [284.62, 226.33],
        eros: [17, 5.5],
        gaspra: [9.1, 4.4],
        ida: [26.8, 7.6],
        lutetia: [62, 46.5],
        bennu: [0.2831, 0.2497],
        didymos: [0.3917, 0.2919],
      }[name]!;
      // Horizons parle dans le repère de l'UAI. La carte d'Ida met le nord à l'opposé (latitude et longitude changent de
      // signe), celle de Lutetia a son méridien origine 164,7° plus à l'ouest.
      const flipped = name === 'ida' ? -1 : 1;
      const latitude =
        (flipped * Math.atan(Math.tan(latGraphic * D) * (c! / a!) ** 2)) / D;
      const longitude = flipped * lon + (name === 'lutetia' ? 164.7 : 0);
      const date = new Date(Date.parse(iso) - lightMinutes * 60_000);
      const seen = sceneSubsolar(
        name,
        date,
        service.getHeliocentricAU(name, date)!.clone().negate().normalize()
      );
      expect(Math.abs(wrap180(seen.longitudeDeg - longitude))).toBeLessThan(1);
      expect(Math.abs(seen.latitudeDeg - latitude)).toBeLessThan(0.1);
    }
  );

  /**
   * LÀ OÙ UNE SONDE S'EST POSÉE (2026-12-27). Rien n'est ajusté : l'axe et la phase sont ceux du noyau de la mission, le lieu celui
   * de l'UAI ou d'un article, l'instant et la trajectoire ceux d'Horizons.
   */
  const place = (body: string, name: string): { lat: number; lon: number } =>
    (
      JSON.parse(
        readFileSync(`public/assets/gazetteer/${body}.json`, 'utf8')
      ) as { name: string; lat: number; lon: number }[]
    ).find((f) => f.name === name)!;
  /** Angle au centre entre deux lieux, en degrés. */
  const apart = (
    a: { latitudeDeg: number; longitudeDeg: number },
    b: { lat: number; lon: number }
  ): number =>
    Math.acos(
      Math.sin(a.latitudeDeg * D) * Math.sin(b.lat * D) +
        Math.cos(a.latitudeDeg * D) *
          Math.cos(b.lat * D) *
          Math.cos((a.longitudeDeg - b.lon) * D)
    ) / D;

  it('OSIRIS-REx touche Bennu dans le cratère Hokioi', () => {
    const at = new Date('2020-10-20T21:50:11Z');
    const under = sceneSubsolar(
      'bennu',
      at,
      service
        .getHeliocentricAU('osiris-rex', at)!
        .clone()
        .sub(service.getHeliocentricAU('bennu', at)!)
        .normalize()
    );
    expect(apart(under, place('bennu', 'Hokioi'))).toBeLessThan(1.5);
  });

  it('DART frappe Dimorphos entre les rochers Atabaque et Bodhran', () => {
    // La trajectoire s'arrête à 3 km : elle est prolongée en ligne droite jusqu'au sol, car DART arrivait à 25 m du centre.
    const strike = contacts.contacts.find((c) => c.body === 'dimorphos')!;
    const from = (iso: string) => {
      const at = new Date(iso);
      return service
        .getHeliocentricAU('dart', at)!
        .clone()
        .sub(service.getHeliocentricAU('didymos', at)!)
        .sub(service.getHeliocentricAU('dimorphos', at)!)
        .multiplyScalar(KM_PER_AU);
    };
    const [before, last] = [
      from('2022-09-26T23:14:20.000Z'),
      from('2022-09-26T23:14:23.700Z'),
    ];
    const ground = new THREE.Ray(
      last,
      last.clone().sub(before).normalize()
    ).intersectSphere(
      new THREE.Sphere(new THREE.Vector3(), strike.distanceKm),
      new THREE.Vector3()
    )!;
    const hit = sceneSubsolar(
      'dimorphos',
      new Date(strike.at),
      ground.normalize()
    );
    for (const rock of ['Atabaque Saxum', 'Bodhran Saxum'])
      expect(apart(hit, place('dimorphos', rock)), rock).toBeLessThan(5);
  });

  /** Tout ce que l'ESOC a mesuré de 67P, lu dans ses fichiers à des dates que la dérive livrée ne connaît pas. */
  it('67P : la scène suit l’orientation mesurée pendant toute la mission, à moins d’un degré', () => {
    const { witnesses, knots, uniform } = measuredSpin['churyumov-gerasimenko'];
    const rotation = PUBLISHED_ROTATIONS.get('churyumov-gerasimenko')!;
    expect(rotation.model.pmDrift).toEqual(knots);
    expect(rotation.model.pmRateDegPerDay).toBe(uniform.pmRateDegPerDay);
    const still = { ...rotation, model: { ...rotation.model } };
    delete (still.model as { pmDrift?: unknown }).pmDrift;
    const gaps = witnesses.map(({ at, poleRaDeg, poleDecDeg, pmDeg }) => {
      const date = new Date(at);
      const p = primeMeridianEquatorial(poleRaDeg, poleDecDeg, pmDeg);
      const measured = equatorialToScene(p.x, p.y, p.z);
      const gap = (r: typeof rotation) =>
        ephemeris.getPublishedMeridian(r, date).angleTo(measured) / D;
      expect(gap(rotation), at).toBeLessThan(1);
      const n = northPoleEquatorial(poleRaDeg, poleDecDeg);
      expect(
        ephemeris
          .getPublishedPole(rotation, date)
          .angleTo(equatorialToScene(n.x, n.y, n.z)) / D,
        at
      ).toBeLessThan(0.5);
      return gap(still);
    });
    // Sans la dérive, la même rotation uniforme montrait une autre face dès 2015 : jusqu'à 88 degrés à ces dates.
    expect(gaps[0]).toBeLessThan(0.5);
    expect(Math.max(...gaps)).toBeGreaterThan(80);
  });

  it('Rosetta finit sur le sol de 67P, et reste au même endroit pendant que le noyau tourne', () => {
    const contact = contacts.contacts.find(
      (c) => c.probe === 'rosetta' && c.body === 'churyumov-gerasimenko'
    )!;
    const under = (at: Date) => {
      const from = service
        .getHeliocentricAU('rosetta', at)!
        .clone()
        .sub(service.getHeliocentricAU('churyumov-gerasimenko', at)!)
        .multiplyScalar(KM_PER_AU);
      return {
        km: from.length(),
        ...sceneSubsolar('churyumov-gerasimenko', at, from.normalize()),
      };
    };
    const landed = Date.parse(contact.at);
    const down = under(new Date(landed));
    // Le sol du modèle livré, le long de cette direction : la dernière surface rencontrée depuis le centre.
    const file = readFileSync(
      'public/assets/models/churyumov-gerasimenko/churyumov-gerasimenko_shape_4k.glb'
    );
    const { scene } = parseShapeGlb(
      file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength)
    );
    const meshes: THREE.Mesh[] = [];
    scene.updateMatrixWorld(true);
    scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      o.material = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
      meshes.push(o);
    });
    const ground = new THREE.Raycaster(
      new THREE.Vector3(),
      geographicToLocalDirection(down.latitudeDeg, down.longitudeDeg)
    )
      .intersectObjects(meshes)
      .at(-1)!.distance;
    expect(Math.abs(ground - down.km)).toBeLessThan(0.03);
    // Le noyau a fait un tour complet entre-temps.
    for (const hours of [1, 4, 8, 12])
      expect(
        apart(under(new Date(landed + hours * 3_600_000)), {
          lat: down.latitudeDeg,
          lon: down.longitudeDeg,
        }),
        `${hours} h`
      ).toBeLessThan(0.5);
  });

  it.each([
    // Potiszil et al. 2023 (PMC10381145) : premier contact à 4,30° N et 206,47° E ; JAXA : 22 h 29 UTC.
    ['ryugu', '2019-02-21T22:29:00Z', { lat: 4.3, lon: 206.47 }],
    // Hayabusa n'a pas de trajectoire chez Horizons avant 2009 : le lieu est la région que l'UAI a nommée d'après elle.
    ['itokawa', '2005-11-19T21:10:00Z', place('itokawa', 'MUSES C Regio')],
  ] as const)(
    '%s : la sonde descendait face au Soleil, il est donc midi là où elle se pose',
    (name, iso, site) => {
      const at = new Date(iso);
      const noon = sceneSubsolar(
        name,
        at,
        service.getHeliocentricAU(name, at)!.clone().negate().normalize()
      );
      expect(Math.abs(wrap180(noon.longitudeDeg - site.lon))).toBeLessThan(5);
    }
  );

  it('Dimorphos montre toujours la même face à Didymos, jusqu’à l’impact', () => {
    for (const iso of [
      '2021-12-01T03:00:00Z',
      '2022-07-14T17:00:00Z',
      '2022-09-26T22:00:00Z',
    ]) {
      const at = new Date(iso);
      const towards = service
        .getHeliocentricAU('dimorphos', at)!
        .clone()
        .negate()
        .normalize();
      expect(
        apart(sceneSubsolar('dimorphos', at, towards), { lat: 0, lon: 0 }),
        iso
      ).toBeLessThan(5);
    }
  });

  const PLANETS: Record<number, Body> = {
    4: Body.Mars,
    5: Body.Jupiter,
    6: Body.Saturn,
    7: Body.Uranus,
    8: Body.Neptune,
    9: Body.Pluto,
  };

  // Horizons, quantités 15 et 21, lues le 2026-12-24. Il compte les longitudes vers l'OUEST pour un corps direct et vers
  // l'EST pour un corps rétrograde (il l'écrit dans son en-tête) : elles sont ici toutes ramenées à l'Est.
  // [lune, date UT, longitude Est, latitude planétographique, trajet de la lumière en minutes]
  it.each([
    ['phobos', '1989-08-25T04:00:00Z', 308.338701, 44.994548, 21.93020742],
    ['phobos', '2005-01-14T09:00:00Z', 254.676901, 29.515522, 17.96383565],
    ['phobos', '2026-12-24T00:00:00Z', 78.172481, 28.446679, 8.14193012],
    ['deimos', '1989-08-25T04:00:00Z', 325.892359, 46.722808, 21.93085783],
    ['deimos', '2005-01-14T09:00:00Z', 152.675687, 30.779982, 17.96246985],
    ['deimos', '2026-12-24T00:00:00Z', 141.057633, 31.232953, 8.14089156],
    ['io', '1989-08-25T04:00:00Z', 212.72024, 2.526786, 46.40644354],
    ['io', '2005-01-14T09:00:00Z', 181.028153, -2.441535, 43.75183135],
    ['io', '2026-12-24T00:00:00Z', 246.150039, -0.010152, 39.11314813],
    ['europa', '1989-08-25T04:00:00Z', 165.877401, 2.760763, 46.3860874],
    ['europa', '2005-01-14T09:00:00Z', 299.805628, -1.972201, 43.7998775],
    ['europa', '2026-12-24T00:00:00Z', 30.313864, -0.490615, 39.14687047],
    ['ganymede', '1989-08-25T04:00:00Z', 52.06451, 2.393794, 46.4496488],
    ['ganymede', '2005-01-14T09:00:00Z', 268.87747, -2.275824, 43.78673299],
    ['ganymede', '2026-12-24T00:00:00Z', 192.148471, 0.057978, 39.06445116],
    ['callisto', '1989-08-25T04:00:00Z', 215.158366, 2.301654, 46.34887773],
    ['callisto', '2005-01-14T09:00:00Z', 22.031552, -2.310998, 43.86467544],
    ['callisto', '2026-12-24T00:00:00Z', 269.590082, -0.160991, 39.13332951],
    ['amalthea', '1989-08-25T04:00:00Z', 168.657896, 10.339435, 46.41347825],
    ['amalthea', '2005-01-14T09:00:00Z', 87.803741, -9.393427, 43.77381743],
    ['amalthea', '2026-12-24T00:00:00Z', 97.871483, 0.933319, 39.11689378],
    ['mimas', '1989-08-25T04:00:00Z', 107.17733, 29.830562, 78.28685532],
    ['mimas', '2005-01-14T09:00:00Z', 94.945066, -27.251017, 67.16349559],
    ['mimas', '2026-12-24T00:00:00Z', 330.441019, -10.738207, 76.99561916],
    ['enceladus', '1989-08-25T04:00:00Z', 219.996684, 26.703947, 78.27835964],
    ['enceladus', '2005-01-14T09:00:00Z', 259.496062, -24.262722, 67.16200493],
    ['enceladus', '2026-12-24T00:00:00Z', 1.317687, -9.493026, 77.00140245],
    ['tethys', '1989-08-25T04:00:00Z', 351.681798, 25.998641, 78.30201169],
    ['tethys', '2005-01-14T09:00:00Z', 308.037002, -22.857518, 67.1727714],
    ['tethys', '2026-12-24T00:00:00Z', 219.609833, -8.190717, 76.97493308],
    ['dione', '1989-08-25T04:00:00Z', 202.200224, 25.524814, 78.26963233],
    ['dione', '2005-01-14T09:00:00Z', 88.187652, -23.162332, 67.16367769],
    ['dione', '2026-12-24T00:00:00Z', 352.455396, -9.017156, 77.00869626],
    ['rhea', '1989-08-25T04:00:00Z', 119.240791, 25.646923, 78.27567531],
    ['rhea', '2005-01-14T09:00:00Z', 196.731407, -22.702144, 67.13790073],
    ['rhea', '2026-12-24T00:00:00Z', 125.939887, -8.890353, 76.97222159],
    ['titan', '1989-08-25T04:00:00Z', 202.26352, 25.164847, 78.22690778],
    ['titan', '2005-01-14T09:00:00Z', 204.47665, -22.798736, 67.10734242],
    ['titan', '2026-12-24T00:00:00Z', 256.158531, -9.048708, 76.96061221],
    ['iapetus', '1989-08-25T04:00:00Z', 301.934026, 10.966133, 78.3906318],
    ['iapetus', '2005-01-14T09:00:00Z', 184.921344, -8.081909, 66.97162447],
    ['iapetus', '2026-12-24T00:00:00Z', 78.228662, -12.502663, 77.02762877],
    ['ariel', '1989-08-25T04:00:00Z', 228.415157, -71.665819, 156.67964166],
    ['ariel', '2005-01-14T09:00:00Z', 359.063913, -11.17053, 173.00046199],
    ['ariel', '2026-12-24T00:00:00Z', 223.381239, 74.334658, 154.39681443],
    ['umbriel', '1989-08-25T04:00:00Z', 231.673089, -71.549415, 156.6789877],
    ['umbriel', '2005-01-14T09:00:00Z', 42.183387, -11.118038, 173.00103486],
    ['umbriel', '2026-12-24T00:00:00Z', 328.660898, 74.110505, 154.40282986],
    ['titania', '1989-08-25T04:00:00Z', 303.13262, -71.545781, 156.68496916],
    ['titania', '2005-01-14T09:00:00Z', 211.376112, -11.159815, 172.96970741],
    ['titania', '2026-12-24T00:00:00Z', 57.978703, 74.02441, 154.40346923],
    ['oberon', '1989-08-25T04:00:00Z', 188.797916, -71.595053, 156.67282178],
    ['oberon', '2005-01-14T09:00:00Z', 40.005296, -11.186981, 173.01462807],
    ['oberon', '2026-12-24T00:00:00Z', 150.380512, 73.874544, 154.39104296],
    ['miranda', '1989-08-25T04:00:00Z', 19.154471, -68.799795, 156.68416453],
    ['miranda', '2005-01-14T09:00:00Z', 351.035944, -11.429007, 172.99707628],
    ['miranda', '2026-12-24T00:00:00Z', 189.21258, 78.25721, 154.39758307],
    ['triton', '1989-08-25T04:00:00Z', 328.842742, -45.415606, 246.04410499],
    ['triton', '2005-01-14T09:00:00Z', 195.111827, -49.300572, 257.70859982],
    ['triton', '2026-12-24T00:00:00Z', 102.142912, -28.749018, 248.40997877],
    ['proteus', '1989-08-25T04:00:00Z', 115.11895, -27.266634, 246.03036797],
    ['proteus', '2005-01-14T09:00:00Z', 305.389847, -32.93372, 257.7243384],
    ['proteus', '2026-12-24T00:00:00Z', 261.49514, -21.87249, 248.41087711],
    ['charon', '1989-08-25T04:00:00Z', 70.866314, 3.687173, 249.18185839],
    ['charon', '2005-01-14T09:00:00Z', 24.399768, 35.217391, 263.86392462],
    ['charon', '2026-12-24T00:00:00Z', 100.150121, 60.108178, 303.5354487],
    ['pluto', '1989-08-25T04:00:00Z', 250.866551, 3.687176, 249.1814863],
    ['pluto', '2005-01-14T09:00:00Z', 204.399899, 35.21751, 263.86310817],
    ['pluto', '2026-12-24T00:00:00Z', 280.150528, 60.108115, 303.53554617],
  ] as [string, string, number, number, number][])(
    '%s, %s : le point subsolaire est celui d’Horizons',
    (name, iso, lon, latGraphic, lightMinutes) => {
      const { system, radiiKm } = published[name]!;
      const [a, , c] = radiiKm!;
      const latitude = Math.atan(Math.tan(latGraphic * D) * (c! / a!) ** 2) / D;
      const date = new Date(Date.parse(iso) - lightMinutes * 60_000);
      // Le Soleil vu de la planète : l'écart avec la lune ne dépasse pas 0,15° (Callisto).
      const toSun = ephemeris
        .getHeliocentricAU(PLANETS[system!]!, date)
        .negate()
        .normalize();
      const seen = sceneSubsolar(name, date, toSun);
      expect(Math.abs(wrap180(seen.longitudeDeg - lon))).toBeLessThan(0.3);
      expect(Math.abs(seen.latitudeDeg - latitude)).toBeLessThan(0.1);
    }
  );
});
