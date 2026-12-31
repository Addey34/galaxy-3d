import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { numberPattern, stepSceneDate } from '@/config/missionTestSupport';
import { TOUR_SCRIPTS } from '@/config/tourScripts';
import { catalogueSpotReader } from '@/seo/activitySpots';
import { SPOT_DAYS } from '@/ui/sunSpotsBlock';
import { fromCentreDeg, centralLongitudeDeg } from './sunFace';
import {
  RECORD_REACH_MS,
  decadeOf,
  earthDisks,
  largestGroup,
  parseLiveSpots,
  parseSpotFile,
  spotAngularRadius,
  spotDayAt,
  type SpotDay,
  type SpotManifest,
} from './sunSpots';

/**
 * LES TACHES DU SOLEIL (lot 29) : les fichiers livrés sont relus par le code que la scène emploie, et ce que la fiche, la visite et
 * l'activité en disent est recalculé ici.
 */
const DIR = resolve('public/assets/sun');
const DAY = 86_400_000;
const manifest = JSON.parse(
  readFileSync(`${DIR}/spots.json`, 'utf8')
) as SpotManifest & { days: number; spotlessDays: number };
const bytesOf = (decade: number): ArrayBuffer =>
  new Uint8Array(readFileSync(`${DIR}/spots-${decade}.bin`)).buffer;
const files = new Map<number, SpotDay[]>(
  manifest.files.map(({ decade }) => [
    decade,
    parseSpotFile(bytesOf(decade), Date.parse(manifest.epoch)),
  ])
);
const all = [...files.values()].flat();
const dayAt = (iso: string): SpotDay =>
  spotDayAt(files.get(decadeOf(new Date(iso)))!, Date.parse(iso))!;
const worlds = flattenBodies(CELESTIAL_CONFIG);
const [sunKm, earthKm] = ['sun', 'earth'].map(
  (body) => worlds.get(body)!.realData!.radiusKm!
) as [number, number];
const earths = (iso: string): number =>
  Math.round(earthDisks(largestGroup(dayAt(iso))!.area, sunKm, earthKm));

describe('les relevés livrés', () => {
  it('portent les nombres que leur index annonce, dans l’ordre des dates, un relevé par jour', () => {
    expect(all.length).toBe(manifest.days);
    expect(all.filter((d) => d.groups === null).length).toBe(
      manifest.daysWithoutRecord
    );
    expect(all.filter((d) => d.groups?.length === 0).length).toBe(
      manifest.spotlessDays
    );
    expect(all.reduce((n, d) => n + (d.groups?.length ?? 0), 0)).toBe(
      manifest.groups
    );
    const gaps = all.slice(1).map((d, i) => (d.ms - all[i]!.ms) / DAY);
    expect(Math.min(...gaps)).toBeGreaterThan(0);
    expect(all[0]!.ms).toBe(Date.parse(manifest.first));
    expect(all.at(-1)!.ms).toBe(Date.parse(manifest.last));
  });

  it('refusent un fichier tronqué', () => {
    expect(() => parseSpotFile(bytesOf(1940).slice(0, -10), 0)).toThrow();
  });

  it('un jour hors de portée n’a pas de relevé, plutôt que celui d’un voisin', () => {
    const last = Date.parse(manifest.last);
    const decade = files.get(decadeOf(new Date(manifest.last)))!;
    expect(spotDayAt(decade, last + RECORD_REACH_MS)?.ms).toBe(last);
    expect(spotDayAt(decade, last + RECORD_REACH_MS + 1)).toBeNull();
    expect(spotDayAt([], last)).toBeNull();
  });
});

describe('la place des taches sur le globe', () => {
  it('le centre du disque retombe sur l’exemple publié (Meeus, Astronomical Algorithms, 29.a)', () => {
    // 13 octobre 1992 à 0 h, temps terrestre (59 s d'avance sur UTC) : L0 = 238,63°.
    const ms = Date.parse('1992-10-13T00:00:00Z') - 59_000;
    expect(Math.abs(centralLongitudeDeg(ms) - 238.63)).toBeLessThan(0.05);
  });

  it('toutes les taches d’un siècle et demi sont sur la face tournée vers la Terre', () => {
    let total = 0;
    let behind = 0;
    for (const day of all)
      for (const { lon } of day.groups ?? []) {
        total++;
        if (Math.abs(fromCentreDeg(lon, day.ms)) > 93) behind++;
      }
    expect(total).toBe(manifest.groups);
    // Des coquilles de la source : le témoin ci-dessous dit ce que donnerait un repère faux.
    expect(behind / total).toBeLessThan(0.002);
    const wrong = all
      .flatMap((d) => (d.groups ?? []).map((g) => [g.lon + 15, d.ms] as const))
      .filter(([lon, ms]) => Math.abs(fromCentreDeg(lon, ms)) > 93).length;
    expect(wrong / total).toBeGreaterThan(0.02);
  });

  it('une aire devient le bon angle : l’hémisphère entier fait 90°', () => {
    expect(spotAngularRadius(1_000_000)).toBeCloseTo(Math.PI / 2, 9);
  });
});

describe('les jours que la fiche propose', () => {
  it('le plus grand groupe jamais relevé est celui du 8 avril 1947', () => {
    const record = all.reduce((best, d) =>
      (largestGroup(d)?.area ?? 0) > (largestGroup(best)?.area ?? 0) ? d : best
    );
    const { date } = SPOT_DAYS.find((d) => d.id === 'largest')!;
    expect(record).toBe(dayAt(date));
    expect(largestGroup(record)!.number).toBe(14_886);
  });

  it.each([
    ['quebec', 5395],
    ['halloween', 10_486],
    ['aurora2024', 13_664],
  ] as const)('%s : le groupe %i est le plus grand du jour', (id, number) => {
    const { date } = SPOT_DAYS.find((d) => d.id === id)!;
    expect(largestGroup(dayAt(date))!.number).toBe(number);
  });

  it('le jour sans tache en est un, relevé et vide', () => {
    const { date } = SPOT_DAYS.find((d) => d.id === 'none')!;
    expect(dayAt(date).groups).toEqual([]);
  });
});

describe('le relevé en ligne', () => {
  const now = Date.parse('2027-01-05T10:00:00Z');
  const row = (observed_date: string, region: number, area: number | null) => ({
    observed_date,
    region,
    latitude: -12,
    carrington_longitude: 200,
    area,
  });

  it('la ligne du jour J vaut à la fin de J, et le jour en cours attend', () => {
    const days = parseLiveSpots(
      [
        row('2027-01-04', 14_700, 120),
        row('2027-01-03', 14_699, null),
        row('2027-01-05', 14_700, 150),
      ],
      now
    );
    expect(days.map((d) => new Date(d.ms).toISOString().slice(0, 10))).toEqual([
      '2027-01-04',
      '2027-01-05',
    ]);
    expect(days[0]!.groups).toEqual([]);
    expect(days[1]!.groups![0]).toMatchObject({ number: 14_700, area: 120 });
  });

  it('refuse une réponse qui n’est pas un relevé', () => {
    expect(() => parseLiveSpots({ error: 'x' }, now)).toThrow();
    expect(() => parseLiveSpots([], now)).toThrow();
  });
});

describe('la visite « Les taches du Soleil »', () => {
  const { steps } = TOUR_SCRIPTS.find((s) => s.id === 'sunspots')!;
  const LOCALES = ['en', 'fr', 'es', 'pt-BR'] as const;
  const captions = new Map(
    steps.flatMap((step, i) => {
      if (step.kind !== 'caption') return [];
      const jump = steps.slice(0, i).findLast((s) => s.kind === 'jumpToDate')!;
      return [
        [stepSceneDate(jump)!.toISOString().slice(0, 10), step.text] as const,
      ];
    })
  );
  const says = (day: string, value: number): void => {
    for (const locale of LOCALES)
      expect(captions.get(day)![locale], `${day} ${locale}`).toMatch(
        numberPattern(value, 0)
      );
  };

  it.each([
    ['1947-04-08', '1947-04-08T12:00:00Z', 10],
    ['1989-03-13', '1989-03-13T12:00:00Z', 1],
    ['2003-10-30', '2003-10-30T00:00:00Z', 1],
    ['2024-05-10', '2024-05-10T00:00:00Z', 1],
  ])('%s : le nombre de Terres est celui du relevé', (day, iso, step) => {
    says(day, Math.round(earths(iso) / step) * step);
  });

  it.each(['2003-10-25', '2003-11-02'])(
    '%s : l’angle du groupe 10486 est celui du relevé',
    (day) => {
      const seen = catalogueSpotReader(10_486, new Date(`${day}T00:00:00Z`))!;
      says(day, Math.round(Math.abs(seen.fromCentreDeg)));
    }
  );

  it('2009 : le nombre de jours sans tache est compté', () => {
    const spotless = all.filter(
      (d) => new Date(d.ms).getUTCFullYear() === 2009 && d.groups?.length === 0
    ).length;
    says('2009-08-15', spotless);
  });
});

it('l’index ne nomme que des fichiers présents', () => {
  for (const { decade } of manifest.files)
    expect(existsSync(`${DIR}/spots-${decade}.bin`)).toBe(true);
});
