import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import type { NamedFeature } from '@/core/gazetteer';
import {
  IMPACT_FRAME_KM,
  IMPACT_POINT_CODE,
  LANDING_FRAME_KM,
  impactPointsOf,
  LANDING_SITE_CODE,
  landingSitesOf,
  withLandingSites,
} from './landingSites';

/**
 * LES SITES D'ATTERRISSAGE (lot 6). La finesse annoncée au lecteur (`imageM`) est confrontée aux tuiles réellement cuites, relues ici sans
 * passer par le générateur ; et chaque région préparée pour un engin le montre à son niveau le plus fin. Les positions (NSSDCA, ODE) et les
 * images (LROC, HiRISE) viennent d'équipes différentes : un géoréférencement faux ferait tomber l'engin hors de l'image.
 */
const ROOT = resolve(import.meta.dirname, '../..');
const read = <T>(path: string): T =>
  JSON.parse(readFileSync(resolve(ROOT, path), 'utf8')) as T;

const BODIES = ['moon', 'mars'] as const;

const regions = readdirSync(resolve(ROOT, 'public/assets/imagery'))
  .filter((id) => /^(moon-lroc-nac|mars-(hirise|ctx))-/.test(id))
  .map((id) => ({
    id,
    body: id.split('-')[0]!,
    metres: Number(/-(\d+)m$/.exec(id)![1]),
    maxLevel: read<{ maxLevel: number }>(
      `public/assets/imagery/${id}/manifest.json`
    ).maxLevel,
    tiles: new Set(
      read<{ objects: { path: string; share?: number }[] }>(
        `scripts/pending-publication/${id}/objects.json`
      )
        // Une tuile complétée par la carte générale ne prouve pas que l'image montre ce point.
        .objects.filter((o) => o.share === undefined)
        .map((o) => o.path)
    ),
  }));

function finestImage(body: string, lat: number, lon: number): number | null {
  const east = lon > 180 ? lon - 360 : lon;
  const metres = regions
    .filter((r) => {
      const degrees = 180 / 2 ** r.maxLevel;
      const row = Math.floor((90 - lat) / degrees);
      const column = Math.floor((east + 180) / degrees);
      return (
        r.body === body &&
        r.tiles.has(`default/galaxy-eq2x1/${r.maxLevel}/${row}/${column}.jpg`)
      );
    })
    .map((r) => r.metres);
  return metres.length ? Math.min(...metres) : null;
}

describe.each([
  ['moon', 'atterrissages', landingSitesOf('moon')],
  ['moon', 'impacts', impactPointsOf('moon')],
  ['mars', 'atterrissages', landingSitesOf('mars')],
] as const)('%s, %s', (body, _kind, sites) => {
  it('dans l’ordre des dates, sans doublon, dans les bornes', () => {
    expect(sites.length).toBeGreaterThan(5);
    expect(new Set(sites.map((s) => s.name)).size).toBe(sites.length);
    const dates = sites.map((s) => s.date);
    expect(dates).toEqual([...dates].sort());
    for (const s of sites) {
      expect(s.date, s.name).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Math.abs(s.lat), s.name).toBeLessThanOrEqual(90);
      expect(s.lon, s.name).toBeGreaterThanOrEqual(0);
      expect(s.lon, s.name).toBeLessThan(360);
      expect(s.source.url, s.name).toMatch(/^https:\/\//);
    }
  });

  it.each(sites.map((s) => [s.name, s] as const))(
    '%s : la finesse annoncée est celle des tuiles cuites',
    (_name, site) => {
      expect(finestImage(body, site.lat, site.lon)).toBe(site.imageM);
    }
  );

  it('aucun nom de l’UAI n’est caché par un site du même nom', () => {
    const names = new Set(
      read<NamedFeature[]>(`public/assets/gazetteer/${body}.json`).map((f) =>
        f.name.toLowerCase()
      )
    );
    expect(
      sites.filter((s) => names.has(s.name.toLowerCase())).map((s) => s.name)
    ).toEqual([]);
  });
});

describe.each(BODIES)('%s : la liste des noms', (body) => {
  const sites = [...landingSitesOf(body), ...impactPointsOf(body)];

  it('aucun atterrissage ne porte le nom d’un impact', () => {
    expect(new Set(sites.map((s) => s.name)).size).toBe(sites.length);
  });

  it('un impact sous une image fine se cadre de plus près', () => {
    const merged = withLandingSites(body, []);
    for (const s of impactPointsOf(body))
      expect(merged.find((f) => f.name === s.name)?.diameterKm, s.name).toBe(
        s.imageM === null ? LANDING_FRAME_KM : IMPACT_FRAME_KM
      );
  });

  it('se glissent dans la liste des noms sans en casser l’ordre', () => {
    const features = read<NamedFeature[]>(
      `public/assets/gazetteer/${body}.json`
    );
    const merged = withLandingSites(body, features);
    expect(merged).toHaveLength(features.length + sites.length);
    expect(merged.filter((f) => f.code === LANDING_SITE_CODE)).toHaveLength(
      landingSitesOf(body).length
    );
    expect(merged.filter((f) => f.code === IMPACT_POINT_CODE)).toHaveLength(
      impactPointsOf(body).length
    );
    for (let i = 1; i < merged.length; i++)
      expect(merged[i]!.diameterKm).toBeLessThanOrEqual(
        merged[i - 1]!.diameterKm
      );
    expect(merged.some((f) => f.diameterKm < LANDING_FRAME_KM)).toBe(true);
  });
});

it('un autre monde n’a pas de site, et sa liste de noms est rendue telle quelle', () => {
  const names = [{ name: 'X', diameterKm: 3 } as NamedFeature];
  expect(landingSitesOf('venus')).toEqual([]);
  expect(withLandingSites('venus', names)).toEqual(names);
});
