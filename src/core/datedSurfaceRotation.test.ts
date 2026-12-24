import * as THREE from 'three';
import { Body, GeoVector, MakeTime, RotationAxis } from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import {
  DATED_ROTATION_BODIES,
  PUBLISHED_ROTATIONS,
} from '@/config/datedRotation';
import snapshot from '@/config/factSources.snapshot.json';
import { horizonsServiceFromDisk } from './horizonsTestFixture';
import { OrbitalMechanics } from './OrbitalMechanics';
import { EphemerisService } from './EphemerisService';
import { primeMeridianEquatorial } from './bodyRotation';
import { localDirectionToGeographic } from './frames';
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
    expect(listed.sort()).toEqual(['mars', 'moon']);
  });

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
 * CÉRÈS ET VESTA (2026-12-24) : l'axe et la phase d'un modèle publié, par la chaîne de scène réelle.
 *
 * La référence est le point subsolaire d'Horizons (quantité 15, pôle de l'UAI, lu le 2026-12-24 depuis le centre
 * de la Terre), qui ne doit rien à ce code. Horizons l'écrit à l'instant où la lumière QUITTE le corps, donc une
 * durée de trajet avant l'heure de la ligne, et en latitude planétographique de son ellipsoïde.
 */
describe('Cérès et Vesta : rotation publiée', () => {
  const service = horizonsServiceFromDisk();
  const ephemeris = new EphemerisService();
  const published = snapshot.naifRotation.bodies as unknown as Record<
    string,
    {
      naifId: number;
      rotation: {
        poleRaDeg: number[];
        poleDecDeg: number[];
        nutPrecRa: number[] | null;
        pmDeg: number;
        pmRateDegPerDay: number;
      };
    }
  >;

  function sceneSubsolar(name: string, date: Date) {
    const mechanics = Object.create(
      OrbitalMechanics.prototype
    ) as OrbitalMechanics;
    const body = new FakeSurfaceBody();
    Object.defineProperty(mechanics, 'config', { value: CELESTIAL_CONFIG });
    Object.defineProperty(mechanics, 'ephemeris', { value: ephemeris });
    Object.defineProperty(mechanics, 'bodies', { value: { [name]: body } });
    mechanics.syncAxesFromEphemeris(date);
    mechanics.syncDatedSurfaceRotations(date);
    return body.geographicOf(
      service.getHeliocentricAU(name, date)!.clone().negate().normalize()
    );
  }

  it('les valeurs de la table sont celles du noyau relevé', () => {
    expect([...PUBLISHED_ROTATIONS.keys()].sort()).toEqual(['ceres', 'vesta']);
    for (const [name, model] of PUBLISHED_ROTATIONS) {
      const { rotation } = published[name]!;
      expect(rotation.poleRaDeg).toEqual([model.poleRaDeg, 0, 0]);
      expect(rotation.poleDecDeg).toEqual([model.poleDecDeg, 0, 0]);
      expect(rotation.nutPrecRa).toBeNull();
      expect(rotation.pmDeg).toBe(model.pmDeg);
      expect(rotation.pmRateDegPerDay).toBe(model.pmRateDegPerDay);
      // Main droite : le pôle publié porte le sens de rotation.
      expect(model.pmRateDegPerDay).toBeGreaterThan(0);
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
  ])(
    '%s, %s : le point subsolaire est celui d’Horizons',
    (name, iso, lon, latGraphic, lightMinutes) => {
      // Horizons convertit sur son rayon équatorial `a` et son rayon polaire, même pour Vesta et ses trois axes.
      const [a, c] = name === 'ceres' ? [482.1, 445.94] : [284.62, 226.33];
      const latitude = Math.atan(Math.tan(latGraphic * D) * (c! / a!) ** 2) / D;
      const seen = sceneSubsolar(
        name,
        new Date(Date.parse(iso) - lightMinutes * 60_000)
      );
      expect(Math.abs(wrap180(seen.longitudeDeg - lon))).toBeLessThan(1);
      expect(Math.abs(seen.latitudeDeg - latitude)).toBeLessThan(0.1);
    }
  );
});
