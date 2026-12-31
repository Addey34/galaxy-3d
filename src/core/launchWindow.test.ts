import { readFileSync } from 'node:fs';
import { Body } from 'astronomy-engine';
import { describe, expect, it } from 'vitest';
import orbitInsertions from '@/seo/orbitInsertions.json';
import surfaceContacts from '@/seo/surfaceContacts.json';
import flybyEvents from '@/seo/flybyEvents.json';
import realTrips from '@/config/realTrips.json';
import { launchPlanet } from '@/config/launchPlanets';
import { SPACECRAFT_RECORDS } from '@/registry/spacecraft';
import {
  arrivalOf,
  boostKmS,
  halfEllipseDays,
  lambert,
  meetingDays,
  TripPlanner,
  windowsOf,
  type Vec,
} from './launchWindow';
import { MU_SUN_AU3_PER_DAY2, propagateTwoBody } from './twoBodyPropagation';
import * as THREE from 'three';

const DAY = 86_400_000;
const KM_S = 149_597_870.7 / 86_400;
const dir = 'public/assets/ephemerides/';
const manifest = JSON.parse(readFileSync(`${dir}manifest.json`, 'utf8')) as {
  bodies: Record<
    string,
    {
      file: string;
      startJdTdb: number;
      stepDays: number;
      sampleCount: number;
    }
  >;
};

/** L'état d'une vraie sonde (Horizons, écliptique J2000, autour du Soleil) à l'échantillon `i`, compté depuis la fin s'il est négatif. */
function sample(name: string, i: number): { r: Vec; v: Vec; jd: number } {
  const entry = manifest.bodies[name]!;
  const bytes = readFileSync(dir + entry.file);
  const at = i < 0 ? entry.sampleCount + i : i;
  const width = bytes.length / entry.sampleCount / 6;
  const read = (k: number): number =>
    width === 8
      ? bytes.readDoubleLE((at * 6 + k) * 8)
      : bytes.readFloatLE((at * 6 + k) * 4);
  return {
    r: [read(0), read(1), read(2)],
    v: [read(3), read(4), read(5)],
    jd: entry.startJdTdb + at * entry.stepDays,
  };
}

describe('partir vers une autre planète', () => {
  it('retrouve la vitesse réelle d’InSight, de Curiosity et de Perseverance entre deux points de leur route', () => {
    for (const probe of [
      'insight',
      'perseverance',
      'curiosity',
      'mariner-2',
      'mars-pathfinder',
    ]) {
      // Dix jours après la Terre, dix jours avant l'arrivée : seul le Soleil compte entre les deux.
      const a = sample(probe, 10);
      const b = sample(
        probe,
        // La trajectoire de Mariner 2 continue après Vénus, atteinte au 109e jour.
        probe === 'mariner-2' ? 98 : -12
      );
      const path = lambert(a.r, b.r, b.jd - a.jd, [0, 0, 1])!;
      const off =
        Math.hypot(
          path.v1[0] - a.v[0],
          path.v1[1] - a.v[1],
          path.v1[2] - a.v[2]
        ) * KM_S;
      expect(off, `${probe} : ${off} km/s`).toBeLessThan(0.05);
    }
  });

  it('referme son propre trajet : propagé, il arrive où on l’attend, ellipse ou hyperbole', () => {
    for (const [r2, days] of [
      [[-1.4, 0.5, 0.05], 220],
      [[0.2, 1.5, -0.03], 60],
      [[0.6, -1.2, 0.02], 380],
      [[-4.9, 1.2, 0.1], 300],
    ] as [Vec, number][]) {
      const r1: Vec = [1, 0.02, 0];
      const { v1 } = lambert(r1, r2, days, [0, 0, 1])!;
      const end = propagateTwoBody(
        new THREE.Vector3(...r1),
        new THREE.Vector3(...v1),
        days,
        MU_SUN_AU3_PER_DAY2
      )!;
      expect(end.distanceTo(new THREE.Vector3(...r2))).toBeLessThan(1e-6);
    }
    expect(lambert([1, 0, 0], [-1.5, 0, 0], 250, [0, 0, 1])).toBeNull();
  });

  it('donne la durée et l’attente des manuels : 259 jours, 780 jours', () => {
    expect(
      halfEllipseDays(launchPlanet('earth'), launchPlanet('mars'))
    ).toBeCloseTo(259, 0);
    // NSSDCA, « Synodic period » : Mars 779,94 jours, Vénus 583,92, Jupiter 398,88.
    expect(
      meetingDays(launchPlanet('earth'), launchPlanet('mars'))
    ).toBeCloseTo(779.94, 0);
    expect(
      meetingDays(launchPlanet('earth'), launchPlanet('venus'))
    ).toBeCloseTo(583.92, 0);
    expect(
      meetingDays(launchPlanet('earth'), launchPlanet('jupiter'))
    ).toBeCloseTo(398.88, 0);
    // S'éloigner sans vitesse restante demande la vitesse de libération moins celle de l'orbite basse.
    expect(boostKmS(0, 398_600.4, 6678)).toBeCloseTo(3.2, 1);
  });

  it('propose la fenêtre où les quinze vraies sondes sont parties vers Mars', () => {
    const planner = new TripPlanner(
      launchPlanet('earth'),
      launchPlanet('mars')
    );
    const gaps: Record<string, number> = {};
    for (const real of realTrips.filter((r) => r.to === 'mars')) {
      const launch = Date.parse(real.launch);
      const sweep = planner.sweep(launch - 390 * DAY, 780, 3);
      const near = windowsOf(sweep, planner.cycle).reduce((a, b) =>
        Math.abs(a.departMs - launch) < Math.abs(b.departMs - launch) ? a : b
      );
      gaps[real.probe] = Math.round((launch - near.departMs) / DAY);
    }
    // ExoMars (57 jours) et Phoenix (42) ont pris l'autre trajet de la même fenêtre, plus long ou plus court ; les autres, le meilleur mois.
    const off = Object.values(gaps)
      .map(Math.abs)
      .sort((a, b) => a - b);
    expect(off.at(-1), JSON.stringify(gaps)).toBeLessThan(60);
    expect(off[Math.floor(off.length / 2)]).toBeLessThan(10);
  }, 60_000);

  it('écrit pour chaque vraie sonde la date de sa fiche et celle de son arrivée calculée', () => {
    const events = [
      ...orbitInsertions.insertions,
      ...surfaceContacts.contacts,
      ...flybyEvents.events.map((e) => ({ ...e, at: e.closestAt })),
    ];
    for (const real of realTrips) {
      const record = SPACECRAFT_RECORDS.find((r) => r.id === real.probe)!;
      expect(real.launch, real.probe).toBe(record.launchDate);
      const first = events
        .filter((e) => e.probe === real.probe && e.body === real.to)
        .map((e) => e.at)
        .sort()[0];
      const entry = manifest.bodies[real.probe]!;
      const end = new Date(
        (entry.startJdTdb +
          (entry.sampleCount - 1) * entry.stepDays -
          2_440_587.5) *
          DAY
      ).toISOString();
      expect(
        Math.abs(Date.parse(real.arrive) - Date.parse(first ?? end)),
        real.probe
      ).toBeLessThan(1.5 * DAY);
    }
  });

  it('trouve la fenêtre de fin 2028 vers Mars, puis le retour', () => {
    const go = new TripPlanner(launchPlanet('earth'), launchPlanet('mars'));
    const [out] = windowsOf(
      go.sweep(Date.parse('2026-12-31'), 1000, 4),
      go.cycle
    );
    expect(new Date(out!.departMs).toISOString()).toMatch(/^2028-1[12]/);
    const back = new TripPlanner(launchPlanet('mars'), launchPlanet('earth'));
    const [home] = windowsOf(back.sweep(arrivalOf(out!), 900, 4), back.cycle);
    // Un aller-retour économe demande d'attendre plus d'un an sur place.
    expect((home!.departMs - arrivalOf(out!)) / DAY).toBeGreaterThan(300);
  });

  it('lit les planètes du catalogue', () => {
    expect(launchPlanet('mars').body).toBe(Body.Mars);
    expect(launchPlanet('jupiter').year).toBeGreaterThan(4300);
  });
});
