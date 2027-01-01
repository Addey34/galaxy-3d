import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

/**
 * LES REPÈRES NOMMÉS SONT DANS LES RÉGIONS CUITES (GAL-REGIONAL-EXPLORATION-001).
 *
 * Une région dont la géoréférence serait fausse (décalée, transposée, mauvais hémisphère de
 * longitude) ne le montrerait à personne : l'image resterait nette, simplement ailleurs. Ce test
 * confronte DEUX sources indépendantes l'une de l'autre :
 *  - le gazetteer de l'UAI (`public/assets/gazetteer/<corps>.json`), qui place un repère nommé ;
 *  - l'inventaire des tuiles écrites par le cuiseur (`scripts/pending-publication/<id>/objects.json`).
 * La tuile du plus fin niveau qui contient le repère DOIT exister dans l'inventaire. Les repères
 * sont choisis pour leur nom (site d'un atterrissage ou accident nommé), jamais pour leur couleur.
 * Falsifié : une longitude du site décalée de 0,3° ou une latitude de signe inverse fait échouer.
 */
const ROOT = resolve(import.meta.dirname, '../..');

interface Feature {
  name: string;
  lat: number;
  lon: number;
}

const gazetteer = (body: string) =>
  JSON.parse(
    readFileSync(resolve(ROOT, `public/assets/gazetteer/${body}.json`), 'utf8')
  ) as Feature[];

const inventory = (id: string) =>
  new Set(
    (
      JSON.parse(
        readFileSync(
          resolve(ROOT, `scripts/pending-publication/${id}/objects.json`),
          'utf8'
        )
      ) as { objects: Array<{ path: string; share?: number }> }
    ).objects // Une tuile complétée par la carte générale (`share`) ne prouve rien sur le repère.
      .filter((o) => o.share === undefined)
      .map((o) => o.path)
  );

const manifest = (id: string) =>
  JSON.parse(
    readFileSync(
      resolve(ROOT, `public/assets/imagery/${id}/manifest.json`),
      'utf8'
    )
  ) as { maxLevel: number; region: { bbox: number[] } };

/** La tuile de la grille 2 x 1 du niveau donné qui contient le point (longitude de -180 à 180). */
function tileOf(level: number, lat: number, lon: number) {
  const degrees = 180 / 2 ** level;
  return {
    row: Math.floor((90 - lat) / degrees),
    column: Math.floor((lon + 180) / degrees),
  };
}

const CASES: Array<{
  id: string;
  body: 'moon' | 'mars';
  landmark: string;
}> = [
  { id: 'moon-lroc-nac-apollo12-5m', body: 'moon', landmark: 'Surveyor' },
  { id: 'moon-lroc-nac-apollo14-5m', body: 'moon', landmark: 'Cone' },
  { id: 'moon-lroc-nac-apollo15-5m', body: 'moon', landmark: 'St. George' },
  { id: 'moon-lroc-nac-apollo16-5m', body: 'moon', landmark: 'North Ray' },
  { id: 'moon-lroc-nac-apollo17-5m', body: 'moon', landmark: 'Camelot' },
  { id: 'mars-ctx-murray-v01-jezero-5m', body: 'mars', landmark: 'Jezero' },
  { id: 'mars-ctx-murray-v01-gale-5m', body: 'mars', landmark: 'Aeolis Mons' },
  {
    id: 'mars-ctx-murray-v01-olympus-5m',
    body: 'mars',
    landmark: 'Hera Patera',
  },
  { id: 'mars-ctx-murray-v01-melas-5m', body: 'mars', landmark: 'Melas Mensa' },
  // Lot 6. Les régions choisies pour un engin sont tenues par `landingSites.test.ts` ; ici, un nom de l'UAI de plus.
  { id: 'moon-lroc-nac-tycho-5m', body: 'moon', landmark: 'Tycho' },
  { id: 'moon-lroc-nac-copernicus-5m', body: 'moon', landmark: 'Copernicus' },
  { id: 'moon-lroc-nac-aristarchus-5m', body: 'moon', landmark: 'Aristarchus' },
  { id: 'mars-hirise-opportunity-1m', body: 'mars', landmark: 'Victoria' },
];

describe.each(CASES)('$id : le repère « $landmark » est cuit', (c) => {
  const feature = gazetteer(c.body).find((f) => f.name === c.landmark);
  const lon = feature
    ? feature.lon > 180
      ? feature.lon - 360
      : feature.lon
    : 0;

  it('le gazetteer connaît le repère', () => {
    expect(feature, c.landmark).toBeDefined();
  });

  it('le repère est dans l’emprise du manifeste', () => {
    const [west, south, east, north] = manifest(c.id).region.bbox as [
      number,
      number,
      number,
      number,
    ];
    expect(lon).toBeGreaterThan(west);
    expect(lon).toBeLessThan(east);
    expect(feature!.lat).toBeGreaterThan(south);
    expect(feature!.lat).toBeLessThan(north);
  });

  it('la tuile du plus fin niveau qui le contient est dans l’inventaire', () => {
    const level = manifest(c.id).maxLevel;
    const { row, column } = tileOf(level, feature!.lat, lon);
    expect(
      inventory(c.id).has(`default/galaxy-eq2x1/${level}/${row}/${column}.jpg`)
    ).toBe(true);
  });

  it('la pyramide du repère n’a pas de trou : les niveaux présents vont sans interruption jusqu’au plus fin', () => {
    // Une tuile plus grande que la région n'est écrite que si TOUS ses échantillons sont valides :
    // un niveau grossier peut manquer (la base le sert), jamais un niveau entre deux niveaux présents.
    const tiles = inventory(c.id);
    const finest = manifest(c.id).maxLevel;
    const present: number[] = [];
    for (let level = 0; level <= finest; level += 1) {
      const { row, column } = tileOf(level, feature!.lat, lon);
      if (tiles.has(`default/galaxy-eq2x1/${level}/${row}/${column}.jpg`))
        present.push(level);
    }
    expect(present.length).toBeGreaterThan(0);
    expect(present.at(-1)).toBe(finest);
    for (let k = 1; k < present.length; k += 1)
      expect(
        present[k]! - present[k - 1]!,
        `niveaux ${present.join(',')}`
      ).toBe(1);
  });
});
