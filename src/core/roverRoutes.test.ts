import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import TOUR from '@/registry/tours/walk-drive-fly.json';
import { catalogueRouteReader } from '@/seo/activityRoutes';
import { landingSitesOf } from '@/config/landingSites';
import {
  decodeRoute,
  ROVER_BODY,
  ROVER_NAMES,
  routeFrame,
  solAt,
  stateAtSol,
  timeOfSol,
  type RoverRouteFile,
} from './roverRoutes';

const file = JSON.parse(
  readFileSync('public/assets/routes/mars.json', 'utf8')
) as RoverRouteFile;
const routes = file.routes.map((r) => decodeRoute(r, file.solMs));
const route = (name: string) => routes.find((r) => r.name === name)!;
const at = (name: string, iso: string) =>
  stateAtSol(route(name), solAt(route(name), Date.parse(iso)));

/** Distance en km de la route à un lieu nommé par l'UAI. */
function nearestKm(name: string, lat: number, lon: number): number {
  const r = route(name);
  let best = Infinity;
  for (let i = 0; i < r.latitudes.length; i += 1)
    best = Math.min(
      best,
      Math.hypot(
        r.latitudes[i]! - lat,
        (r.longitudes[i]! - lon) * Math.cos((lat * Math.PI) / 180)
      ) * 59.2747
    );
  return best;
}

describe('les routes des rovers', () => {
  it('sont les cinq annoncées, et partent du site d’atterrissage livré', () => {
    expect(routes.map((r) => r.name)).toEqual([...ROVER_NAMES, 'Ingenuity']);
    for (const r of routes) {
      if (r.name === 'Ingenuity') continue;
      const site = landingSitesOf(ROVER_BODY).find((s) => s.name === r.name)!;
      expect(r.latitudes[0]).toBeCloseTo(site.lat, 4);
      expect(((r.longitudes[0]! % 360) + 360) % 360).toBeCloseTo(site.lon, 4);
      expect(r.landed.slice(0, 10)).toBe(site.date);
    }
  });

  it('avancent : les sols et les distances ne reculent jamais', () => {
    for (const r of routes)
      for (let i = 1; i < r.days.length; i += 1) {
        expect(r.days[i]!.sol).toBeGreaterThan(r.days[i - 1]!.sol);
        expect(r.days[i]!.km).toBeGreaterThanOrEqual(r.days[i - 1]!.km);
        expect(r.days[i]!.end).toBeGreaterThan(r.days[i - 1]!.end);
      }
  });

  it('passent par les cratères que les missions ont visités', () => {
    // Gazetteer de l'UAI, longitudes ramenées dans [−180, 180[ ; le rayon du cratère borne l'écart.
    const names = JSON.parse(
      readFileSync('public/assets/gazetteer/mars.json', 'utf8')
    ) as { name: string; lat: number; lon: number; diameterKm: number }[];
    for (const [rover, crater] of [
      ['Opportunity', 'Victoria'],
      ['Opportunity', 'Endeavour'],
      ['Curiosity', 'Gale'],
      ['Perseverance', 'Jezero'],
      ['Spirit', 'Gusev'],
    ] as const) {
      const c = names.find((n) => n.name === crater)!;
      const lon = c.lon > 180 ? c.lon - 360 : c.lon;
      expect(nearestKm(rover, c.lat, lon), crater).toBeLessThan(
        c.diameterKm / 2 + 0.3
      );
    }
  });

  it('s’arrêtent à la date demandée', () => {
    expect(at('Curiosity', '2012-08-05T00:00:00Z')).toBeNull();
    expect(at('Curiosity', '2012-08-07T00:00:00Z')).toEqual({
      points: 1,
      km: 0,
      sol: 0,
    });
    const early = at('Opportunity', '2008-01-01T00:00:00Z')!;
    const late = at('Opportunity', '2014-07-28T00:00:00Z')!;
    expect(early.km).toBeLessThan(late.km);
    // La NASA annonce le record de distance hors de la Terre, plus de 40 km, le 28 juillet 2014.
    expect(late.km).toBeGreaterThan(39);
    expect(late.km).toBeLessThan(41);
    const end = at('Opportunity', '2026-01-01T00:00:00Z')!;
    expect(end.points).toBe(route('Opportunity').latitudes.length);
  });

  it('retrouvent ce que la NASA raconte', () => {
    // Le 11 octobre 2026, 2006e jour : 45,22 km, le record d'Opportunity est dépassé.
    const record = at('Perseverance', '2026-10-11T19:26:58Z')!;
    expect(record).toMatchObject({ sol: 2006 });
    expect(record.km).toBeCloseTo(45.22, 2);
    // Opportunity au bord de Victoria fin septembre 2006 ; le cratère fait 0,8 km.
    const victoria = at('Opportunity', '2006-09-28T05:27:00Z')!;
    const r = route('Opportunity');
    const last = victoria.points - 1;
    expect(
      Math.hypot(r.latitudes[last]! + 2.05, r.longitudes[last]! + 5.5) * 59.27
    ).toBeLessThan(0.8);
  });

  it('suivent l’hélicoptère : 72 vols, le premier et le dernier datés par la NASA', () => {
    // Premier vol le 19 avril 2021 ; le dernier le 18 janvier 2024 au soir en Californie, le 19 à 1 h UTC. Un seul vol par sol.
    const r = route('Ingenuity');
    expect(r.days).toHaveLength(72);
    const day = (sol: number) =>
      new Date(timeOfSol(r, sol)).toISOString().slice(0, 10);
    expect(day(r.days[0]!.sol)).toBe('2021-04-19');
    expect(day(r.days.at(-1)!.sol)).toBe('2024-01-19');
    expect(r.days.at(-1)!.km).toBeGreaterThan(17);
    expect(r.days.at(-1)!.km).toBeLessThan(18.5);
    // Posé par Perseverance, près de son propre site.
    const rover = route('Perseverance');
    expect(Math.hypot(r.lat - rover.lat, r.lon - rover.lon)).toBeLessThan(0.02);
  });

  it('datent un sol dans son propre jour martien', () => {
    for (const r of routes)
      for (const sol of [r.landingSol + 1, 100, r.lastSol])
        expect(solAt(r, timeOfSol(r, sol))).toBe(sol);
  });

  it('se cadrent autour de la partie parcourue', () => {
    const r = route('Opportunity');
    const start = routeFrame(r, 1);
    expect(start.lat).toBeCloseTo(r.lat, 6);
    expect(start.km).toBe(0.6);
    const whole = routeFrame(r, r.latitudes.length);
    expect(whole.km).toBeGreaterThan(20);
    expect(whole.km).toBeLessThan(25);
  });
});

describe('la visite « À pied, en voiture, par les airs »', () => {
  const text = TOUR.steps
    .flatMap((step) => ('text' in step && step.text ? [step.text.fr] : []))
    .join(' ');
  it('dit les nombres des données', () => {
    const drive = catalogueRouteReader(
      'Apollo 17',
      '1972-12-13T00:25:11Z',
      '1972-12-13T01:37:27Z'
    )!;
    expect(drive.metres / 1000).toBeCloseTo(9, 0);
    expect(Math.round(drive.minutes!)).toBe(72);
    expect(text).toContain('9 km en 72 minutes');
    const zhurong = catalogueRouteReader('Zhurong', 8, 60)!;
    expect(Math.round(zhurong.metres / 10) * 10).toBe(440);
    expect(text).toContain('440 m lui a pris 52 jours');
    const { days } = route('Zhurong');
    const best = Math.max(...days.slice(1).map((d, i) => d.km - days[i]!.km));
    expect(Math.round(best * 1000)).toBe(21);
    const perseverance = catalogueRouteReader('Perseverance', 1539, 1540)!;
    expect(perseverance.metres).toBeGreaterThan(400);
    expect(perseverance.metres).toBeLessThan(420);
    const flight = catalogueRouteReader('Ingenuity', 398, 403)!;
    expect(Math.round(flight.metres / 100) * 100).toBe(700);
    expect(flight.minutes).toBeLessThan(3);
    expect(Math.round((flight.metres / flight.minutes!) * 0.06)).toBe(16);
  });
});
