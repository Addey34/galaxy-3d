import { describe, expect, it } from 'vitest';
import {
  gapOf1769,
  MEASURED_1769,
  nextTransit,
  sunTransit,
  SUN_TRANSITS,
  TRANSIT_PLACES,
  transitSky,
} from './sunTransits';
import {
  auFromGap,
  AU_KM,
  contactsOf,
  diskView,
  sunFrom,
  transitSeconds,
} from '@/core/sunTransits';
import { TOUR_SCRIPTS } from './tourScripts';

const contacts = (
  id: string,
  place: keyof typeof TRANSIT_PLACES | null = null
) => {
  const transit = sunTransit(id)!;
  return contactsOf(
    transitSky(transit),
    transit.middleMs,
    place && TRANSIT_PLACES[place]
  );
};
const utc = (ms: number | null): string =>
  ms === null ? '-' : new Date(ms).toISOString().slice(0, 16);

/** Heures des cinq contacts et distance au centre (secondes d'arc), recopiées des deux catalogues de la NASA (Espenak), lus le 2027-01-01. */
const NASA = [
  ['venus-1639-12-04', ['14:57', '15:15', '18:25', '21:36', '21:54']],
  ['venus-1769-06-03', ['19:15', '19:34', '22:25', '01:16', '01:35']],
  ['venus-2004-06-08', ['05:13', '05:33', '08:20', '11:07', '11:26']],
  ['venus-2012-06-06', ['22:09', '22:27', '01:29', '04:32', '04:49']],
  ['mercury-2016-05-09', ['11:12', '11:15', '14:57', '18:39', '18:42']],
  ['mercury-2019-11-11', ['12:35', '12:37', '15:20', '18:02', '18:04']],
  ['mercury-2032-11-13', ['06:41', '06:43', '08:54', '11:05', '11:07']],
] as const;

describe('les passages devant le Soleil (lot 65)', () => {
  it.each(NASA)(
    '%s retrouve les heures de la NASA à deux minutes',
    (id, times) => {
      const c = contacts(id);
      const ours = [c.first, c.second, c.middle, c.third, c.fourth];
      times.forEach((time, i) => {
        const [h, m] = time.split(':').map(Number);
        const minutes = (ours[i]! / 60_000) % 1440;
        const gap = Math.abs(minutes - (h! * 60 + m!));
        expect(
          Math.min(gap, 1440 - gap),
          `${time} / ${utc(ours[i]!)}`
        ).toBeLessThan(2);
      });
    }
  );

  it('compte dix passages de Vénus et treize ou quatorze de Mercure par siècle', () => {
    const of = (planet: string) =>
      SUN_TRANSITS.filter((item) => item.planet === planet);
    expect(of('venus')).toHaveLength(10);
    for (const century of [16, 17, 18, 19, 20]) {
      const count = of('mercury').filter(
        ({ id }) => Math.floor(Number(id.slice(8, 12)) / 100) === century
      ).length;
      expect([13, 14]).toContain(count);
    }
    expect(nextTransit('mercury', Date.UTC(2027, 0, 1)).id).toBe(
      'mercury-2032-11-13'
    );
    expect(nextTransit('venus', Date.UTC(2013, 0, 1)).id).toBe(
      'venus-2117-12-11'
    );
  });

  it('1769 se rejoue depuis Tahiti et depuis Vardø, le Soleil levé aux deux endroits', () => {
    const sky = transitSky(sunTransit('venus-1769-06-03')!);
    const [tahiti, vardo] = [
      contacts('venus-1769-06-03', 'tahiti'),
      contacts('venus-1769-06-03', 'vardo'),
    ];
    for (const [place, c] of [
      ['tahiti', tahiti],
      ['vardo', vardo],
    ] as const)
      for (const ms of [c.first!, c.middle, c.fourth!])
        expect(sunFrom(sky, ms, TRANSIT_PLACES[place]).altDeg).toBeGreaterThan(
          -1
        );
    // Le calcul tient à trois minutes près de ce que les observateurs ont chronométré.
    for (const which of ['whole', 'inside'] as const) {
      expect(
        Math.abs(transitSeconds(tahiti, which)! - MEASURED_1769[which].tahiti)
      ).toBeLessThan(180);
      expect(
        Math.abs(transitSeconds(vardo, which)! - MEASURED_1769[which].vardo)
      ).toBeLessThan(180);
    }
  });

  it('l’écart des durées de 1769 encadre la vraie distance du Soleil', () => {
    const found = (['whole', 'inside'] as const).map((which) => {
      const gap = gapOf1769(which);
      // Un Soleil plus proche donne un écart plus grand : c'est ce que dit le texte.
      expect(gap(120e6)).toBeGreaterThan(gap(150e6));
      const { vardo, tahiti } = MEASURED_1769[which];
      return auFromGap(gap, vardo - tahiti) / 1e6;
    });
    expect(found[0]).toBeCloseTo(140.3, 0);
    expect(found[1]).toBeCloseTo(155.6, 0);
    expect(AU_KM / 1e6).toBeGreaterThan(found[0]!);
    expect(AU_KM / 1e6).toBeLessThan(found[1]!);
  });

  it('dit vrai sur 1631 et 1639 : pas de Soleil à Paris pour Vénus, un coucher en plein passage à Much Hoole', () => {
    const altitude = (id: string, place: 'paris' | 'hoole', ms: number) =>
      sunFrom(transitSky(sunTransit(id)!), ms, TRANSIT_PLACES[place]).altDeg;
    const missed = contacts('venus-1631-12-07', 'paris');
    expect(altitude('venus-1631-12-07', 'paris', missed.first!)).toBeLessThan(
      -1
    );
    expect(altitude('venus-1631-12-07', 'paris', missed.fourth!)).toBeLessThan(
      -1
    );
    const mercury = contacts('mercury-1631-11-07', 'paris');
    expect(
      altitude('mercury-1631-11-07', 'paris', mercury.fourth!)
    ).toBeGreaterThan(5);
    const seen = contacts('venus-1639-12-04', 'hoole');
    expect(altitude('venus-1639-12-04', 'hoole', seen.second!)).toBeGreaterThan(
      1
    );
    expect(altitude('venus-1639-12-04', 'hoole', seen.middle)).toBeLessThan(-1);
  });

  it('en 2084 la Lune suit la Terre devant le Soleil, et elle est quatre fois moins large', () => {
    const transit = sunTransit('earth-2084-11-10')!;
    const moon = contactsOf(
      transitSky(transit, 'moon'),
      transit.middleMs,
      null
    );
    const earth = contacts(transit.id);
    expect(moon.middle).toBeGreaterThan(earth.middle);
    const size = (body?: 'moon') =>
      diskView(transitSky(transit, body), transit.middleMs, null).size;
    expect(size() / size('moon')).toBeCloseTo(3.67, 1);
  });

  it('chaque passage nommé par une visite existe', () => {
    const named = TOUR_SCRIPTS.flatMap(({ steps }) =>
      steps.flatMap((step) =>
        step.kind === 'showTransit' ? [step.transit] : []
      )
    );
    expect(named.length).toBeGreaterThan(5);
    for (const id of named) expect(sunTransit(id), id).toBeDefined();
  });
});
