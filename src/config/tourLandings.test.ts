import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { horizonsServiceFromDisk } from '@/core/horizonsTestFixture';
import { AU_KM } from '@/core/satellites';
import { EphemerisService } from '@/core/EphemerisService';
import surfaceContacts from '@/seo/surfaceContacts.json';
import returnedSamples from './returnedSampleIndex.json';
import { PUBLISHED_ROTATIONS } from './datedRotation';
import { impactPointsOf, landingSitesOf } from './landingSites';
import { TOUR_SCRIPTS } from './tourScripts';

/**
 * LES DEUX VISITES DU LOT 17, « Se poser sous un ciel épais » et « Toucher un petit monde » : chaque chiffre qui vient de nos données est
 * recalculé ici. Les durées, les températures et les pressions de Vénus viennent de « Beyond Earth » (NASA SP-2018-4041), lu le 2026-12-31 ;
 * la hauteur du Soleil sur chaque lieu est aussi tenue par `tourLight.test.ts`.
 */
const LOCALES = ['en', 'fr', 'es', 'pt-BR'] as const;
const steps = (id: string) => TOUR_SCRIPTS.find((s) => s.id === id)!.steps;
/** La légende qui suit la plongée sur un lieu. */
const after = (
  tour: string,
  place: string,
  locale: (typeof LOCALES)[number]
) => {
  const list = steps(tour);
  const at = list.findIndex((s) => s.kind === 'diveTo' && s.place === place);
  const next = list.slice(at).find((s) => s.kind === 'caption');
  return next?.kind === 'caption' ? next.text[locale] : '';
};
const contact = (probe: string) =>
  surfaceContacts.contacts.find((c) => c.probe === probe)!;

describe('« Retrouver les robots restés sur la Lune et sur Mars »', () => {
  const list = steps('spot-the-landers');
  let body = '';
  const stops = list.flatMap((step) => {
    if (step.kind === 'flyTo') body = step.body;
    if (step.kind !== 'diveTo') return [];
    return [landingSitesOf(body).find((s) => s.name === step.place)!];
  });
  const acquired = (id: string): string =>
    (
      JSON.parse(
        readFileSync(`src/registry/products/tilesets/${id}.json`, 'utf8')
      ) as { acquired: { interval: string[][] } }
    ).acquired.interval[0]![0]!;
  const hoursAfter = (image: string, landing: string) =>
    (Date.parse(image) - Date.parse(landing)) / 3_600_000;

  it('ne mène qu’à des engins lus sur l’image, ou qui y tombent, et dit l’année de leur arrivée', () => {
    expect(stops.length).toBe(7);
    for (const site of stops) {
      expect(site.imageM!, site.name).toBeLessThan(1.5);
      // Luna 24 tombe d'elle-même sur son point publié.
      if (site.name !== 'Luna 24') expect(site.movedM).toBeGreaterThan(0);
      for (const locale of LOCALES)
        expect(after('spot-the-landers', site.name, locale)).toContain(
          site.date.slice(0, 4)
        );
    }
  });

  it('les dates des photos dites sont celles des images servies', () => {
    const change5 = landingSitesOf('moon').find((s) => s.name === "Chang'e 5")!;
    expect(change5.date).toBe('2020-12-01');
    expect(acquired('moon-lroc-nac-change5-120cm')).toMatch(/^2020-12-02/);
    expect(
      Math.round(
        hoursAfter(
          acquired('mars-hirise-phoenix-1m'),
          // L'heure du contact, celle où « Se poser sur la Lune et sur Mars » place la scène.
          '2008-05-25T23:38:38Z'
        )
      )
    ).toBe(22);
    expect(
      Number(acquired('mars-hirise-viking1-1m').slice(0, 4)) -
        Number(
          landingSitesOf('mars')
            .find((s) => s.name === 'Viking 1')!
            .date.slice(0, 4)
        )
    ).toBe(30);
  });
});

describe('les visites des atterrissages lointains', () => {
  it.each(['venus-titan-landings', 'touching-small-worlds'])(
    '%s : chaque plongée se fait le jour où l’engin est arrivé',
    (id) => {
      let day = '';
      let body = '';
      let dives = 0;
      for (const step of steps(id)) {
        if (step.kind === 'jumpToDate')
          day = step.date.toISOString().slice(0, 10);
        if (step.kind === 'flyTo') body = step.body;
        if (step.kind !== 'diveTo') continue;
        dives++;
        const site = [...landingSitesOf(body), ...impactPointsOf(body)].find(
          (s) => s.name === step.place
        )!;
        // Hayabusa2 : le jour publié est celui du Japon, le lendemain de la date en UTC.
        expect(day, step.place).toBe(
          step.place === 'Hayabusa2 TD1' ? '2019-02-21' : site.date
        );
      }
      expect(dives).toBeGreaterThan(4);
    }
  );

  it.each([
    ['NEAR Shoemaker', 'near-shoemaker'],
    ['Rosetta', 'rosetta'],
    ['OSIRIS-REx', 'osiris-rex'],
    ['DART', 'dart'],
  ])('%s : l’heure dite est celle du contact', (place, probe) => {
    for (const locale of LOCALES)
      expect(after('touching-small-worlds', place, locale), locale).toContain(
        contact(probe).at.slice(11, 19)
      );
  });

  it('OSIRIS-REx reste six secondes, DART arrive à 6,1 km/s', () => {
    expect(contact('osiris-rex').restSeconds).toBe(6);
    expect(contact('dart').speedKmS!.toFixed(1)).toBe('6.1');
    for (const locale of LOCALES)
      expect(after('touching-small-worlds', 'DART', locale)).toMatch(
        /6[.,]1 km\/s/
      );
  });

  it('DART arrive de la direction que son équipe a publiée : 17° ± 7° de la verticale du point d’impact', () => {
    const horizons = horizonsServiceFromDisk();
    const ephemeris = new EphemerisService();
    const date = new Date('2022-09-26T23:14:14Z');
    const at = (name: string) =>
      horizons.getHeliocentricAU(name, date)!.clone();
    const towardsDart = at('dart').sub(at('didymos')).sub(at('dimorphos'));
    expect(towardsDart.length() * AU_KM).toBeLessThan(70);
    const rotation = PUBLISHED_ROTATIONS.get('dimorphos')!;
    const north = ephemeris.getPublishedPole(rotation, date);
    const meridian = ephemeris.getPublishedMeridian(rotation, date);
    const { lat, lon } = impactPointsOf('dimorphos')[0]!;
    const [la, lo] = [(lat * Math.PI) / 180, (lon * Math.PI) / 180];
    const up = meridian
      .clone()
      .multiplyScalar(Math.cos(la) * Math.cos(lo))
      .addScaledVector(
        north.clone().cross(meridian),
        Math.cos(la) * Math.sin(lo)
      )
      .addScaledVector(north, Math.sin(la));
    const degrees = (up.angleTo(towardsDart) * 180) / Math.PI;
    expect(Math.abs(degrees - 17)).toBeLessThan(7);
  });
});

describe('« Les morceaux d’autres mondes rapportés sur Terre » (lot 49)', () => {
  const all = (locale: (typeof LOCALES)[number]) =>
    steps('samples-brought-home').flatMap((step) =>
      step.kind === 'caption' ? [step.text[locale]!] : []
    );
  const digits = (text: string) => text.replace(/[\s\u00a0\u202f.,]/g, '');

  it('chaque poids dit est celui du relevé', () => {
    const grams = new Map(
      returnedSamples.samples.map((s) => [s.id, s.amount.value])
    );
    const said: [string, number, number][] = [
      ['apollo-11', 1000, 2],
      ['apollo-17', 1000, 2],
      ['luna-16', 1, 0],
      ['change-6', 1, 1],
      ['genesis', 1, 0],
      ['stardust', 1, 0],
      ['hayabusa2', 1, 1],
      ['osiris-rex', 1, 1],
    ];
    for (const locale of LOCALES) {
      // « 110 mil » en portugais.
      const text = digits(
        all(locale)
          .join(' ')
          .replace(/ mil\b/g, '000')
      );
      for (const [id, unit, places] of said)
        expect(text, `${locale} ${id}`).toContain(
          digits((grams.get(id)! / unit).toFixed(places))
        );
    }
  });

  it('dit six mondes, comme le relevé', () => {
    expect(new Set(returnedSamples.samples.map((s) => s.world)).size).toBe(6);
    expect(all('en')[0]).toContain('six other worlds');
  });
});
