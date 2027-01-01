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
  it('sont ceux des trois missions annoncées, deux hommes par sortie', () => {
    expect([...new Set(walks.map((w) => w.mission))]).toEqual(
      ROUTE_NAMES.filter((name) => routeBody(name) === 'moon')
    );
    for (const mission of new Set(walks.map((w) => w.mission))) {
      const mine = walks.filter((w) => w.mission === mission);
      for (const outing of new Set(mine.map((w) => w.outing)))
        expect(mine.filter((w) => w.outing === outing)).toHaveLength(2);
    }
  });

  it('partent du module posé, à sa place sur la photo', () => {
    for (const w of walks) {
      const site = landingSitesOf('moon').find((s) => s.name === w.mission)!;
      const lon = site.lon > 180 ? site.lon - 360 : site.lon;
      // Le site et le relevé viennent de deux calages de la caméra LROC : quelques dizaines de mètres au plus.
      expect(metresBetween({ lat: site.lat, lon }, w), w.name).toBeLessThan(60);
      expect(Math.abs(w.times[0]! - Date.parse(site.date))).toBeLessThan(
        3 * 86_400_000
      );
    }
  });

  it('avancent dans le temps, sans saut impossible', () => {
    for (const w of walks)
      for (let i = 1; i < w.times.length; i += 1) {
        const seconds = (w.times[i]! - w.times[i - 1]!) / 1000;
        expect(seconds).toBeGreaterThanOrEqual(0);
        expect(metresBetween(place(w, i - 1), place(w, i))).toBeLessThan(300);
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
    expect(at(575)!.lon).toBeCloseTo(0.000989 / 2, 5);
    expect(at(600)).toMatchObject({ points: 2, lon: 0.000989, over: true });
  });

  it('marchent à l’allure du relevé', () => {
    const paces: number[] = [];
    for (const w of walks)
      for (let i = 1; i < w.times.length; i += 1) {
        const metres = metresBetween(place(w, i - 1), place(w, i));
        const seconds = (w.times[i]! - w.times[i - 1]!) / 1000;
        if (metres > 10 && seconds > 0) paces.push(metres / seconds);
      }
    paces.sort((a, b) => a - b);
    expect(
      Math.abs(paces[Math.floor(paces.length * 0.7)]! - WALK_MPS)
    ).toBeLessThan(0.05);
  });

  it('montrent une sortie à la fois', () => {
    const bean = walks.filter((w) => w.mission === 'Apollo 12');
    expect(outingAt(bean, Date.parse('1969-11-19T00:00:00Z'))).toBeNull();
    expect(outingAt(bean, Date.parse('1969-11-19T13:00:00Z'))).toBe(1);
    expect(outingAt(bean, Date.parse('1969-11-20T03:00:00Z'))).toBe(1);
    expect(outingAt(bean, Date.parse('2027-01-01T00:00:00Z'))).toBe(2);
  });
});
