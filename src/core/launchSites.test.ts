import { describe, expect, it } from 'vitest';
import FILE from '../../public/assets/launches/sites.json';
import TOUR from '@/registry/tours/rocket-ports.json';
import {
  busiestYear,
  groundSpeedKmh,
  lastLaunchYear,
  launchesIn,
  launchesUntil,
  launchRadiusPx,
  TOLD_SITES,
  type LaunchFile,
} from './launchSites';

const file = FILE as unknown as LaunchFile;
const site = (id: string) => file.sites.find((s) => s.id === id)!;

describe("d'où partent les fusées (lot 71)", () => {
  it('compte chaque lancement une fois', () => {
    for (const s of file.sites) {
      expect(launchesUntil(file, s, lastLaunchYear(file))).toBe(s.total);
      expect(s.failed).toBeLessThanOrEqual(s.total);
      expect(!!s.first).toBe(s.failed < s.total);
    }
    expect(file.sites.reduce((sum, { total }) => sum + total, 0)).toBe(
      file.total
    );
  });

  it('connaît les premiers de chaque grande base', () => {
    expect(site('baikonur').first!.day).toBe('1957-10-04');
    expect(site('canaveral').first!.day).toBe('1958-02-01');
    expect(site('kourou').first!.day).toBe('1970-03-10');
    expect(launchesIn(file, 1957)).toBe(3);
    expect(launchesIn(file, 1957, site('baikonur'))).toBe(2);
  });

  it('a chaque base racontée', () => {
    for (const id of TOLD_SITES) expect(site(id), id).toBeDefined();
    // Ce que la fiche dit de Plessetsk, de Hammaguir et de Mahia.
    expect(file.sites[0]!.id).toBe('plesetsk');
    expect(busiestYear(file, site('plesetsk')).count).toBeGreaterThan(60);
    const before = file.sites.filter(
      ({ first }) => first && first.day < site('hammaguir').first!.day
    );
    expect(new Set(before.map(({ country }) => country))).toEqual(
      new Set(['US', 'KZ', 'RU'])
    );
    expect(site('sea-launch').lat).toBe(0);
  });

  it("tourne plus vite à l'équateur", () => {
    expect(groundSpeedKmh(0)).toBeCloseTo(1674.4, 0);
    expect(groundSpeedKmh(90)).toBeCloseTo(0, 6);
    expect(groundSpeedKmh(60)).toBeCloseTo(839, 0);
  });

  it("dessine l'aire, pas le rayon", () => {
    expect(launchRadiusPx(0)).toBe(0);
    expect(launchRadiusPx(400) / launchRadiusPx(100)).toBeCloseTo(2);
  });

  it('dit dans la visite les nombres du relevé', () => {
    const said = JSON.stringify(TOUR);
    const en = (n: number): string => n.toLocaleString('en');
    const tens = (lat: number): number =>
      Math.round(groundSpeedKmh(lat) / 10) * 10;
    for (const text of [
      `${file.sites.length} places`,
      `more than ${en(Math.floor(file.total / 100) * 100)} rockets`,
      `${en(site('plesetsk').total)} rockets`,
      `${en(tens(site('kourou').lat))} km/h`,
      `${en(tens(site('plesetsk').lat))} km/h`,
      `${launchesIn(file, 2004)} launches in 2004`,
      `${launchesIn(file, 2025)} in 2025`,
    ])
      expect(said).toContain(text);
  });
});
