import { describe, expect, it } from 'vitest';
import {
  effectiveFlux,
  habitableZone,
  luminositySun,
  placement,
  planetInsolation,
  zoneFocus,
} from './habitableZone';

describe('habitableZone (Kopparapu 2014)', () => {
  it('donne pour le Soleil les ordres de grandeur de l article', () => {
    const zone = habitableZone(1, 5772)!;
    expect(zone.luminositySun).toBeCloseTo(1, 12);
    expect(zone.conservative.innerAu).toBeCloseTo(0.95, 1);
    expect(zone.conservative.outerAu).toBeCloseTo(1.68, 1);
    expect(zone.optimistic.innerAu).toBeCloseTo(0.75, 1);
    expect(zone.optimistic.outerAu).toBeCloseTo(1.77, 1);
    expect(placement(zone, 1)).toBe('conservative');
  });

  it('ordonne les bords : Vénus < galopant < maximal < Mars', () => {
    for (const teff of [2600, 3000, 3500, 4500, 5772, 6500, 7200]) {
      const z = habitableZone(1, teff)!;
      expect(z.optimistic.innerAu).toBeLessThan(z.conservative.innerAu);
      expect(z.conservative.innerAu).toBeLessThan(z.conservative.outerAu);
      expect(z.conservative.outerAu).toBeLessThan(z.optimistic.outerAu);
    }
  });

  it('refuse hors validité et sans donnée', () => {
    expect(effectiveFlux('earlyMars', 2599)).toBeNull();
    expect(effectiveFlux('earlyMars', 7201)).toBeNull();
    expect(habitableZone(null, 5000)).toBeNull();
    expect(habitableZone(1, null)).toBeNull();
    expect(habitableZone(0, 5000)).toBeNull();
    expect(luminositySun(-1, 5000)).toBeNull();
  });

  it('Proxima : zone proche, la planète b y est ou à sa lisière', () => {
    const zone = habitableZone(0.154, 3042)!;
    expect(zone.luminositySun).toBeGreaterThan(0.001);
    expect(zone.luminositySun).toBeLessThan(0.003);
    expect(zone.conservative.innerAu).toBeLessThan(0.05);
    expect(placement(zone, 0.0485)).not.toBe('tooCold');
    expect(placement(zone, 0.0485)).not.toBe('tooHot');
  });

  it('classe trop chaud et trop froid', () => {
    const zone = habitableZone(1, 5772)!;
    expect(placement(zone, 0.3)).toBe('tooHot');
    expect(placement(zone, 5)).toBe('tooCold');
  });

  it("l'insolation moyenne suit S/√(1−e²)", () => {
    const s = planetInsolation(1, 1, 0.5);
    expect(s.atAxis).toBe(1);
    expect(s.mean).toBeCloseTo(1 / Math.sqrt(0.75), 12);
    expect(s.apoastron!).toBeLessThan(s.mean!);
    expect(s.periastron!).toBeGreaterThan(s.mean!);
    expect(planetInsolation(1, 1, null).periastron).toBeNull();
  });

  it('planetInsolation : excentricité inconnue ou invalide = pas de moyenne ; zéro publié = cercle', () => {
    const unknown = planetInsolation(1, 1, null);
    expect(unknown.atAxis).toBe(1);
    expect(unknown.mean).toBeNull();
    expect(unknown.periastron).toBeNull();
    for (const bad of [-0.1, 1, 1.5, NaN])
      expect(planetInsolation(1, 1, bad).mean).toBeNull();
    expect(planetInsolation(1, 1, 0).mean).toBe(1);
    const e = planetInsolation(1, 1, 0.5);
    expect(e.mean).toBeCloseTo(1 / Math.sqrt(0.75), 12);
    expect(e.periastron).toBeCloseTo(4, 12);
    expect(e.apoastron).toBeCloseTo(1 / 2.25, 12);
  });

  it('zoneFocus : la composante choisie si elle a une zone, sinon la première qui en a, sinon rien', () => {
    const some = habitableZone(1, 5772, false)!;
    expect(zoneFocus([null, some, some], 1)).toBe(1);
    expect(zoneFocus([null, some, some], 0)).toBe(1);
    expect(zoneFocus([some, null], 1)).toBe(0);
    expect(zoneFocus([null, null], 0)).toBeNull();
    expect(zoneFocus([], 0)).toBeNull();
  });
});
