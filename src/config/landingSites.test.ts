import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';

import type { NamedFeature } from '@/core/gazetteer';
import {
  IMPACT_FRAME_KM,
  IMPACT_POINT_CODE,
  LANDER_FRAME_KM,
  LANDING_FRAME_KM,
  impactPointsOf,
  LANDING_SITE_CODE,
  type LandingSite,
  landingSitesOf,
  withLandingSites,
} from './landingSites';
import { CELESTIAL_CONFIG } from './bodies';
import { flattenBodies } from './catalog';
import { UNNAMED_LANDING_BODIES } from './unnamedLandingBodies';

/**
 * LES SITES D'ATTERRISSAGE (lot 6). La finesse annoncée au lecteur (`imageM`) est confrontée aux tuiles réellement cuites, relues ici sans
 * passer par le générateur ; et chaque région préparée pour un engin le montre à son niveau le plus fin. Les positions (NSSDCA, ODE) et les
 * images (LROC, HiRISE) viennent d'équipes différentes : un géoréférencement faux ferait tomber l'engin hors de l'image.
 */
const ROOT = resolve(import.meta.dirname, '../..');
const read = <T>(path: string): T =>
  JSON.parse(readFileSync(resolve(ROOT, path), 'utf8')) as T;

const { bodies, impacts } = read<{
  bodies: Record<string, LandingSite[]>;
  impacts: Record<string, LandingSite[]>;
}>('src/config/landingSites.json');
const BODIES = [
  ...new Set([...Object.keys(bodies), ...Object.keys(impacts)]),
].sort();

/** Les noms de l'UAI d'un monde ; aucun fichier pour un monde qu'elle n'a pas nommé. */
const iauNames = (body: string): NamedFeature[] =>
  UNNAMED_LANDING_BODIES.has(body)
    ? []
    : read<NamedFeature[]>(`public/assets/gazetteer/${body}.json`);

const regions = readdirSync(resolve(ROOT, 'public/assets/imagery'))
  .filter((id) =>
    /^(moon-lroc-nac|mars-(hirise|ctx)|mercury-messenger|titan-cassini-radar)-.*\d+c?m$/.test(
      id
    )
  )
  .map((id) => ({
    id,
    body: id.split('-')[0]!,
    metres: ((m) => Number(m[1]) / (m[2] ? 100 : 1))(/-(\d+)(c?)m$/.exec(id)!),
    maxLevel: read<{ maxLevel: number }>(
      `public/assets/imagery/${id}/manifest.json`
    ).maxLevel,
    tiles: new Set(
      read<{ objects: { path: string; share?: number }[] }>(
        `scripts/pending-publication/${id}/objects.json`
      )
        // Une tuile complétée par la carte générale ne prouve pas que l'image montre ce point.
        .objects.filter((o) => (o.share ?? 1) === 1)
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

describe.each(
  BODIES.flatMap((body): [string, string, readonly LandingSite[]][] => [
    [body, 'atterrissages', landingSitesOf(body)],
    [body, 'impacts', impactPointsOf(body)],
  ]).filter(([, , sites]) => sites.length > 0)
)('%s, %s', (body, _kind, sites) => {
  it('dans l’ordre des dates, sans doublon, dans les bornes', () => {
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
      const finest = finestImage(body, site.lat, site.lon);
      if (finest === null || finest >= 2) expect(finest).toBe(site.imageM);
      // Sous 2 m, la fiche garde une décimale ; l'identifiant du jeu, lui, est arrondi.
      else expect(Math.abs(finest - site.imageM!)).toBeLessThan(0.2);
    }
  );

  it('aucun nom de l’UAI n’est caché par un site du même nom', () => {
    const names = new Set(iauNames(body).map((f) => f.name.toLowerCase()));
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

  it('un engin se cadre d’autant plus près que son image est fine', () => {
    const merged = withLandingSites(body, []);
    for (const s of landingSitesOf(body)) {
      const image = s.imageM ?? Infinity;
      expect(merged.find((f) => f.name === s.name)?.diameterKm, s.name).toBe(
        s.frameKm ?? (image < 2 ? LANDER_FRAME_KM : LANDING_FRAME_KM)
      );
    }
  });

  it('un impact sous une image fine se cadre de plus près, un petit monde aussi', () => {
    const merged = withLandingSites(body, []);
    for (const s of impactPointsOf(body))
      expect(merged.find((f) => f.name === s.name)?.diameterKm, s.name).toBe(
        s.frameKm ?? (s.imageM === null ? LANDING_FRAME_KM : IMPACT_FRAME_KM)
      );
    const radius =
      flattenBodies(CELESTIAL_CONFIG).get(body)!.realData!.radiusKm!;
    for (const f of merged) expect(f.diameterKm).toBeLessThan(radius / 3);
  });

  it('se glissent dans la liste des noms sans en casser l’ordre', () => {
    const features = iauNames(body);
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
  });
});

it('un autre monde n’a pas de site, et sa liste de noms est rendue telle quelle', () => {
  const names = [{ name: 'X', diameterKm: 3 } as NamedFeature];
  expect(landingSitesOf('callisto')).toEqual([]);
  expect(withLandingSites('callisto', names)).toEqual(names);
});

/** LOT 17 : Vénus, Titan, Mercure et les petits mondes. */
const place = (body: string, name: string): LandingSite =>
  [...landingSitesOf(body), ...impactPointsOf(body)].find(
    (s) => s.name === name
  )!;
/** Écart au sol entre deux points d'un monde, km. */
const apartKm = (
  body: string,
  a: { lat: number; lon: number },
  b: { lat: number; lon: number }
): number => {
  const [x, y] = [a, b].map(({ lat, lon }) =>
    new Vector3().setFromSphericalCoords(
      1,
      ((90 - lat) * Math.PI) / 180,
      (lon * Math.PI) / 180
    )
  );
  return (
    x!.angleTo(y!) *
    flattenBodies(CELESTIAL_CONFIG).get(body)!.realData!.radiusKm!
  );
};

describe('hors de la Lune et de Mars', () => {
  it('les mondes sans nom de l’UAI sont exactement ceux que le démarrage connaît', () => {
    expect(
      BODIES.filter(
        (body) =>
          !existsSync(resolve(ROOT, `public/assets/gazetteer/${body}.json`))
      )
    ).toEqual([...UNNAMED_LANDING_BODIES]);
  });

  it('Vénus dit à combien de km près, ou que la source ne le dit pas ; les autres mondes n’en parlent pas', () => {
    for (const body of BODIES)
      for (const s of [...landingSitesOf(body), ...impactPointsOf(body)])
        expect(s.withinKm !== undefined, s.name).toBe(body === 'venus');
    expect(
      landingSitesOf('venus')
        .filter((s) => s.withinKm)
        .every((s) => s.frameKm === 2 * s.withinKm!)
    ).toBe(true);
  });

  it('DART est tombé entre les deux rochers que l’UAI a nommés depuis ses images', () => {
    const dart = place('dimorphos', 'DART');
    const rocks = iauNames('dimorphos').filter((f) =>
      ['Atabaque Saxum', 'Bodhran Saxum'].includes(f.name)
    );
    expect(rocks).toHaveLength(2);
    for (const rock of rocks)
      expect(apartKm('dimorphos', dart, rock)).toBeLessThan(0.004);
  });

  it('le calcul qui place NEAR, Rosetta et OSIRIS-REx retrouve les atterrisseurs de Mars photographiés depuis l’orbite', () => {
    const { contacts } = read<{
      contacts: {
        probe: string;
        body: string;
        latitudeDeg: number;
        longitudeEastDeg?: number;
      }[];
    }>('src/seo/surfaceContacts.json');
    const at = (probe: string) => {
      const c = contacts.find((x) => x.probe === probe)!;
      return { lat: c.latitudeDeg, lon: c.longitudeEastDeg! };
    };
    for (const [probe, name] of [
      ['spirit', 'Spirit'],
      ['opportunity', 'Opportunity'],
      ['phoenix-lander', 'Phoenix'],
      ['curiosity', 'Curiosity'],
      ['insight', 'InSight'],
    ] as const)
      expect(
        apartKm('mars', at(probe), place('mars', name)),
        name
      ).toBeLessThan(1);
    // Le même décalage d'une minute dans le temps ferait 16 km sur Mars.
    expect(at('rosetta').lat).toBe(
      place('churyumov-gerasimenko', 'Rosetta').lat
    );
    // Bennu : le site choisi, Nightingale, est publié à 56° N, 43° E.
    expect(
      apartKm('bennu', place('bennu', 'OSIRIS-REx'), { lat: 56, lon: 43 })
    ).toBeLessThan(0.005);
  });
});
