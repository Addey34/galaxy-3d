import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  dayOfYear,
  lastDay,
  nearestTraveller,
  PAIRED,
  placeAt,
  seasonDay,
  spanKm,
  travelDate,
  TRAVELLERS,
  type Traveller,
  type TravellerId,
  type TravellersFile,
} from './travellers';

const FILE = JSON.parse(
  readFileSync('public/assets/travellers/tracks.json', 'utf8')
) as TravellersFile;
const by = (id: TravellerId): Traveller =>
  FILE.travellers.find((one) => one.id === id)!;
const at = (id: TravellerId, day: number) => placeAt(by(id), day);

describe('les dix voyages livrés', () => {
  it('les dix y sont, dans l’ordre, leurs jours avancent', () => {
    expect(FILE.travellers.map(({ id }) => id)).toEqual([...TRAVELLERS]);
    for (const { days, lats, lons } of FILE.travellers) {
      expect(lats).toHaveLength(days.length);
      expect(lons).toHaveLength(days.length);
      expect(days[0]).toBeLessThan(2);
      for (let k = 1; k < days.length; k++)
        expect(days[k]).toBeGreaterThanOrEqual(days[k - 1]!);
    }
  });

  it('la barge vole neuf jours et 11 000 km de l’Alaska à la Nouvelle-Zélande', () => {
    const { days, lats, lons } = by('godwit');
    const k = days.length - 3;
    const leg = [k, k + 1].map((i) => ({ lat: lats[i]!, lon: lons[i]! }));
    expect(lats[k]).toBeGreaterThan(50);
    expect(Math.round(days[k + 1]! - days[k]!)).toBe(9);
    expect(Math.round(spanKm(leg[0]!, leg[1]!) / 500) * 500).toBe(11_000);
  });

  it('les deux mouettes partent du même îlot le même jour, et finissent dans deux océans', () => {
    const [atlantic, pacific] = [by('gull-atlantic'), by('gull-pacific')];
    expect(atlantic.start).toBe(pacific.start);
    expect(spanKm(at('gull-atlantic', 0), at('gull-pacific', 0))).toBeLessThan(
      5
    );
    const far = placeAt(atlantic, lastDay(atlantic));
    expect(far.lat).toBeLessThan(-30);
    expect(far.lon).toBeGreaterThan(10);
    expect(Math.min(...pacific.lats)).toBeLessThan(-5);
    expect(PAIRED['gull-atlantic']).toBe('gull-pacific');
  });

  it('le balbuzard revient à moins de 10 km de son départ', () => {
    const osprey = by('osprey');
    expect(
      spanKm(at('osprey', 0), placeAt(osprey, lastDay(osprey)))
    ).toBeLessThan(10);
    expect(Math.min(...osprey.lats)).toBeLessThan(-11);
  });

  it('le zèbre fait l’aller et le retour sur 200 km', () => {
    expect(Math.round(by('zebra').farKm / 50) * 50).toBe(200);
    expect(spanKm(at('zebra', 0), at('zebra', 363))).toBeLessThan(30);
  });
});

describe('un jour donné', () => {
  it('le jour de l’année ignore le 29 février', () => {
    expect(dayOfYear(new Date('2027-01-01T00:00:00Z'))).toBe(0);
    expect(dayOfYear(new Date('2024-12-31T00:00:00Z'))).toBe(364);
    expect(dayOfYear(new Date('2024-02-29T00:00:00Z'))).toBe(
      dayOfYear(new Date('2023-03-01T00:00:00Z'))
    );
  });
  it('chaque animal retrouve sa saison, et s’absente quand il n’était pas suivi', () => {
    const whale = by('whale');
    expect(seasonDay(whale, dayOfYear(travelDate(whale, 20)))).toBe(20);
    expect(
      seasonDay(whale, dayOfYear(new Date('2027-07-01T00:00:00Z')))
    ).toBeNull();
  });
  it('entre deux places, il suit le plus court chemin', () => {
    const line: Traveller = {
      ...by('whale'),
      days: [0, 10],
      lats: [0, 0],
      lons: [170, -170],
    };
    const middle = placeAt(line, 5);
    expect(Math.abs(middle.lon)).toBeCloseTo(180, 5);
    expect(middle.lat).toBeCloseTo(0, 5);
    expect(placeAt(line, 99).lon).toBe(-170);
  });
  it('toucher près d’un animal le choisit, ailleurs rien', () => {
    const january = dayOfYear(new Date('2027-01-15T00:00:00Z'));
    const gull = at('gull-atlantic', seasonDay(by('gull-atlantic'), january)!);
    expect(nearestTraveller(FILE.travellers, january, gull, 600)?.id).toBe(
      'gull-atlantic'
    );
    expect(
      nearestTraveller(FILE.travellers, january, { lat: 40, lon: 100 }, 600)
    ).toBeNull();
  });
});
