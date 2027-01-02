import { readFileSync } from 'node:fs';
import sharp from 'sharp';
import { beforeAll, describe, expect, it } from 'vitest';
import { moonHourOn, nextMoonHour } from '@/config/moonHour';
import TOUR from '@/registry/tours/moon-hot-cold.json';
import {
  celsius,
  heatAt,
  heatDay,
  HEAT_INKS,
  HEAT_PLACES,
  moonHour,
  warmerThanBand,
  type HeatPlaceId,
  type MoonHeat,
} from './moonHeat';

const DATA = 'public/assets/moon-heat';
let heat: MoonHeat;
beforeAll(async () => {
  const hours = readFileSync(`${DATA}/hours.bin`);
  heat = {
    file: JSON.parse(readFileSync(`${DATA}/index.json`, 'utf8')),
    hours: new Uint16Array(
      hours.buffer.slice(hours.byteOffset, hours.byteOffset + hours.byteLength)
    ),
    ground: new Uint8Array(
      await sharp(`${DATA}/ground.webp`).extractChannel(0).raw().toBuffer()
    ),
  };
});
const place = (id: HeatPlaceId) =>
  heat.file.places.find((known) => known.id === id)!;
const dayOf = (id: HeatPlaceId) => {
  const { day, low, high } = heatDay(heat, place(id).lat, place(id).lon);
  return { day, low: celsius(low), high: celsius(high) };
};
const caption = (view: string): string => {
  const at = TOUR.steps.findIndex(
    (step) => 'view' in step && step.view === view
  );
  return (TOUR.steps[at + 1] as { text: { en: string } }).text.en;
};

describe('la température du sol de la Lune', () => {
  it('a la taille annoncée, et la moyenne qui dénonce un navigateur brouilleur', () => {
    const { rows, columns, steps, quarters, mean, places } = heat.file;
    expect(heat.hours).toHaveLength(rows * quarters);
    expect(heat.ground).toHaveLength(rows * columns * steps);
    const sum = heat.ground.reduce((total, byte) => total + byte, 0);
    expect(sum / heat.ground.length).toBeCloseTo(mean, 2);
    expect(places.map(({ id }) => id)).toEqual([...HEAT_PLACES]);
  });

  it('redonne l’équateur publié : 387 à 397 K à midi, 95 K avant l’aube', () => {
    let noon = 0;
    let dawn = 0;
    for (let lon = -180; lon < 180; lon++) {
      noon += heatAt(heat, 0, lon + 0.5, 12) / 360;
      dawn += heatAt(heat, 0, lon + 0.5, 5.5) / 360;
    }
    expect(noon).toBeGreaterThan(387);
    expect(noon).toBeLessThan(397);
    expect(Math.abs(dawn - 95)).toBeLessThan(3);
  });

  it('reste froide à toute heure là où le Soleil ne va pas', () => {
    expect(dayOf('haworth').high).toBeLessThan(-220);
    expect(dayOf('hermite').high).toBeLessThan(-190);
    // La moyenne d'une case ne descend pas sous le record mesuré au fond.
    expect(dayOf('hermite').low).toBeGreaterThan(heat.file.recordC);
  });

  it('fait le tour de la journée sans saut, et tient dans les couleurs', () => {
    for (const id of HEAT_PLACES) {
      const { day } = dayOf(id);
      expect(day[96]).toBeCloseTo(day[0]!, 6);
      for (const kelvin of day) {
        expect(kelvin).toBeGreaterThanOrEqual(HEAT_INKS[0][0] - 1);
        expect(kelvin).toBeLessThanOrEqual(HEAT_INKS.at(-1)![0] + 5);
      }
    }
    expect(HEAT_INKS.map(([kelvin]) => kelvin)).toEqual(
      HEAT_INKS.map(([kelvin]) => kelvin).sort((a, b) => a - b)
    );
  });

  it('compte l’heure vers l’est, et retrouve midi et la fin de la nuit', () => {
    expect(moonHour(30, 30)).toBe(12);
    expect(moonHour(45, 30)).toBe(13);
    expect(moonHour(-170, 10)).toBe(0);
    const from = new Date('2027-01-02T00:00:00Z');
    for (const lon of [-170, -11, 23, 178])
      for (const hour of [5, 12]) {
        const at = nextMoonHour(from, lon, hour);
        expect(Math.abs(moonHourOn(at, lon) - hour)).toBeLessThan(0.01);
        const days = (at.getTime() - from.getTime()) / 86_400_000;
        expect(days).toBeGreaterThan(-1);
        expect(days).toBeLessThan(31);
      }
  });

  it('fait midi au milieu de la face visible à la pleine lune', () => {
    // Pleine lune du 22 janvier 2027, 12 h 17 UTC.
    const hour = moonHourOn(new Date('2027-01-22T12:17:00Z'), 0);
    expect(Math.abs(hour - 12)).toBeLessThan(0.6);
  });

  it('tient les nombres de la visite', () => {
    const day = dayOf('apollo-11');
    expect(caption('world')).toContain(`${Math.round(day.high)} °C`);
    expect(caption('world')).toContain(`${Math.round(-day.low)} °C below zero`);
    const [landing, hot, night] = TOUR.steps
      .filter((step) => step.kind === 'jumpToDate')
      .map((step) => new Date((step.date as { $date: string }).$date));
    const { lat, lon } = place('apollo-11');
    const morning = celsius(heatAt(heat, lat, lon, moonHourOn(landing!, lon)));
    expect(caption('apollo-11')).toContain('about 30 °C below zero');
    expect(Math.abs(morning + 30)).toBeLessThan(3);
    const noon = nextMoonHour(landing!, lon, 12);
    const wait = (noon.getTime() - landing!.getTime()) / 86_400_000;
    expect(Math.round(wait / 7)).toBe(1);
    expect(day.high).toBeGreaterThan(120);
    const pit = place('pit');
    expect(moonHourOn(hot!, pit.lon)).toBeCloseTo(12, 1);
    expect(caption('pit')).toContain(
      `${Math.round(celsius(heatAt(heat, pit.lat, pit.lon, 12)))} °C`
    );
    const tycho = place('tycho');
    expect(moonHourOn(night!, tycho.lon)).toBeCloseTo(5, 1);
    const more = warmerThanBand(heat, tycho.lat, tycho.lon, 5);
    expect(caption('tycho')).toContain('about 30 °C warmer');
    expect(Math.abs(more - 30)).toBeLessThan(5);
    expect(caption('pit')).toContain(`about ${heat.file.pitC} °C`);
    expect(caption('hermite')).toContain(`${-heat.file.recordC} °C below zero`);
  });
});
