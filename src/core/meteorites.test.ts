import { describe, expect, it } from 'vitest';
import origins from '@/config/meteoriteOriginIndex.json';
import { messages } from '@/i18n/allDictionaries';
import { METEORITE_FILE as FILE } from '@/seo/activityMeteorites';
import STONES from '@/registry/tours/stones-from-the-sky.json';
import {
  meteoriteLayer,
  METEORITES_START,
  METEORITES_UNTIL,
  meteoriteToEvent,
} from './earthEventLayers';
import {
  decodeMeteorite,
  fallsInBox,
  meteoriteMass,
  meteoritesUntil,
  meteoriteWeight,
  type Meteorite,
} from './meteorites';
import { fallenText, type FallenPieces } from './returnedSamples';

const at = (iso: string): Meteorite[] => meteoritesUntil(FILE, new Date(iso));
const named = (name: string): Meteorite =>
  at('2026-01-01T00:00:00Z').find((m) => m.name === name)!;
const NOW = new Date('2027-01-01T00:00:00Z');
const seen = (list: Meteorite[]): number => list.filter((m) => m.seen).length;

describe('le catalogue des météorites livré', () => {
  it('chaque ligne a un lieu, une date possible et un nom unique', () => {
    const rows = [...FILE.falls, ...FILE.finds];
    for (const [name, year, month, day, lat, lon, grams] of rows) {
      expect(name.length, name).toBeGreaterThan(1);
      expect(Math.abs(lat) <= 90 && Math.abs(lon) <= 180, name).toBe(true);
      expect(year >= 800 && year <= 2002, name).toBe(true);
      expect(month <= 12 && day >= 0, name).toBe(true);
      if (day > 0)
        expect(
          day <= new Date(Date.UTC(year, month, 0)).getUTCDate(),
          name
        ).toBe(true);
      expect(grams === null || grams > 0, name).toBe(true);
    }
    expect(new Set(rows.map(([name]) => name)).size).toBe(rows.length);
    expect(FILE.falls.length + FILE.withoutPlaceOrYear).toBe(FILE.witnessed);
  });

  it('une trouvaille livrée pèse une tonne, ou vient de la Lune ou de Mars', () => {
    for (const [name, , , , , , grams, , origin] of FILE.finds)
      expect((grams ?? 0) >= 1e6 || origin === 1 || origin === 2, name).toBe(
        true
      );
  });

  it('les bornes de la couche sont celles du fichier', () => {
    const [year, month] = FILE.until.split('-').map(Number);
    expect(METEORITES_UNTIL).toBe(Date.UTC(year!, month!, 1) - 1);
    expect(METEORITES_START).toBe(
      Date.UTC(Math.min(...FILE.falls.map((row) => row[1])), 0)
    );
  });
});

describe('lire une météorite', () => {
  it('L’Aigle a son jour ; avant 1583, l’année seule', () => {
    expect(named("L'Aigle")).toMatchObject({
      day: '1803-04-26',
      seen: true,
      grams: 37_000,
      matter: 'stone',
    });
    expect(named('Ensisheim').day).toBe('1492');
    expect(decodeMeteorite(['X', 1900, 5, 0, 0, 0, 1, 0, 0], true).day).toBe(
      '1900'
    );
  });

  it('la carte se vide quand on remonte le temps', () => {
    expect(at('1803-04-25T23:00:00Z').some((m) => m.name === "L'Aigle")).toBe(
      false
    );
    expect(at('1803-04-26T01:00:00Z').some((m) => m.name === "L'Aigle")).toBe(
      true
    );
    expect(at('0860-12-31T00:00:00Z')).toHaveLength(0);
  });

  it('écrit le poids dans une unité qui se lit, et le repère grandit avec lui', () => {
    const plain = (n: number): string => String(n);
    expect(meteoriteMass(472, plain)).toBe('472 g');
    expect(meteoriteMass(37_000, plain)).toBe('37 kg');
    expect(meteoriteMass(60e6, plain)).toBe('60 t');
    expect(meteoriteWeight(null)).toBe(0);
    expect(meteoriteWeight(60e6)).toBeCloseTo(1, 1);
    expect(meteoriteWeight(1e6)).toBeGreaterThan(meteoriteWeight(1e3));
  });

  it('compte dans un rectangle, années comprises, sans compter un bord deux fois', () => {
    const rows = [
      ['a', 1800, 0, 0, 0, 0, 1, 0, 0],
      ['b', 1900, 0, 0, 10, 0, 1, 0, 0],
    ] as const;
    const box = { south: 0, north: 10, west: 0, east: 10 };
    expect(fallsInBox(rows, box)).toBe(1);
    expect(fallsInBox(rows, { ...box, south: 10, north: 20 })).toBe(1);
    expect(fallsInBox(rows, { ...box, north: 20 }, 1801)).toBe(1);
    expect(fallsInBox(rows, { ...box, north: 20 }, 1800, 1899)).toBe(1);
  });
});

describe('la couche', () => {
  const layerWith = (ok: boolean) =>
    meteoriteLayer((async () => ({
      ok,
      status: ok ? 200 : 503,
      json: async () => FILE,
    })) as unknown as typeof fetch);

  it('montre tout ce qu’on connaissait à la date, rapporté et non mesuré', async () => {
    const date = new Date('1850-01-01T00:00:00Z');
    const { events, candidate } = await layerWith(true).fetch(
      date,
      NOW,
      new AbortController().signal
    );
    expect(events).toHaveLength(at(date.toISOString()).length);
    expect(events.every((e) => e.product.kind === 'report')).toBe(true);
    expect(candidate?.realDate).toBe(date.toISOString());
  });

  it('après la fin du catalogue, dit le jour où il s’arrête', async () => {
    const { candidate } = await layerWith(true).fetch(
      new Date('2027-01-01T00:00:00Z'),
      NOW,
      new AbortController().signal
    );
    expect(candidate?.realDate.slice(0, 7)).toBe(FILE.until);
  });

  it('un relevé qui n’arrive pas ne dessine rien', async () => {
    const { events } = await layerWith(false).fetch(
      new Date('2000-01-01T00:00:00Z'),
      NOW,
      new AbortController().signal
    );
    expect(events).toHaveLength(0);
  });

  it('ne demande rien avant la plus ancienne', () => {
    expect(
      layerWith(true).keyForDate(new Date('0800-01-01T00:00:00Z'), NOW)
    ).toBeNull();
    expect(meteoriteToEvent(named('Hoba')).weight).toBeCloseTo(1, 1);
  });
});

describe('ce que les textes affirment', () => {
  const captions = STONES.steps.flatMap((s) =>
    s.kind === 'caption' && s.text ? [s.text.fr] : []
  );

  it('la visite : ses nombres sont ceux du catalogue', () => {
    // 48 jusqu'en 1800, et une de 1801 dont on n'a que l'année.
    expect(seen(at('1801-01-01T11:00:00Z'))).toBe(49);
    expect(captions[0]).toContain('une cinquantaine');
    expect(seen(at('2001-12-15T08:30:00Z'))).toBeGreaterThan(1000);
    expect(named('Canyon Diablo').grams).toBeGreaterThanOrEqual(30e6);
    expect(named('Allan Hills 84001')).toMatchObject({
      origin: 'mars',
      day: '1984',
    });
    expect(named('Allan Hills 84001').grams).toBeCloseTo(1930.9, 0);
    expect(FILE.antarctica / FILE.valid).toBeCloseTo(0.75, 1);
    expect(captions.join(' ')).toContain(String(origins.worlds.mars.known));
    expect(captions.join(' ')).toContain(`${origins.worlds.moon.massKg} kg`);
  });

  it('la visite : chaque plongée vise une météorite déjà connue à sa date', () => {
    let date = '';
    for (const step of STONES.steps) {
      if (step.kind === 'jumpToDate') date = step.date!.$date;
      if (step.kind === 'showMeteorites' && step.dive)
        expect(
          at(date).some((m) => m.name === step.dive),
          step.dive
        ).toBe(true);
    }
  });

  it('la fiche : chaque nombre arrive dans la phrase, dans les quatre langues', () => {
    const worlds = origins.worlds as unknown as Record<string, FallenPieces>;
    for (const dictionary of Object.values(messages))
      for (const [world, pieces] of Object.entries(worlds)) {
        const sentence = fallenText(
          world,
          pieces,
          (key, vars) =>
            (dictionary as Record<string, string>)[key]!.replace(
              /\{(\w+)\}/g,
              (_, name: string) => vars[name] ?? '?'
            ),
          String,
          (items) => items.join(', ')
        );
        expect(sentence).not.toMatch(/[?{}]/);
        for (const n of world === 'vesta'
          ? [pieces.listed, pieces.fell]
          : [pieces.known!])
          expect(sentence).toContain(String(n));
      }
  });
});
