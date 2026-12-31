import { describe, expect, it } from 'vitest';
import { horizonsServiceFromDisk } from '@/core/horizonsTestFixture';
import { AU_KM } from '@/core/satellites';
import { EphemerisService } from '@/core/EphemerisService';
import surfaceContacts from '@/seo/surfaceContacts.json';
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
