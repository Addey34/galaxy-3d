import { describe, expect, it } from 'vitest';
import { eclipticToScene } from '@/core/frames';
import {
  horizonsManifest,
  horizonsServiceFromDisk,
} from '@/core/horizonsTestFixture';
import { GeoMoon } from 'astronomy-engine';
import { equatorialToScene } from '@/core/frames';
import { jdTdbFromDate } from '@/core/timeScale';
import plan from './flybyEncounters.json';

/**
 * LES SONDES PENDANT LEURS RENCONTRES PLANÉTAIRES, CONTRE HORIZONS (ligne 45.10, 2026-10-11).
 *
 * La validation à 48 dates (`pnpm ephemeris:validate`) ne tombe jamais sur un survol, qui dure
 * quelques heures : elle annonçait 0,1 km pour JUICE, que la scène plaçait à 20 000 km de sa
 * vraie position au survol de la Terre du 2024-08-20, de l'autre côté de la planète. Ce test
 * confronte la position que le service RÉEL compose (planète dessinée + segment de survol,
 * propagé à deux corps entre ses ancres, hyperbole comprise) aux vecteurs qu'Horizons sert
 * relativement au CENTRE de la planète (`flybyEncounters.json`, écrit par
 * `pnpm ephemeris:flybys --write`, jamais à la main).
 *
 * La borne se rapporte à la distance VRAIE à la planète, parce que c'est ce qui se voit.
 * MESURÉ le 2026-10-11 sur 71 rencontres de 14 sondes : 61 hors de la borne avant (jusqu'à
 * 3 732 % de la distance, OSIRIS-REx au retour de 2023), aucune après les 65 segments
 * (66 720 octets en tout). Falsifié : un segment retiré rend sa rencontre rouge (dernier cas).
 */

const KM_PER_AU = 149_597_870.7;
/** TDB − UTC depuis 2017 : 32,184 s + 37 secondes intercalaires. */
const TDB_MINUS_UTC_MS = 69_184;
const service = horizonsServiceFromDisk();

/**
 * La Terre d'où se compte la distance. La Terre dessinée est au barycentre Terre-Lune, 4 700 km à côté de son centre ; la Lune, elle, est
 * à sa vraie place, et l'engin que porte un segment LUNAIRE aussi. Le mesurer depuis la Terre dessinée lui compterait cet écart voulu :
 * on remonte de la Lune dessinée au vrai centre de la Terre. Sous un segment terrestre, c'est la Terre dessinée qui fait foi.
 */
function originAU(probe: string, planet: string, when: Date) {
  const lunar =
    planet === 'earth' &&
    Object.values(bodies).some((b) => {
      if (b.segmentOf !== probe || b.center !== 'moon') return false;
      const jd = jdTdbFromDate(when);
      return (
        jd >= b.startJdTdb &&
        jd <= b.startJdTdb + (b.sampleCount - 1) * b.stepDays
      );
    });
  if (!lunar) return service.getCentreAU(planet, when);
  const { x, y, z } = GeoMoon(when);
  return service.getCentreAU('moon', when)!.sub(equatorialToScene(x, y, z));
}

/** L'écart de la sonde servie à la vérité, relativement à la planète DESSINÉE. */
function worstShare(
  probe: string,
  planet: string,
  reference: readonly { date: string; km: readonly number[] }[]
) {
  let worst = { share: 0, km: 0, date: '' };
  for (const { date, km } of reference) {
    const when = new Date(date);
    const served = service.getHeliocentricAU(probe, when);
    // La Lune n'a pas de position héliocentrique à elle : la Terre dessinée, plus la Lune autour d'elle.
    const drawn = originAU(probe, planet, when);
    if (!served || !drawn)
      throw new Error(`${probe} ${date} : position absente`);
    const truth = eclipticToScene(
      km[0] / KM_PER_AU,
      km[1] / KM_PER_AU,
      km[2] / KM_PER_AU
    );
    const errKm = served.sub(drawn).distanceTo(truth) * KM_PER_AU;
    const share = errKm / (truth.length() * KM_PER_AU);
    if (share > worst.share) worst = { share, km: errKm, date };
  }
  return worst;
}

const bodies = horizonsManifest.bodies as Record<
  string,
  {
    file: string;
    center?: string;
    segmentOf?: string;
    startJdTdb: number;
    sampleCount: number;
    stepDays: number;
    flyby?: boolean;
    detail?: boolean;
    impulses?: number[];
  }
>;

describe('Rencontres planétaires des sondes contre Horizons', () => {
  it('la référence a été capturée sur les fichiers héliocentriques livrés', () => {
    for (const [probe, file] of Object.entries(plan.files))
      expect(bodies[probe]?.file, probe).toBe(file);
  });

  it('chaque segment du plan est livré, et seuls ceux-là', () => {
    // Une phase autour d'un petit corps porte ses DÉTAILS (quelques heures au pas de quelques
    // minutes, ligne 45.10) : chacun est un segment livré de plus, marqué `detail`.
    const planned = plan.encounters.flatMap((e) =>
      e.segment
        ? [
            { ...e.segment, probe: e.probe, planet: e.planet },
            ...('details' in e.segment && e.segment.details
              ? e.segment.details.map((d) => ({
                  ...d,
                  kind: 'detail',
                  probe: e.probe,
                  planet: e.planet,
                }))
              : []),
          ]
        : []
    );
    for (const segment of planned) {
      const entry = bodies[segment.name];
      expect(entry, segment.name).toBeDefined();
      expect(entry?.segmentOf).toBe(segment.probe);
      expect(entry?.center).toBe(segment.planet);
      expect(entry?.stepDays).toBeCloseTo(segment.stepMinutes / 1440, 12);
      // Les poussées que l'outil a trouvées sont publiées telles quelles (mises en orbite).
      expect(entry?.impulses ?? []).toEqual(
        'impulses' in segment ? segment.impulses : []
      );
    }
    // Le séparateur `--` est réservé aux segments du plan (cf. `--flybys` du générateur) ; le
    // drapeau `flyby` aux SURVOLS, une phase en orbite (`kind: 'orbit'`) n'en porte pas.
    const planNames = planned.map((s) => s.name).sort();
    const flybyNames = planned
      .filter((s) => s.kind === 'flyby')
      .map((s) => s.name)
      .sort();
    const flagged = Object.keys(bodies).filter((name) => bodies[name]?.flyby);
    const detailed = Object.keys(bodies).filter((name) => bodies[name]?.detail);
    expect(detailed.sort()).toEqual(
      planned
        .filter((s) => s.kind === 'detail')
        .map((s) => s.name)
        .sort()
    );
    const named = Object.keys(bodies).filter((name) => name.includes('--'));
    expect(flagged.sort()).toEqual(flybyNames);
    expect(named.sort()).toEqual(planNames);
    expect(planned.filter((s) => s.kind === 'orbit').length).toBeGreaterThan(0);
  });

  it('une rencontre que le relevé ne corrige pas dit pourquoi', () => {
    for (const e of plan.encounters) {
      if ('note' in e) expect(e.reference, e.probe).toHaveLength(0);
      else
        expect(e.reference.length, `${e.probe} ${e.planet}`).toBeGreaterThan(0);
    }
  });

  for (const e of plan.encounters.filter(
    (encounter) => !('note' in encounter)
  )) {
    it(`${e.probe} au plus près de ${e.planet} le ${e.closestAt.slice(0, 10)} : sous ${plan.maxShare * 100} % de la distance`, () => {
      const worst = worstShare(e.probe, e.planet, e.reference);
      expect(
        worst.share,
        `pire écart ${worst.km.toFixed(1)} km (${(worst.share * 100).toFixed(2)} %) le ${worst.date}`
      ).toBeLessThan(plan.maxShare);
    });
  }

  /**
   * Juno autour de Jupiter (pas 2) ne tient la borne au pas de 12 h QUE par le terme J2 de la
   * propagation : sans lui, ses périjoves (4 000 km des nuages) sortent de la borne. Mesuré le
   * 2026-10-11 : 1,58 % au pire en deux corps sur six mois de 2024, 0,16 % avec J2.
   */
  it('sans l’aplatissement de Jupiter, Juno en orbite sort de la borne', () => {
    const e = plan.encounters.find(
      (encounter) =>
        encounter.segment?.kind === 'orbit' && encounter.probe === 'juno'
    );
    if (!e?.segment) throw new Error('phase en orbite de Juno absente du plan');
    const loaded = (
      service as unknown as {
        bodies: Map<string, { dynamics?: { oblateness?: unknown } }>;
      }
    ).bodies;
    const dynamics = loaded.get(e.segment.name)!.dynamics!;
    const flat = dynamics.oblateness;
    expect(flat).toBeDefined();
    delete dynamics.oblateness;
    try {
      expect(worstShare(e.probe, e.planet, e.reference).share).toBeGreaterThan(
        plan.maxShare
      );
    } finally {
      dynamics.oblateness = flat;
    }
  });

  it('sans son segment, un survol retombe hors de la borne (la garde mord)', () => {
    const e = plan.encounters.find(
      (encounter) => encounter.segment?.name === 'juice--earth-2024-08-20'
    );
    if (!e?.segment) throw new Error('survol témoin absent du plan');
    const loaded = (service as unknown as { bodies: Map<string, unknown> })
      .bodies;
    const segment = loaded.get(e.segment.name);
    loaded.delete(e.segment.name);
    try {
      expect(worstShare(e.probe, e.planet, e.reference).share).toBeGreaterThan(
        1
      );
    } finally {
      loaded.set(e.segment.name, segment);
    }
  });

  /**
   * Le prélèvement d'OSIRIS-REx sur Bennu (2020-10-20) ne tient qu'avec son segment de DÉTAIL,
   * au pas d'une minute : sans lui, la phase au pas de 3 h laisse la sonde à des dizaines de
   * mètres d'un corps de 500 m (ligne 45.10, mesuré le 2026-10-11).
   */
  it('sans son détail, le prélèvement d’OSIRIS-REx sort de la borne (la garde mord)', () => {
    const e = plan.encounters.find(
      (encounter) =>
        encounter.probe === 'osiris-rex' &&
        encounter.closestAt.startsWith('2020-10-20')
    );
    const name = 'osiris-rex--bennu-2020-10-20-2020-10-20-19h43';
    if (!e?.segment || !('details' in e.segment))
      throw new Error('phase du prélèvement absente du plan');
    const loaded = (service as unknown as { bodies: Map<string, unknown> })
      .bodies;
    const detail = loaded.get(name);
    expect(detail).toBeDefined();
    loaded.delete(name);
    try {
      expect(worstShare(e.probe, e.planet, e.reference).share).toBeGreaterThan(
        plan.maxShare
      );
    } finally {
      loaded.set(name, detail);
    }
  });

  /**
   * APOPHIS, 13 avril 2029 (2026-12-25). Son fichier héliocentrique ne connaît que le Soleil : il plaçait l'astéroïde
   * jusqu'à 229 000 km de sa position, et à 41 038 km de la Terre au plus près. Vecteurs géocentriques d'Horizons
   * (`99942;`, `500@399`, écliptique J2000, TDB, km) lus le 2026-12-25.
   */
  const APOPHIS = (
    [
      ['2029-04-10T00:00:00Z', [-1467999.9, -1264262.7, -555835.5]],
      ['2029-04-12T00:00:00Z', [-740742.8, -607165.1, -272490.4]],
      ['2029-04-13T12:00:00Z', [-189141.2, -108321.8, -56892.2]],
      ['2029-04-13T20:00:00Z', [-55940.4, 7578.1, -6036.8]],
      ['2029-04-13T21:30:00Z', [-25195.8, 28886.3, 4219.3]],
      ['2029-04-13T22:00:00Z', [-13823.8, 35034.5, 7540.7]],
      ['2029-04-14T00:00:00Z', [32707.7, 52988.3, 19168.9]],
      ['2029-04-14T15:00:00Z', [349489.5, 138679.5, 88305]],
      ['2029-04-16T00:00:00Z', [1018332.3, 313988.4, 231430.3]],
      ['2029-04-18T00:00:00Z', [1983435.1, 566797, 437097.1]],
    ] as const
  ).map(([tdb, km]) => ({
    date: new Date(Date.parse(tdb) - TDB_MINUS_UTC_MS).toISOString(),
    km,
  }));

  it('Apophis près de la Terre en avril 2029 : à moins de 20 km de Horizons, et 38 011 km au plus près', () => {
    for (const reference of APOPHIS)
      expect(
        worstShare('apophis', 'earth', [reference]).km,
        reference.date
      ).toBeLessThan(20);
    const distanceKm = (iso: string) =>
      service
        .getHeliocentricAU('apophis', new Date(iso))!
        .distanceTo(service.getHeliocentricAU('earth', new Date(iso))!) *
      KM_PER_AU;
    expect(distanceKm('2029-04-13T21:45:04Z')).toBeCloseTo(38_011.3, -0.5);
    expect(distanceKm('2029-04-13T21:40:04Z')).toBeGreaterThan(38_050);
    expect(distanceKm('2029-04-13T21:50:04Z')).toBeGreaterThan(38_050);
  });

  it('sans son fichier d’approche, Apophis s’écarte de plus de 30 % de la distance (la garde mord)', () => {
    const loaded = (service as unknown as { bodies: Map<string, unknown> })
      .bodies;
    const approach = loaded.get('apophis-earth');
    expect(approach).toBeDefined();
    loaded.delete('apophis-earth');
    try {
      expect(worstShare('apophis', 'earth', APOPHIS).share).toBeGreaterThan(
        0.3
      );
    } finally {
      loaded.set('apophis-earth', approach);
    }
  });

  it('une sonde près d’un petit corps se mesure contre le corps DESSINÉ, et le dit', () => {
    // Horizons ne sert Ryugu ni Lutetia comme centre : la vérité est la sonde MOINS le corps
    // par la solution du fichier qui le dessine, et le segment en porte la commande.
    const aroundSmall = plan.encounters.filter(
      (e) => e.segment && 'relativeTo' in e.segment
    );
    expect(aroundSmall.length).toBeGreaterThanOrEqual(10);
    for (const e of aroundSmall)
      expect(bodies[e.segment!.name]?.center).toBe(e.planet);
  });
});
