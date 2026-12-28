import { Matrix4, Quaternion, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import hyperion from '@/registry/entities/hyperion.json';
import { equatorialToScene } from '@/core/frames';
import { createTumble, type TumbleState } from '@/core/tumble';
import { cardEn as en } from '@/i18n/dict-card-en';
import { cardEs as es } from '@/i18n/dict-card-es';
import { cardFr as fr } from '@/i18n/dict-card-fr';
import { cardPtBR as pt } from '@/i18n/dict-card-pt-BR';
import tour from '@/registry/tours/saturn-icy-moons.json';
import targets from '../../scripts/spice-pose-targets.json';
import book from '../../scripts/tumbler-poses.json';
import table from './hyperionTumble.json';
import { SEEN_FROM_PROBE } from './seenSide';

/**
 * HYPÉRION TOURNÉE COMME ELLE L'ÉTAIT (2026-12-28). La table vient d'une trajectoire ajustée sur les photos de Cassini
 * (`scripts/spice-pose/motion.py`). Ici, elle est lue comme l'application la lit, et confrontée à l'orientation que chaque photo donne
 * à elle seule : une erreur de repère, d'horloge ou de sens la ferait tomber à des dizaines de degrés.
 */
const tumble = createTumble(table);
const photos = Object.entries(book['hyperion-cassini'].photos);
const DEG = Math.PI / 180;

type Axes = Pick<TumbleState, 'north' | 'meridian'>;

/** Pôle (ascension droite, déclinaison) et angle du méridien, à la manière de l'UAI, dans le repère de la scène. */
function axesOf([ra, dec, w]: readonly number[]): Axes {
  const [a, d, m] = [ra! * DEG, dec! * DEG, w! * DEG];
  const north = new Vector3(
    Math.cos(d) * Math.cos(a),
    Math.cos(d) * Math.sin(a),
    Math.sin(d)
  );
  const node = new Vector3(-Math.sin(a), Math.cos(a), 0);
  const meridian = node
    .clone()
    .multiplyScalar(Math.cos(m))
    .addScaledVector(north.clone().cross(node), Math.sin(m));
  const scene = (v: Vector3) => equatorialToScene(v.x, v.y, v.z).normalize();
  return { north: scene(north), meridian: scene(meridian) };
}

const turn = ({ north, meridian }: Axes): Quaternion =>
  new Quaternion().setFromRotationMatrix(
    new Matrix4().makeBasis(meridian, north.clone().cross(meridian), north)
  );
const gapDeg = (a: Axes, b: Axes): number => turn(a).angleTo(turn(b)) / DEG;

const known = photos.filter(([, p]) => tumble(Date.parse(p.at)).measured);
const gaps = known.map(([, p]) =>
  gapDeg(tumble(Date.parse(p.at)), axesOf(p.pose))
);

describe('Hypérion, tournée comme Cassini l’a vue', () => {
  it('à l’instant de chaque photo, la scène la tourne comme la photo', () => {
    // `pose` dessine la carte et la trajectoire l'a retenue : ceci juge le repère, l'horloge et le sens de lecture, pas la mesure.
    expect(known.length).toBeGreaterThan(40);
    const sorted = [...gaps].sort((a, b) => a - b);
    expect(sorted[Math.floor(sorted.length / 2)]).toBeLessThan(3);
    expect(sorted.at(-1)).toBeLessThan(10);
  });

  it('« à moins de dix degrés près » : l’écart aux orientations mesurées SANS la trajectoire', () => {
    const off = known
      .map(([, p]) => (p as { offMotionDeg?: number }).offMotionDeg!)
      .sort((a, b) => a - b);
    expect(off.every(Number.isFinite)).toBe(true);
    expect(off[Math.floor(off.length / 2)]).toBeLessThan(3);
    expect(off[Math.floor(off.length * 0.9)]).toBeLessThan(6);
    // Le pire est le passage d'août 2005, le plus lointain (608 000 à 688 000 km).
    expect(off.at(-1)).toBeLessThan(10);
    for (const lang of [en, fr, es, pt])
      expect(lang['tb.known']).toMatch(
        /within ten degrees|moins de dix degrés|menos de diez grados|menos de dez graus/
      );
  });

  it('témoin : une heure de retard se verrait déjà, six heures sautent aux yeux', () => {
    const late = (hours: number): number => {
      const g = known.map(([, p]) =>
        gapDeg(tumble(Date.parse(p.at) + hours * 3_600_000), axesOf(p.pose))
      );
      return g.reduce((a, b) => a + b, 0) / g.length;
    };
    expect(late(1)).toBeGreaterThan(late(0) + 0.5);
    expect(late(-1)).toBeGreaterThan(late(0) + 0.5);
    expect(late(6)).toBeGreaterThan(15);
  });

  it('le point du sol sous la sonde est celui que la photo montre', () => {
    for (const [name, p] of known) {
      const { north, meridian } = tumble(Date.parse(p.at));
      const [x, y, z] = p.probe as [number, number, number];
      const sight = equatorialToScene(x, y, z).normalize();
      const [lat, lon] = [
        Math.asin(sight.dot(north)),
        Math.atan2(
          sight.dot(north.clone().cross(meridian)),
          sight.dot(meridian)
        ),
      ];
      const [seenLat, seenLon] = p.below.map((v) => v * DEG) as [
        number,
        number,
      ];
      const apart = Math.acos(
        Math.min(
          1,
          Math.sin(lat) * Math.sin(seenLat) +
            Math.cos(lat) * Math.cos(seenLat) * Math.cos(lon - seenLon)
        )
      );
      expect(apart / DEG, name).toBeLessThan(10);
    }
  });

  it('elle tourne quatre à cinq fois et demie plus vite que son orbite, comme publié, et pas autour d’un axe fixe', () => {
    // Goldberg et Batygin 2024 (arXiv 2402.15672) : « environ 4,2 fois la vitesse synchrone », un tour d'orbite en 21,28 jours.
    const HOUR = 3_600_000;
    for (const { from, to } of tumble.periods) {
      const [a, b] = [Date.parse(from), Date.parse(to)];
      const rates: number[] = [];
      for (let ms = a; ms < b - HOUR; ms += 24 * HOUR)
        rates.push(gapDeg(tumble(ms), tumble(ms + HOUR)) * 24);
      const mean = rates.reduce((x, y) => x + y, 0) / rates.length;
      expect(mean / (360 / 21.28)).toBeGreaterThan(3.9);
      expect(mean / (360 / 21.28)).toBeLessThan(5.5);
      expect(Math.max(...rates) - Math.min(...rates)).toBeGreaterThan(5);
      // La vitesse écrite dans la fiche, qui sert avant la lecture de la table, est cette moyenne.
      const days = hyperion.config.rotationSpeed.$rotationHours.$days;
      expect(Math.abs((360 / mean - days) / days)).toBeLessThan(0.05);
    }
  });

  it('les périodes ne dépassent pas les photos de plus que la marge déclarée, et aujourd’hui est inconnu', () => {
    const { arcs, marginDays } =
      targets.targets['hyperion-cassini'].tumbling.motion;
    expect(tumble.periods).toHaveLength(arcs.length);
    for (const { from, to } of tumble.periods) {
      const inside = known
        .map(([, p]) => Date.parse(p.at))
        .filter((ms) => ms >= Date.parse(from) && ms <= Date.parse(to));
      const margin = (marginDays + 1) * 86_400_000;
      expect(Math.min(...inside) - Date.parse(from)).toBeLessThan(margin);
      expect(Date.parse(to) - Math.max(...inside)).toBeLessThan(margin);
    }
    expect(tumble(Date.parse('2026-12-28T00:00:00Z')).measured).toBe(false);
  });

  it('la fiche annonce ces périodes, à un mois près, dans chaque langue', () => {
    const { en: english, ...others } = hyperion.config.realData.description;
    const said = [
      ...english.matchAll(/from (\w+ \d{4}) to (\w+ \d{4})/g),
    ].slice(-tumble.periods.length);
    const MONTH = 32 * 86_400_000;
    tumble.periods.forEach(({ from, to }, i) => {
      const [, a, b] = said[i]!;
      const gap = (text: string, iso: string) =>
        Math.abs(Date.parse(`1 ${text} UTC`) - Date.parse(iso));
      expect(gap(a!, from), a).toBeLessThan(MONTH);
      expect(gap(b!, to), b).toBeLessThan(MONTH);
    });
    const years = (text: string) => (text.match(/20\d\d/g) ?? []).join(' ');
    for (const text of Object.values(others))
      expect(years(text)).toBe(years(english));
  });

  it('chaque « la voir comme Cassini » est l’instant d’une photo, un passage chacun', () => {
    const { probe, at } = SEEN_FROM_PROBE.get('hyperion')!;
    expect(probe).toBe('cassini');
    const taken = new Set(known.map(([, p]) => p.at));
    for (const iso of at) expect(taken.has(iso), iso).toBe(true);
    const days = at.map((iso) => Date.parse(iso) / 86_400_000);
    for (let i = 1; i < days.length; i++)
      expect(days[i]! - days[i - 1]!).toBeGreaterThan(5);
  });

  it('la visite des lunes glacées passe à une date où son orientation est connue, et le dit', () => {
    const jump = tour.steps.find((s) => s.kind === 'jumpToDate')!;
    const date = (jump as { date: { $date: string } }).date.$date;
    expect(tumble(Date.parse(date)).measured).toBe(true);
  });
});
