import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import TOUR from '@/registry/tours/magnetic-pole.json';
import {
  COMPASS_PLACES,
  declinationDeg,
  declinationHistory,
  fromTruePoleKm,
  lastPoleYear,
  magneticFieldAt,
  missKm,
  needleSpots,
  poleAt,
  poleSpeedKm,
  stepFrom,
  TOLD_YEAR,
  type CompassPlaceId,
  type MagneticFile,
} from './magneticPole';

const FILE = JSON.parse(
  readFileSync('public/assets/magnetic/field.json', 'utf8')
) as MagneticFile;
const place = (id: CompassPlaceId): { lat: number; lon: number } =>
  FILE.places.find((one) => one.id === id)!;
const compass = (id: CompassPlaceId, year: number): number => {
  const { lat, lon } = place(id);
  return declinationDeg(magneticFieldAt(FILE, year)(lat, lon));
};

describe('le champ magnétique de la Terre', () => {
  it('n’a plus de force horizontale là où la NOAA met les pôles', () => {
    for (const pole of ['north', 'south'] as const)
      for (let year = 1900; year <= 2020; year += 5) {
        const { lat, lon } = poleAt(FILE, pole, year);
        const { north, east, down } = magneticFieldAt(FILE, year)(lat, lon);
        expect(Math.hypot(north, east), `${pole} ${year}`).toBeLessThan(5);
        // Au nord, l'aiguille plonge ; au sud, elle se dresse.
        expect(Math.sign(down)).toBe(pole === 'north' ? 1 : -1);
        expect(Math.abs(down)).toBeGreaterThan(50_000);
      }
  });

  it('retrouve le vrai nord à Greenwich en septembre 2019, et pas avant', () => {
    expect(compass('greenwich', 2019)).toBeLessThan(0);
    expect(Math.abs(compass('greenwich', 2019.7))).toBeLessThan(0.05);
    expect(compass('greenwich', 2020)).toBeGreaterThan(0);
  });

  it('passe sans saut d’une date du modèle à la suivante', () => {
    for (const year of [1905, 1950, 2015, 2025])
      expect(compass('fairbanks', year - 1e-6)).toBeCloseTo(
        compass('fairbanks', year),
        3
      );
  });
});

describe('ce que disent la fiche et la visite', () => {
  it('le pôle est resté trois siècles au Canada, puis il a couru', () => {
    for (let year = FILE.first; year <= 1900; year++) {
      const { lat, lon } = poleAt(FILE, 'north', year);
      expect(lat).toBeGreaterThan(68);
      expect(lat).toBeLessThan(78);
      expect(lon).toBeGreaterThan(-118);
      expect(lon).toBeLessThan(-95);
    }
    const speeds = Array.from(
      { length: lastPoleYear(FILE) - FILE.first },
      (_, i) => poleSpeedKm(FILE, 'north', FILE.first + 1 + i)!
    );
    expect(Math.round(Math.max(...speeds))).toBe(58);
    expect(poleSpeedKm(FILE, 'north', 1990)).toBeLessThan(20);
    expect(poleSpeedKm(FILE, 'north', 2000)).toBeGreaterThan(40);
    expect(poleSpeedKm(FILE, 'north', FILE.first)).toBeNull();
    // Le méridien de la Sibérie, et non plus celui du Canada.
    expect(poleAt(FILE, 'north', 2025).lon).toBeGreaterThan(100);
  });

  it('les boussoles racontées', () => {
    expect(Math.round(compass('greenwich', 1900))).toBe(-16);
    // Une piste dont le cap vrai ne bouge pas change de dizaine quand la boussole tourne.
    expect(
      compass('fairbanks', 1900) - compass('fairbanks', 2009)
    ).toBeGreaterThan(10);
    expect(Math.abs(compass('resolute', 1900))).toBeGreaterThan(145);
    expect(Math.abs(compass('resolute', 2025))).toBeLessThan(20);
    const { lat, lon } = place('resolute');
    const { north, east } = magneticFieldAt(FILE, 1900)(lat, lon);
    const here = place('greenwich');
    const there = magneticFieldAt(FILE, 1900)(here.lat, here.lon);
    expect(Math.hypot(north, east)).toBeLessThan(
      Math.hypot(there.north, there.east) / 10
    );
  });

  it('le pôle magnétique du sud est loin du pôle Sud', () => {
    expect(
      fromTruePoleKm(poleAt(FILE, 'south', lastPoleYear(FILE)))
    ).toBeGreaterThan(2800);
  });

  it('les lieux et les années de la visite existent', () => {
    expect(FILE.places.map(({ id }) => id)).toEqual([...COMPASS_PLACES]);
    for (const step of TOUR.steps)
      if ('year' in step) {
        expect(step.year).toBeGreaterThanOrEqual(FILE.first);
        expect(step.year).toBeLessThanOrEqual(lastPoleYear(FILE));
        if ('place' in step)
          expect(step.year).toBe(TOLD_YEAR[step.place as CompassPlaceId]);
      }
  });
});

describe('les petits calculs', () => {
  it('l’histoire d’un endroit va de 1900 à la dernière année', () => {
    const { lat, lon } = place('greenwich');
    const history = declinationHistory(FILE, lat, lon);
    expect(history).toHaveLength(lastPoleYear(FILE) - FILE.fieldFirst + 1);
    expect(history[0]).toBeCloseTo(compass('greenwich', 1900), 6);
  });

  it('marcher droit sur une aiguille fausse', () => {
    expect(missKm(0, 10)).toBe(0);
    expect(missKm(60, 10)).toBeCloseTo(10, 6);
    expect(missKm(-180, 10)).toBeCloseTo(20, 6);
  });

  it('un pas vers l’est, un pas vers le nord', () => {
    expect(stepFrom(0, 10, 90, 5)).toMatchObject({
      lat: expect.closeTo(0, 6),
      lon: expect.closeTo(15, 6),
    });
    expect(stepFrom(40, 10, 0, 5).lat).toBeCloseTo(45, 6);
  });

  it('sème les aiguilles à égale distance', () => {
    const spots = needleSpots(9);
    const inBand = (from: number, to: number): number =>
      spots.filter(({ lat }) => lat > from && lat < to).length;
    expect(inBand(0, 9)).toBe(40);
    expect(inBand(54, 63)).toBeLessThan(25);
  });
});
