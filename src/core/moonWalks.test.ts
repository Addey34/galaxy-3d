import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { landingSitesOf } from '@/config/landingSites';
import {
  decodeWalk,
  metresBetween,
  outingAt,
  walkAt,
  WALK_MPS,
  type MoonWalkFile,
} from './moonWalks';
import { ROUTE_NAMES, routeBody } from './roverRoutes';

const file = JSON.parse(
  readFileSync('public/assets/routes/moon.json', 'utf8')
) as MoonWalkFile;
const walks = file.walks.map(decodeWalk);
const walk = (name: string, outing = 1) =>
  walks.find((w) => w.name === name && w.outing === outing)!;
const place = (w: (typeof walks)[number], i: number) => ({
  lat: w.latitudes[i]!,
  lon: w.longitudes[i]!,
});

describe('les pas des astronautes', () => {
  it('sont ceux des six missions annoncées, deux hommes par sortie, et leur voiture', () => {
    expect([...new Set(walks.map((w) => w.mission))]).toEqual(
      ROUTE_NAMES.filter((name) => routeBody(name) === 'moon')
    );
    for (const mission of new Set(walks.map((w) => w.mission))) {
      const mine = walks.filter((w) => w.mission === mission);
      for (const outing of new Set(mine.map((w) => w.outing)))
        expect(
          mine.filter((w) => w.outing === outing && !w.vehicle).length,
          `${mission}, sortie ${outing}`
        )
          // Les heures de Jim Irwin, ce jour-là, n'ont pas été publiées.
          .toBe(mission === 'Apollo 15' && outing === 2 ? 1 : 2);
      expect(mine.filter((w) => w.vehicle).map((w) => w.outing)).toEqual(
        Number(mission.slice(-2)) > 14 ? [1, 2, 3] : []
      );
    }
  });

  it('partent du module posé, à sa place sur la photo', () => {
    for (const w of walks) {
      const site = landingSitesOf('moon').find((s) => s.name === w.mission)!;
      const lon = site.lon > 180 ? site.lon - 360 : site.lon;
      // Le site et le relevé viennent de deux calages de la caméra LROC : quelques dizaines de mètres au plus.
      expect(metresBetween({ lat: site.lat, lon }, w), w.name).toBeLessThan(60);
      expect(Math.abs(w.times[0]! - Date.parse(site.date))).toBeLessThan(
        4 * 86_400_000
      );
    }
  });

  it('avancent dans le temps, sans saut impossible', () => {
    for (const w of walks)
      for (let i = 1; i < w.times.length; i += 1) {
        const seconds = (w.times[i]! - w.times[i - 1]!) / 1000;
        expect(seconds).toBeGreaterThanOrEqual(0);
        const metres = metresBetween(place(w, i - 1), place(w, i));
        // À bord, l'homme va où va la voiture.
        if (!w.vehicle && !w.aboard?.includes(i - 1))
          expect(metres).toBeLessThan(300);
      }
  });

  it('retrouvent le premier pas et la plus longue marche', () => {
    // La NASA date le premier pas de 02:56:15 UTC : Neil Armstrong est au pied de l'échelle, Buzz Aldrin encore à l'intérieur.
    const first = Date.parse('1969-07-21T02:56:15Z');
    const neil = walk('Neil Armstrong');
    expect(metresBetween(neil, walkAt(neil, first)!)).toBeLessThan(6);
    expect(walkAt(walk('Buzz Aldrin'), first)).toBeNull();
    // Apollo 14, deuxième sortie : vers le bord du cratère Cone, à 1,4 km.
    const shepard = walk('Alan Shepard', 2);
    const far = Math.max(
      ...[...shepard.times].map((_, i) =>
        metresBetween(shepard, place(shepard, i))
      )
    );
    expect(far).toBeGreaterThan(1300);
    expect(far).toBeLessThan(1500);
  });

  it('restent sur place, puis marchent pour arriver à l’heure', () => {
    const w = decodeWalk({
      ...file.walks[0]!,
      start: '1969-07-21T00:00:00Z',
      lat: 0,
      lon: 0,
      // 30 m vers l'est en 600 s, à peu près.
      steps: [600, 989, 0],
    });
    const at = (s: number) => walkAt(w, w.times[0]! + s * 1000);
    expect(at(-1)).toBeNull();
    expect(at(0)).toMatchObject({ points: 1, lon: 0, over: false });
    expect(at(500)).toMatchObject({ points: 1, lon: 0 });
    expect(at(600 - 15 / WALK_MPS)!.lon).toBeCloseTo(0.000989 / 2, 5);
    expect(at(600)).toMatchObject({ points: 2, lon: 0.000989, over: true });
  });

  it('marchent à l’allure du relevé', () => {
    const paces: number[] = [];
    for (const w of walks)
      for (let i = 1; i < w.times.length; i += 1) {
        const metres = metresBetween(place(w, i - 1), place(w, i));
        const seconds = (w.times[i]! - w.times[i - 1]!) / 1000;
        if (w.vehicle || w.aboard?.includes(i - 1)) continue;
        if (metres > 10 && seconds > 0) paces.push(metres / seconds);
      }
    paces.sort((a, b) => a - b);
    expect(
      Math.abs(paces[Math.floor(paces.length * 0.7)]! - WALK_MPS)
    ).toBeLessThan(0.05);
  });

  it('descendent de voiture là où la voiture s’est arrêtée', () => {
    for (const w of walks) {
      const car = walks.find(
        (o) => o.vehicle && o.mission === w.mission && o.outing === w.outing
      );
      const gaps = (w.aboard ?? []).map((i) =>
        metresBetween(place(w, i + 1), walkAt(car!, w.times[i + 1]!)!)
      );
      gaps.sort((a, b) => a - b);
      // Deux relevés séparés, faits par la même équipe : la moitié des descentes tombe à moins de quinze mètres de la voiture.
      if (gaps.length)
        expect(gaps[gaps.length >> 1], `${w.name} ${w.outing}`).toBeLessThan(
          15
        );
    }
  });

  it('roulent à vitesse égale d’un point au suivant, et s’effacent à bord', () => {
    const base = {
      ...file.walks[0]!,
      start: '1971-07-31T00:00:00Z',
      lat: 0,
      lon: 0,
      steps: [600, 989, 0],
    };
    const car = decodeWalk({ ...base, vehicle: true });
    const rider = decodeWalk({ ...base, aboard: [0] });
    const half = car.times[0]! + 300_000;
    expect(walkAt(car, half)!.lon).toBeCloseTo(0.000989 / 2, 9);
    expect(walkAt(rider, half)).toMatchObject({ aboard: true, lon: 0 });
    expect(walkAt(rider, half + 300_000)).toMatchObject({ aboard: false });
  });

  it('roulent à l’allure de la voiture, presque toujours', () => {
    const paces: number[] = [];
    for (const car of walks.filter((w) => w.vehicle))
      // Sur une minute : d'une seconde à l'autre, l'heure arrondie ferait dire n'importe quoi.
      for (let at = car.times[0]!; at < car.times.at(-1)!; at += 60_000)
        paces.push(
          metresBetween(walkAt(car, at)!, walkAt(car, at + 60_000)!) / 60
        );
    paces.sort((a, b) => a - b);
    // 18 km/h, le mieux qu'elle ait fait. La source date mal quelques minutes de route (31 km/h le 13 décembre 1972 à 0 h 58).
    expect(paces[Math.floor(paces.length * 0.99)]!).toBeLessThan(5);
    expect(paces.at(-1)!).toBeLessThan(9);
  });

  it('suivent Apollo 17 jusqu’au pied du massif Sud, à 7,4 km', () => {
    const car = walks.find(
      (w) => w.vehicle && w.mission === 'Apollo 17' && w.outing === 2
    )!;
    // Arrêt de la voiture à la station 2, mesuré sur les photos par une autre équipe (Haase et al. 2019).
    const stop = { lat: 20.09916, lon: 30.53033 };
    expect(
      metresBetween(stop, walkAt(car, Date.parse('1972-12-13T02:00:00Z'))!)
    ).toBeLessThan(15);
  });

  it('montrent une sortie à la fois', () => {
    const bean = walks.filter((w) => w.mission === 'Apollo 12');
    expect(outingAt(bean, Date.parse('1969-11-19T00:00:00Z'))).toBeNull();
    expect(outingAt(bean, Date.parse('1969-11-19T13:00:00Z'))).toBe(1);
    expect(outingAt(bean, Date.parse('1969-11-20T03:00:00Z'))).toBe(1);
    expect(outingAt(bean, Date.parse('2027-01-01T00:00:00Z'))).toBe(2);
  });
});
