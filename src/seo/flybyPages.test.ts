import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { NAVIGABLE_TARGETS } from '@/config/navigable';
import plan from '@/config/flybyEncounters.json';
import { horizonsServiceFromDisk } from '@/core/horizonsTestFixture';
import { LOCALES } from '@/i18n/locales';
import { bodyLandingPages } from './bodyLandingPage';
import { docPath } from './documentPage';
import recordFile from './flybyEvents.json';
import {
  checkFlybyRecord,
  flybyListsByObject,
  flybyPages,
  flybySceneHref,
  flybySlug,
  isPredicted,
  type FlybyPageInputs,
  type FlybyRecord,
} from './flybyPages';

/**
 * LES PAGES DES SURVOLS (2026-10-12), confrontées au relevé LIVRÉ et au plan des rencontres dont
 * il dérive : aucune rencontre ne disparaît sans raison, la mesure fine ne contredit pas la
 * mesure grossière, et une page ne relie que ce qui existe.
 */
const ORIGIN = 'https://example.test';
const record = recordFile as FlybyRecord;
const ROOT = resolve(import.meta.dirname, '../..');
const inputs: FlybyPageInputs = {
  record,
  config: CELESTIAL_CONFIG,
  navigable: NAVIGABLE_TARGETS,
  origin: ORIGIN,
};
const pagesOf = Object.fromEntries(
  LOCALES.map((locale) => [locale, flybyPages(inputs, locale)])
);
const page = (slug: string, locale: (typeof LOCALES)[number] = 'en') =>
  pagesOf[locale]!.find((p) => p.slug === `flybys/${slug}`)!;

const page0 = (slug: string) => page(slug.replace('flybys/', '')).body;

/** La rencontre du plan qu'un survol mesuré raffine : même sonde, même corps, à un jour près. */
const planned = (probe: string, body: string, at: string) =>
  plan.encounters.find(
    (e) =>
      e.probe === probe &&
      e.planet === body &&
      Math.abs(Date.parse(e.closestAt) - Date.parse(at)) < 86_400_000
  );

/** Les survols que le plan détecte, et ceux des corps qu'une mission est allée voir (Lucy, Stardust). */
const fromPlan = record.events.filter((e) =>
  planned(e.probe, e.body, e.closestAt)
);
const beyondPlan = record.events.filter((e) => !fromPlan.includes(e));
/** Lucy et New Horizons : les seules dont la page d'Horizons publie les passages. */
const fromMission = beyondPlan.filter((e) =>
  ['lucy', 'new-horizons'].includes(e.probe)
);

describe('le relevé des survols contre le plan des rencontres', () => {
  it('chaque rencontre du plan est un survol ou une exclusion nommée, jamais rien', () => {
    // Les cibles astéroïdes d'une mission passent hors de toute sphère : le plan ne les voit pas.
    expect(fromPlan.length + record.excluded.length).toBe(
      plan.encounters.length
    );
    for (const event of fromPlan)
      expect(
        planned(event.probe, event.body, event.closestAt),
        flybySlug(event)
      ).toBeDefined();
    for (const excluded of record.excluded)
      expect(['departure', 'edge', 'bound', 'phase', 'unresolved']).toContain(
        excluded.reason
      );
  });

  it('la mesure à la seconde est au plus aussi loin que celle du plan, et près de sa date', () => {
    // Le plan échantillonne la MÊME trajectoire toutes les 10 min (30 au-delà de 20 jours) :
    // le point le plus proche trouvé à la seconde ne peut pas être plus loin que le sien, à
    // l'arrondi au km près, ni à plus d'un pas de lui.
    for (const event of fromPlan) {
      const enc = planned(event.probe, event.body, event.closestAt)!;
      expect(event.closestKm, flybySlug(event)).toBeLessThanOrEqual(
        enc.closestKm + 1
      );
      expect(
        Math.abs(Date.parse(event.closestAt) - Date.parse(enc.closestAt)),
        flybySlug(event)
      ).toBeLessThanOrEqual(30 * 60_000);
    }
  });

  it('les corps qu’une mission est allée voir : la distance de la page d’Horizons, et une scène qui la montre', () => {
    const snapshot = JSON.parse(
      readFileSync(
        resolve(ROOT, 'src/config/factSources.snapshot.json'),
        'utf8'
      )
    ) as { horizonsObjectData: Record<string, { text: string }> };
    const page = snapshot.horizonsObjectData['lucy']!.text;
    const arrokoth = snapshot.horizonsObjectData['arrokoth']!.text;
    const service = horizonsServiceFromDisk();
    expect(fromMission.map((e) => `${e.probe} ${e.body}`)).toEqual([
      'new-horizons arrokoth',
      ...['dinkinesh', 'donaldjohanson', 'polymele', 'leucus', 'orus'].map(
        (body) => `lucy ${body}`
      ),
    ]);
    // Les passages accomplis, tels que les pages d'Arrokoth et de Lucy les publient.
    expect(arrokoth).toContain('reconstructed 3537.7 km flyby');
    expect(arrokoth).toContain('(05:33:22 UTC)');
    expect(Math.abs(fromMission[0]!.closestKm - 3537.7)).toBeLessThan(1);
    expect(fromMission[0]!.closestAt).toBe('2019-01-01T05:33:22Z');
    expect(page).toContain('430.608 km flyby');
    expect(page).toContain('961.429 km flyby @ 17:51:16 UTC');
    expect(fromMission[1]!.closestKm).toBe(431);
    expect(fromMission[2]!.closestKm).toBe(961);
    expect(fromMission[2]!.closestAt).toBe('2025-04-20T17:51:16Z');
    for (const event of beyondPlan) {
      const slug = flybySlug(event);
      expect(event.closestKm, slug).toBeLessThan(record.missionPassKm);
      const at = new Date(event.closestAt);
      const drawnKm =
        service
          .getHeliocentricAU(event.probe, at)!
          .distanceTo(service.getHeliocentricAU(event.body, at)!) *
        149_597_870.7;
      // Mesuré le 2026-12-24 : 0,03 à 3,4 km, l'interpolation des deux fichiers (jusqu'à 10 km sur l'orbite au sol).
      // Tempel 1 : 7,2 km, son fichier au pas de 4 jours un mois après le périhélie.
      expect(Math.abs(drawnKm - event.closestKm), slug).toBeLessThan(
        ['tempel-1', 'hartley-2'].includes(event.body) ? 8 : 4
      );
      const body = page0(slug);
      const byMission = event.measuredFrom === 'mission';
      expect(body.includes('established by the mission'), slug).toBe(byMission);
      expect(body.includes('on that same orbit'), slug).toBe(byMission);
      expect(body.includes('does not serve this body as a centre'), slug).toBe(
        !byMission
      );
    }
  });

  it('Galileo, NEAR, Stardust et MESSENGER : les distances que la NASA publie, retrouvées ou affichées à côté', () => {
    expect(
      beyondPlan
        .filter((e) => !fromMission.includes(e))
        .map((e) => `${e.probe} ${e.body}`)
    ).toEqual([
      'galileo gaspra',
      'near-shoemaker eros',
      'stardust annefrank',
      'stardust wild-2',
      'deep-impact tempel-1',
      'deep-impact hartley-2',
      'stardust tempel-1',
    ]);
    const passes = (probe: string, body: string) =>
      record.events.filter((e) => e.probe === probe && e.body === body);
    // Altitudes publiées (NASA Science et NSSDCA, lues le 2026-12-24), comptées de la surface.
    const altitudes: [string, string, number, number[]][] = [
      ['galileo', 'venus', 6051.8, [16_000]],
      ['galileo', 'earth', 6378.1, [960, 303]],
      ['near-shoemaker', 'earth', 6371, [540]],
      ['stardust', 'earth', 6371, [6008]],
      ['messenger', 'earth', 6371, [2347]],
      ['messenger', 'venus', 6051.8, [2990, 338]],
    ];
    for (const [probe, body, radiusKm, published] of altitudes) {
      const events = passes(probe, body);
      published.forEach((altitudeKm, i) => {
        const gap = Math.abs(events[i]!.closestKm - radiusKm - altitudeKm);
        // Vénus : la NASA arrondit au millier.
        expect(gap, `${probe} ${body} ${i}`).toBeLessThan(
          altitudeKm === 16_000 ? 500 : 10
        );
      });
    }
    // Les trois distances qui s'écartent de plus de 1 % sont écrites sur leur page, avec leur source.
    const shown = record.events.filter((e) => e.published);
    expect(shown.map((e) => `${e.body} ${e.published!.km}`)).toEqual([
      'gaspra 1601',
      'ida 2400',
      'tempel-1 181',
    ]);
    for (const event of shown)
      for (const locale of LOCALES) {
        const html = page(flybySlug(event).replace('flybys/', ''), locale).body;
        expect(html, locale).toContain(event.published!.url);
        expect(html.replace(/[.,\s\u00a0\u202f]/g, ''), locale).toContain(
          `${event.published!.km}km`
        );
      }
    expect(page0('flybys/stardust-wild-2-2004-01-02')).not.toContain(
      'NASA announces'
    );
  });

  it('une phase en orbite déclarée par la fiche de la sonde n’a pas de page', () => {
    for (const event of record.events) {
      const fiche = JSON.parse(
        readFileSync(
          resolve(ROOT, `src/registry/spacecraft/${event.probe}.json`),
          'utf8'
        )
      ) as { satelliteOf?: { body: string; from: string; to: string }[] };
      const at = Date.parse(event.closestAt);
      expect(
        (fiche.satelliteOf ?? []).some(
          (p) =>
            p.body === event.body &&
            Date.parse(p.from) <= at &&
            at < Date.parse(p.to)
        ),
        flybySlug(event)
      ).toBe(false);
    }
  });

  it('un rendez-vous n’est pas un survol : Hera accompagne Didymos, et tout survol publié passe bien plus vite', () => {
    // Sans sa phase auprès de Didymos (`core/satellitePhases.ts`), Hera le « survolait » à 0 km/s (2026-12-23).
    expect(record.excluded).toContainEqual(
      expect.objectContaining({
        probe: 'hera',
        body: 'didymos',
        reason: 'phase',
      })
    );
    // Le plus lent : NEAR devant Éros le 1998-12-23, à 0,96 km/s, après sa mise à feu manquée.
    // Devant la LUNE, qui n'avance qu'à 1 km/s autour de la Terre, un passage lointain est plus lent sans être un rendez-vous : Wind le
    // 1997-10-25, à 0,84 km/s.
    for (const event of record.events)
      expect(event.speedKmS, flybySlug(event)).toBeGreaterThan(
        event.body === 'moon' ? 0.8 : 0.9
      );
  });

  it('refuse un relevé hors d’ordre, à chemin double ou sans méthode', () => {
    const [a, b] = record.events;
    expect(() => checkFlybyRecord({ ...record, events: [b!, a!] })).toThrow(
      /hors d'ordre/
    );
    expect(() => checkFlybyRecord({ ...record, events: [a!, a!] })).toThrow(
      /même chemin/
    );
    expect(() =>
      checkFlybyRecord({
        ...record,
        events: [{ ...a!, measuredFrom: 'ailleurs' as 'centre' }],
      })
    ).toThrow(/méthode/);
    expect(() =>
      checkFlybyRecord({
        ...record,
        events: [{ ...a!, closestAt: a!.closestAt.slice(0, 16) }],
      })
    ).toThrow(/hors format/);
  });
});

describe('les pages', () => {
  it('l’index plus une page par survol, dans chaque langue', () => {
    for (const locale of LOCALES)
      expect(pagesOf[locale]!.length).toBe(record.events.length + 1);
  });

  it('dit « prédiction » exactement pour les survols postérieurs à leur lecture', () => {
    const predicted = record.events.filter(isPredicted);
    // Bornes : le relevé porte des deux sortes, sinon la règle ne serait pas exercée.
    expect(predicted.length).toBeGreaterThan(0);
    expect(predicted.length).toBeLessThan(record.events.length);
    for (const event of record.events) {
      const slug = flybySlug(event).replace('flybys/', '');
      expect(page(slug, 'fr').body.includes('prédiction'), slug).toBe(
        isPredicted(event)
      );
      expect(page(slug).body.includes('prediction'), slug).toBe(
        isPredicted(event)
      );
    }
  });

  it('dit la mesure par différence exactement là où elle a eu lieu', () => {
    for (const event of record.events) {
      const slug = flybySlug(event).replace('flybys/', '');
      expect(page(slug).body.includes('does not serve this body'), slug).toBe(
        event.measuredFrom === 'difference'
      );
    }
  });

  it('ouvre la scène sur une sonde qui a sa page, à l’instant publié, en Explo', () => {
    for (const event of record.events) {
      expect(NAVIGABLE_TARGETS.has(event.probe), event.probe).toBe(true);
      expect(flattenBodies(CELESTIAL_CONFIG).has(event.body), event.body).toBe(
        true
      );
      const href = flybySceneHref(event, 'fr');
      expect(href).toBe(
        `/fr/${event.probe}/?mode=explo&date=${event.closestAt}`
      );
    }
  });
});

describe('les liens retour', () => {
  it('chaque survol figure sur la page de sa sonde ET sur celle de son corps', () => {
    for (const locale of LOCALES) {
      const lists = flybyListsByObject(inputs, locale);
      for (const event of record.events) {
        const href = docPath(flybySlug(event), locale);
        expect(lists.get(event.probe), href).toContain(`href="${href}"`);
        expect(lists.get(event.body), href).toContain(`href="${href}"`);
      }
      // Rien de plus : autant de liens que deux fois le nombre de survols.
      const links = [...lists.values()].join('').match(/<li>/g)?.length;
      expect(links).toBe(record.events.length * 2);
    }
  });

  it('la page d’un corps porte sa liste, et un corps jamais survolé n’en a pas', () => {
    const pages = bodyLandingPages(
      CELESTIAL_CONFIG,
      ORIGIN,
      'fr',
      new Map(),
      flybyListsByObject(inputs, 'fr')
    );
    const neptune = pages.find((p) => p.body === 'neptune')!;
    expect(neptune.events).toContain('/fr/flybys/voyager2-neptune-1989-08-25/');
    const titan = pages.find((p) => p.body === 'titan')!;
    expect(titan.events).toBe('');
  });
});
