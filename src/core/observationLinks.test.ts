import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import tourCatalogue from 'virtual:tour-catalogue';

import { CELESTIAL_CONFIG } from '@/config/bodies';
import { allBodies } from '@/config/catalog';
import { CAMERA_SETTINGS } from '@/config/engine';
import { SURFACE_SEEN_BY_BODY } from '@/config/colorNature';
import { SEEN_FROM_PROBE, seenSideDay, seenSidePass } from '@/config/seenSide';
import craft from '@/registry/craft/models.json';
import {
  bodyLinks,
  probeLinks,
  seenRadii,
  type ObservationData,
} from './observationLinks';
import type { SearchIndexFile } from './search';

const index = JSON.parse(
  readFileSync('public/assets/search/index.json', 'utf8')
) as SearchIndexFile;

const data: ObservationData = {
  index,
  tours: tourCatalogue,
  craft: (craft as { models: { id: string; targets: string[] }[] }).models,
};

describe('les relations, lues dans les fichiers livrés', () => {
  it('Lune → la visite Apollo 11, qui plonge vers la Station Tranquillité', () => {
    const tour = bodyLinks('moon', data).find(
      (l) => l.kind === 'tour' && l.tour === 'moon-tranquillity'
    );
    expect(tour).toEqual({
      kind: 'tour',
      tour: 'moon-tranquillity',
      place: 'Mare Tranquillitatis',
    });
  });

  it('Pluton → New Horizons (survol mesuré), avec son modèle 3D, et la visite New Horizons', () => {
    const links = bodyLinks('pluto', data);
    const nh = links.find(
      (l) => l.kind === 'probe' && l.probe === 'new-horizons'
    );
    expect(nh).toMatchObject({ relation: 'flyby', model: 'new-horizons' });
    expect(
      links.some((l) => l.kind === 'tour' && l.tour === 'new-horizons-pluto')
    ).toBe(true);
  });

  it('Mars → les sondes, la mise en orbite avant le survol avant la simple mission déclarée', () => {
    const probes = bodyLinks('mars', data).filter((l) => l.kind === 'probe');
    expect(probes.length).toBeGreaterThan(1);
    const ranks = probes.map((p) =>
      p.kind === 'probe'
        ? ['orbit', 'contact', 'flyby', 'mission'].indexOf(p.relation)
        : -1
    );
    expect([...ranks].sort((a, b) => a - b)).toEqual(ranks);
    expect(probes[0]).toMatchObject({ relation: 'orbit' });
  });

  it('Saturne → Cassini une seule fois, par sa relation la plus forte (mise en orbite), pas trois', () => {
    const cassini = bodyLinks('saturn', data).filter(
      (l) => l.kind === 'probe' && l.probe === 'cassini'
    );
    expect(cassini).toHaveLength(1);
    expect(cassini[0]).toMatchObject({ relation: 'orbit' });
  });

  it('Terre → satellites ; Soleil → voisinage solaire ; aucun des deux ailleurs', () => {
    expect(bodyLinks('earth', data).some((l) => l.kind === 'satellites')).toBe(
      true
    );
    expect(bodyLinks('sun', data).some((l) => l.kind === 'neighbourhood')).toBe(
      true
    );
    expect(bodyLinks('mars', data).some((l) => l.kind === 'satellites')).toBe(
      false
    );
    expect(
      bodyLinks('mars', data).some((l) => l.kind === 'neighbourhood')
    ).toBe(false);
  });

  it('Voyager 2 → les quatre planètes géantes qu’il a survolées, dans l’ordre des dates', () => {
    const bodies = probeLinks('voyager2', data)
      .filter((l) => l.kind === 'body' && l.relation === 'flyby')
      .map((l) => (l.kind === 'body' ? l.body : ''));
    expect(bodies).toEqual(['jupiter', 'saturn', 'uranus', 'neptune']);
  });

  it('Hera ↔ Didymos : la phase prouve la relation que l’index ne porte pas, et JWST n’est pas « à la Terre »', () => {
    const phases = {
      hera: [{ body: 'didymos', fromMs: Date.UTC(2026, 9, 30), proof: true }],
      jwst: [{ body: 'earth', fromMs: Date.UTC(2021, 11, 27), proof: false }],
    };
    expect(probeLinks('hera', { ...data, phases })).toEqual([
      expect.objectContaining({ body: 'mars', relation: 'flyby' }),
      {
        kind: 'body',
        body: 'didymos',
        relation: 'mission',
        at: '2026-10-30T00:00:00.000Z',
      },
    ]);
    expect(
      bodyLinks('didymos', { ...data, phases }).some(
        (l) => l.kind === 'probe' && l.probe === 'hera'
      )
    ).toBe(true);
    expect(probeLinks('jwst', { ...data, phases })).toEqual([]);
    expect(probeLinks('spirit', { ...data, phases })[0]).toEqual({
      kind: 'route',
      rover: 'Spirit',
    });
  });

  it('une carte de survol → le jour où la sonde l’a photographiée, en premier, à l’instant du survol mesuré', () => {
    const parents = new Map(
      [...allBodies(CELESTIAL_CONFIG)].map((b) => [b.name, b.parentName])
    );
    const passes: Record<string, number> = {};
    for (const body of SURFACE_SEEN_BY_BODY.keys()) {
      const parent = parents.get(body) ?? null;
      const day = seenSideDay(body);
      if (!day) continue; // pas d'instant de passage, ou une rotation sans modèle publié
      const [first] = bodyLinks(body, {
        ...data,
        seen: { day, parent, at: seenSidePass(body) },
      });
      if (first?.kind !== 'seen') throw new Error(`${body} : aucun survol`);
      expect(first.at.slice(0, 10), body).toBe(day);
      const pass = index.flybys!.find((f) => f[2] === first.at);
      // Hors de l'index : l'instant écrit à la main, et pour ce corps-là seulement.
      if (!pass) {
        expect([body, first.at]).toEqual(['steins', seenSidePass('steins')]);
        continue;
      }
      expect([body, parent], body).toContain(pass[1]);
      passes[pass[1]] = (passes[pass[1]] ?? 0) + 1;
    }
    expect(passes).toEqual({
      uranus: 5,
      neptune: 2,
      pluto: 4,
      gaspra: 1,
      lutetia: 1,
      dinkinesh: 1,
      donaldjohanson: 1,
      'tempel-1': 1,
      arrokoth: 1,
    });
    // Un jour où aucune sonde n'est passée, ou pas d'index : aucun lien, plutôt qu'un instant inventé.
    const wrong = { day: '1986-01-23', parent: 'uranus' };
    for (const over of [
      { seen: wrong },
      { seen: { ...wrong, day: '1986-01-24' }, index: null },
      { seen: null },
    ])
      expect(
        bodyLinks('umbriel', { ...data, ...over }).some(
          (l) => l.kind === 'seen'
        )
      ).toBe(false);
  });

  it('un corps qui culbute → un lien par passage de la sonde, vu d’elle, avant tout le reste', () => {
    const shots = SEEN_FROM_PROBE.get('hyperion')!;
    const links = bodyLinks('hyperion', { ...data, shots });
    const first = links.slice(0, shots.at.length);
    expect(first).toEqual(
      shots.at.map((at) => ({ kind: 'seen', at, probe: 'cassini' }))
    );
    expect(
      bodyLinks('hyperion', data).filter((l) => l.kind === 'seen')
    ).toEqual([]);
  });

  it('le côté photographié tient en entier à l’écran, même un monde allongé sur un téléphone debout', () => {
    const { focusFov: fov } = CAMERA_SETTINGS;
    const shown = [...allBodies(CELESTIAL_CONFIG)].filter((b) =>
      seenSideDay(b.name)
    );
    expect(shown.length).toBeGreaterThan(10);
    for (const { name, config } of shown)
      for (const aspect of [390 / 844, 1, 1280 / 800]) {
        const extent = config.model?.extentRatio ?? 1;
        const radii = seenRadii(extent, fov, aspect);
        // Demi-angle de la sphère qui contient le corps, contre celui du côté étroit de l'écran.
        const half = Math.atan(
          Math.tan((fov * Math.PI) / 360) * Math.min(1, aspect)
        );
        expect(Math.asin(extent / radii), `${name} ${aspect}`).toBeLessThan(
          half
        );
      }
    // Un monde rond, ou un écran large, garde la vue rapprochée.
    expect(seenRadii(1, fov, 390 / 844)).toBe(5);
    expect(seenRadii(1.9, fov, 1280 / 800)).toBe(5);
  });

  it('aucune relation sans preuve : un corps sans ligne nulle part n’a ni sonde ni visite', () => {
    const links = bodyLinks('sedna', { ...data, tours: [] });
    expect(links.filter((l) => l.kind === 'probe')).toEqual([]);
  });

  it('chaque sonde reliée est une sonde du catalogue, chaque modèle un modèle du registre', () => {
    const models = new Set(data.craft.map((m) => m.id));
    for (const body of ['mars', 'jupiter', 'saturn', 'pluto', 'earth', 'venus'])
      for (const l of bodyLinks(body, data))
        if (l.kind === 'probe' && l.model)
          expect(models.has(l.model)).toBe(true);
  });

  it('sans index (panne), les visites et les couches restent, les sondes disparaissent', () => {
    const links = bodyLinks('moon', { ...data, index: null });
    expect(links.some((l) => l.kind === 'tour')).toBe(true);
    expect(links.some((l) => l.kind === 'probe')).toBe(false);
  });
});
