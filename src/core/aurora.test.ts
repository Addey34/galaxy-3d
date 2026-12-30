import { describe, expect, it } from 'vitest';
import {
  AURORA_HEIGHT,
  AURORA_URL,
  AURORA_WIDTH,
  auroraCandidate,
  describesScene,
  parseAurora,
  sceneIsNearNow,
} from './aurora';
import { classifyTemporal } from './temporal';

/** La forme publiée par la NOAA, relevée le 2026-12-30 : longitude par longitude, du sud au nord. */
function published(value: (lon: number, lat: number) => number): unknown {
  const coordinates: number[][] = [];
  for (let lon = 0; lon < AURORA_WIDTH; lon++)
    for (let lat = -90; lat <= 90; lat++)
      coordinates.push([lon, lat, value(lon, lat)]);
  return {
    'Observation Time': '2026-12-30T05:42:00Z',
    'Forecast Time': '2026-12-30T06:27:00Z',
    'Data Format': '[Longitude, Latitude, Aurora]',
    coordinates,
  };
}
const at = (iso: string): Date => new Date(iso);

describe('prévision OVATION de la NOAA', () => {
  it('range chaque maille à sa latitude et à sa longitude', () => {
    const forecast = parseAurora(
      published((lon, lat) => (lon === 200 && lat === 65 ? 32 : 0))
    );
    expect(forecast.values).toHaveLength(AURORA_WIDTH * AURORA_HEIGHT);
    expect(forecast.values[(65 + 90) * AURORA_WIDTH + 200]).toBe(32);
    expect(forecast.values.reduce((a, b) => a + b, 0)).toBe(32);
    expect(forecast.peak).toBe(32);
    expect(forecast.forecastTime.toISOString()).toBe(
      '2026-12-30T06:27:00.000Z'
    );
  });

  it('refuse une grille d’une autre forme ou une date illisible', () => {
    expect(() => parseAurora({ coordinates: [[0, 0, 1]] })).toThrow('grille');
    expect(() => parseAurora(null)).toThrow('absente');
    expect(() =>
      parseAurora(published((lon) => (lon === 3 ? NaN : 0)))
    ).toThrow('cellule');
    const undated = published(() => 0) as Record<string, unknown>;
    delete undated['Forecast Time'];
    expect(() => parseAurora(undated)).toThrow('Forecast Time');
  });

  it('ne vaut que près du présent', () => {
    const now = at('2026-12-30T06:00:00Z');
    expect(sceneIsNearNow(now, now)).toBe(true);
    expect(sceneIsNearNow(at('2026-12-30T12:00:00Z'), now)).toBe(false);
    expect(sceneIsNearNow(at('2010-03-05T15:00:00Z'), now)).toBe(false);
    const forecast = parseAurora(published(() => 1));
    expect(describesScene(forecast, at('2026-12-30T07:50:00Z'))).toBe(true);
    expect(describesScene(forecast, at('2026-12-30T08:00:00Z'))).toBe(false);
  });

  it('se dit prédite, ou indisponible quand la scène n’a pas d’aurore', () => {
    const now = at('2026-12-30T06:00:00Z');
    const shown = auroraCandidate(parseAurora(published(() => 1)), now);
    expect(shown.url).toBe(AURORA_URL);
    const stamp = classifyTemporal(shown.product!, now, now);
    expect(stamp.category).toBe('predicted');
    expect(stamp.offset).toBe(false);
    expect(auroraCandidate(null, at('2010-03-05T15:00:00Z'))).toMatchObject({
      product: null,
      realDate: '2010-03-05T15:00:00.000Z',
    });
  });
});
