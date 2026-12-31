import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { CELESTIAL_CONFIG } from '@/config/bodies';
import { flattenBodies } from '@/config/catalog';
import { numberPattern, stepSceneDate } from '@/config/missionTestSupport';
import { TOUR_SCRIPTS } from '@/config/tourScripts';
import { COMET_TAILS } from '@/ui/cometTailsBlock';
import {
  WATER_LIMIT_AU,
  cometStateAt,
  dustGrainOffset,
  dustTailPoints,
  gasTailDirection,
  gasTailPoints,
  lengthFromSky,
  positionAngleDeg,
  seenLengthDeg,
  tailEmerges,
  tailLengthAu,
  type CometState,
} from './cometTails';
import { horizonsServiceFromDisk } from './horizonsTestFixture';

/**
 * LES QUEUES DES COMÈTES (lot 30) : le calcul est confronté aux angles de position publiés dans les circulaires de l'UAI et par la
 * British Astronomical Association, sur les vraies positions livrées. Rien n'y a été ajusté : la longueur seule l'est, comète par comète.
 */
const AU_KM = 149_597_870.7;
const service = horizonsServiceFromDisk();
const at = (
  name: string,
  iso: string
): { state: CometState; earth: THREE.Vector3 } => {
  const ms = Date.parse(iso);
  return {
    state: cometStateAt((d) => service.getHeliocentricAU(name, d), ms)!,
    earth: service.getHeliocentricAU('earth', new Date(ms))!.clone(),
  };
};
const gasAngle = (name: string, iso: string): number => {
  const { state, earth } = at(name, iso);
  return positionAngleDeg(
    earth,
    state.position,
    gasTailDirection(state).multiplyScalar(0.01)
  );
};
const dustAngle = (
  name: string,
  iso: string,
  beta: number,
  days: number
): number => {
  const { state, earth } = at(name, iso);
  return positionAngleDeg(
    earth,
    state.position,
    dustGrainOffset(state, beta, days)!
  );
};
const lengthAt = (name: string, iso: string): number => {
  const { h, k } = COMET_TAILS[name]!;
  return tailLengthAu(h, k, at(name, iso).state.position.length());
};

describe('la direction des queues, contre les angles publiés', () => {
  it.each([
    // [comète, date, angle publié de la queue de gaz, source, tolérance]
    ['hale-bopp', '1997-04-16T21:07:00Z', 46, 'IAUC 6631', 1],
    ['hyakutake', '1996-02-28T08:38:00Z', 289, 'IAUC 6334', 3],
    ['swift-tuttle', '1992-11-23T18:00:00Z', 44, 'IAUC 5663', 2],
    ['halley', '1986-04-02T00:00:00Z', 270, 'IAUC 4203', 5],
    ['halley', '1986-04-10T20:53:00Z', 335, 'IAUC 4203', 8],
  ])('gaz, %s le %s : %i° (%s)', (name, iso, published, _source, tolerance) => {
    expect(Math.abs(gasAngle(name, iso) - published)).toBeLessThan(tolerance);
  });

  it('le vent compte : une queue exactement opposée au Soleil manquerait Hale-Bopp de neuf degrés', () => {
    const { state, earth } = at('hale-bopp', '1997-04-16T21:07:00Z');
    const opposite = positionAngleDeg(earth, state.position, state.position);
    expect(Math.abs(opposite - 46)).toBeGreaterThan(8);
  });

  it('poussière : Hyakutake à 280° le 28 février 1996, du côté publié de la queue de gaz', () => {
    const iso = '1996-02-28T08:38:00Z';
    const fan = [0.5, 0.2, 0.1, 0.05, 0.02].map((beta) =>
      dustAngle('hyakutake', iso, beta, 40)
    );
    // Les grains les plus lourds sont les plus proches de l'angle publié ; tous sont du même côté de la queue de gaz.
    expect(Math.abs(Math.min(...fan) - 280)).toBeLessThan(3);
    expect(Math.abs(Math.max(...fan) - 280)).toBeLessThan(9);
    expect(Math.max(...fan)).toBeLessThan(gasAngle('hyakutake', iso));
  });

  it('poussière : l’éventail de Swift-Tuttle couvre celui que publie l’IAUC 5663, de 10 à 40°', () => {
    const iso = '1992-11-23T18:00:00Z';
    expect(dustAngle('swift-tuttle', iso, 1, 10)).toBeCloseTo(40, -1);
    expect(dustAngle('swift-tuttle', iso, 0.01, 60)).toBeLessThan(20);
  });

  it('poussière : Tsuchinshan-ATLAS à 255° le 1er octobre 2024 (BAA)', () => {
    const angle = dustAngle(
      'tsuchinshan-atlas',
      '2024-10-01T19:00:00Z',
      0.5,
      10
    );
    expect(Math.abs(angle - 255)).toBeLessThan(4);
  });

  it('l’antiqueue de Tsuchinshan-ATLAS sort toute seule du calcul le 14 octobre 2024', () => {
    const iso = '2024-10-14T18:00:00Z';
    const { state, earth } = at('tsuchinshan-atlas', iso);
    const away = positionAngleDeg(earth, state.position, state.position);
    const heavy = dustAngle('tsuchinshan-atlas', iso, 0.01, 60);
    const light = dustAngle('tsuchinshan-atlas', iso, 0.5, 5);
    expect(Math.abs(light - away)).toBeLessThan(2);
    expect(Math.abs(Math.abs(heavy - away) - 180)).toBeLessThan(2);
  });
});

describe('la longueur', () => {
  it.each(Object.entries(COMET_TAILS).filter(([, f]) => f.observed))(
    '%s : la loi calée rend le relevé d’où elle vient',
    (name, { h, k, observed }) => {
      // Lovejoy : le relevé tombe deux jours après la fin de la trajectoire, le générateur la prolonge.
      if (name === 'lovejoy') return;
      const { state, earth } = at(name, observed!.date);
      const length = tailLengthAu(h, k, state.position.length());
      expect(length / observed!.lengthAu).toBeCloseTo(1, 1);
      if (observed!.km)
        expect((length * AU_KM) / observed!.km).toBeCloseTo(1, 1);
      else {
        const tip = gasTailDirection(state).multiplyScalar(length);
        expect(seenLengthDeg(earth, state.position, tip)).toBeCloseTo(
          observed!.deg!,
          0
        );
        expect(
          lengthFromSky(state, earth, observed!.deg!)! / length
        ).toBeCloseTo(1, 1);
      }
    }
  );

  it('contre-épreuves jamais employées au calage : McNaught (NASA) et Tchourioumov-Guérassimenko (ESA)', () => {
    // NASA : plus de 160 millions de km. ESA : 400 000 km le 8 octobre 2015.
    expect(
      lengthAt('mcnaught', '2007-01-12T20:00:00Z') * AU_KM
    ).toBeGreaterThan(140e6);
    const rosetta =
      lengthAt('churyumov-gerasimenko', '2015-10-08T00:00:00Z') * AU_KM;
    expect(rosetta / 400_000).toBeGreaterThan(0.7);
    expect(rosetta / 400_000).toBeLessThan(1.4);
  });

  it('une petite comète n’a pas de queue plus longue que sa chevelure', () => {
    expect(tailEmerges(16, 4.5, 0.34)).toBe(false);
    expect(
      tailEmerges(
        COMET_TAILS['hale-bopp']!.h,
        COMET_TAILS['hale-bopp']!.k,
        0.92
      )
    ).toBe(true);
  });
});

describe('le nuage de points', () => {
  const { state } = at('hale-bopp', '1997-04-01T03:00:00Z');
  const length = lengthAt('hale-bopp', '1997-04-01T03:00:00Z');

  it('toujours le même, fini, et dans la longueur annoncée à l’épaisseur près', () => {
    const cloud = dustTailPoints(state, length, 2000);
    expect([...dustTailPoints(state, length, 2000).offsets]).toEqual([
      ...cloud.offsets,
    ]);
    for (let i = 0; i < cloud.count; i++) {
      const distance = Math.hypot(...cloud.offsets.slice(i * 3, i * 3 + 3));
      expect(distance).toBeLessThan(length * 1.6);
      expect(cloud.weights[i]).toBeGreaterThanOrEqual(0);
    }
  });

  it('la queue de gaz reste à moins de cinq degrés de sa direction', () => {
    const axis = gasTailDirection(state);
    const cloud = gasTailPoints(state, length, length / 50, 700);
    for (let i = 7; i < cloud.count; i++) {
      const p = new THREE.Vector3().fromArray(cloud.offsets, i * 3);
      if (p.length() > 0)
        expect(THREE.MathUtils.radToDeg(p.angleTo(axis))).toBeLessThan(5);
    }
  });
});

describe('la table livrée', () => {
  const worlds = flattenBodies(CELESTIAL_CONFIG);

  it('couvre toutes les comètes du catalogue, et elles seules', () => {
    const comets = [...worlds]
      .filter(([, c]) => c.kind === 'comet')
      .map(([name]) => name);
    // SBDB ne publie pas d'éclat total (M1) pour deux astéroïdes qui n'ont montré de queue qu'un moment, ni pour Shoemaker-Levy 9.
    const without = comets.filter((name) => !(name in COMET_TAILS));
    expect(without.sort()).toEqual([
      'elst-pizarro',
      'shoemaker-levy-9',
      'wilson-harrington',
    ]);
    expect(
      Object.keys(COMET_TAILS).filter((name) => !comets.includes(name))
    ).toEqual([]);
  });

  it('le passage au plus près du Soleil que la fiche propose est bien un minimum de la distance', () => {
    for (const [name, { perihelion }] of Object.entries(COMET_TAILS)) {
      if (!perihelion) continue;
      const r = (hours: number): number =>
        service
          .getHeliocentricAU(
            name,
            new Date(Date.parse(perihelion) + hours * 3_600_000)
          )!
          .length();
      expect(r(0), name).toBeLessThan(r(-3));
      expect(r(0), name).toBeLessThan(r(3));
      expect(r(0), name).toBeLessThan(WATER_LIMIT_AU);
    }
    // Daté ailleurs : Halley le 9 février 1986, Hale-Bopp le 1er avril 1997 ; McNaught et ISON à l'heure près, relus sur Horizons.
    expect(COMET_TAILS['mcnaught']!.perihelion).toMatch(/^2007-01-12T19/);
    expect(COMET_TAILS['ison']!.perihelion).toMatch(/^2013-11-28T18/);
    expect(COMET_TAILS['halley']!.perihelion).toMatch(/^1986-02-09/);
    expect(COMET_TAILS['hale-bopp']!.perihelion).toMatch(/^1997-04-01/);
  });
});

describe('la visite « Les queues des comètes »', () => {
  const { steps } = TOUR_SCRIPTS.find((s) => s.id === 'comet-tails')!;
  const LOCALES = ['en', 'fr', 'es', 'pt-BR'] as const;
  const scenes = steps.flatMap((step, i) => {
    if (step.kind !== 'caption' || i === steps.length - 1) return [];
    const before = steps.slice(0, i);
    const fly = before.findLast((s) => s.kind === 'flyTo')!;
    const jump = before.findLast((s) => s.kind === 'jumpToDate')!;
    return [{ fly, iso: stepSceneDate(jump)!.toISOString(), text: step.text }];
  });

  it('chaque scène cadre les queues d’une comète qui en a', () => {
    for (const { fly, iso } of scenes) {
      if (fly.kind !== 'flyTo') throw new Error('vol attendu');
      expect(fly.tails).toBeDefined();
      const { h, k } = COMET_TAILS[fly.body]!;
      const r = at(fly.body, iso).state.position.length();
      expect(r).toBeLessThan(WATER_LIMIT_AU);
      expect(tailEmerges(h, k, r)).toBe(true);
    }
  });

  it('les distances au Soleil sont celles du calcul', () => {
    const million = (name: string, iso: string): number =>
      (at(name, iso).state.position.length() * AU_KM) / 1e6;
    const near = Date.parse(COMET_TAILS['mcnaught']!.perihelion!);
    for (const locale of LOCALES) {
      expect(scenes[0]!.text[locale]).toMatch(
        numberPattern(million('hale-bopp', scenes[0]!.iso), 0)
      );
      expect(scenes[2]!.text[locale]).toMatch(
        numberPattern(million('mcnaught', new Date(near).toISOString()), 0)
      );
    }
    // « Il y a six jours », et bien plus près que Mercure (46 millions de km au plus près).
    expect((Date.parse(scenes[2]!.iso) - near) / 86_400_000).toBeGreaterThan(6);
  });

  it('le 14 octobre 2024, la Terre est dans le plan de l’orbite de Tsuchinshan-ATLAS', () => {
    const { state, earth } = at('tsuchinshan-atlas', scenes[3]!.iso);
    const pole = state.position.clone().cross(state.velocity).normalize();
    const sight = earth.clone().sub(state.position).normalize();
    expect(
      Math.abs(THREE.MathUtils.radToDeg(Math.asin(sight.dot(pole))))
    ).toBeLessThan(1);
  });

  it('Hale-Bopp est au plus près du Soleil le jour où la visite le dit', () => {
    const r = (days: number): number =>
      service
        .getHeliocentricAU(
          'hale-bopp',
          new Date(Date.parse(scenes[0]!.iso) + days * 86_400_000)
        )!
        .length();
    expect(r(0)).toBeLessThan(r(-1));
    expect(r(0)).toBeLessThan(r(1));
  });
});
