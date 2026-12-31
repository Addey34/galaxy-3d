import { describe, expect, it } from 'vitest';

import { cardEn } from '../i18n/dict-card-en';
import { cardFr } from '../i18n/dict-card-fr';
import { en } from '../i18n/dict-en';
import { verticalReferenceOf } from './heightSample';
import {
  coordinateText,
  describeMeasure,
  exaggerationText,
  heightText,
  lengthText,
  signedHeightText,
  slopeText,
  type DisplayContext,
  type Translate,
} from './measureDisplay';
import { summarize, type ProfileSample } from './surfaceMeasure';
import { modelOf } from './surfaceMeasure.fixtures';

const dictionary = (words: Record<string, string>): Translate => {
  return (key, vars) => {
    let text = words[key] ?? key;
    for (const [name, value] of Object.entries(vars ?? {}))
      text = text.replace(`{${name}}`, String(value));
    return text;
  };
};
const tEn = dictionary({ ...en, ...cardEn });
const tFr = dictionary({ ...en, ...cardFr });
const metric: DisplayContext = { t: tEn, locale: 'en-US', units: 'metric' };
const imperial: DisplayContext = { t: tEn, locale: 'en-US', units: 'imperial' };
const NBSP = ' ';

function sample(
  distanceKm: number,
  heightM: number | null,
  kind: ProfileSample['kind'] = 'measured'
): ProfileSample {
  return {
    distanceKm,
    latitudeDeg: 1,
    longitudeDeg: distanceKm / 30,
    kind,
    level: 4,
    radiusKm: heightM === null ? null : 1737.4 + heightM / 1000,
    heightM,
  };
}

function build(samples: ProfileSample[], lengthKm: number) {
  return summarize(samples, {
    reference: verticalReferenceOf(modelOf()),
    a: { latitudeDeg: 1, longitudeDeg: 0 },
    b: { latitudeDeg: 1, longitudeDeg: lengthKm / 30 },
    plan: {
      points: [],
      distanceKm: lengthKm,
      stepKm: lengthKm / (samples.length - 1),
      pitchM: 450,
    },
    nativeM: 300,
    servedM: 450,
    effectiveM: 450,
    quantumM: 0.25,
    levels: [4],
    filledFraction: null,
    reduced: false,
  });
}

describe('écriture des grandeurs', () => {
  it('écrit une longueur en m sous 1 km et en km au-delà, selon les unités', () => {
    expect(lengthText(0.5, metric)).toBe(`500${NBSP}m`);
    expect(lengthText(12.345, metric)).toBe(`12.3${NBSP}km`);
    expect(lengthText(1234.5, metric)).toBe(`1,235${NBSP}km`);
    // 1 mi = 1,609344 km exactement ; 100 m = 328,084 pi.
    expect(lengthText(1.609344, imperial)).toBe(`1.00${NBSP}mi`);
    expect(lengthText(0.1, imperial)).toBe(`328${NBSP}ft`);
  });

  it('ne rend jamais « -0 » et signe une différence', () => {
    expect(heightText(-0.2, metric)).toBe(`0${NBSP}m`);
    expect(heightText(-1234.4, metric)).toBe(`-1,234${NBSP}m`);
    expect(signedHeightText(2000, metric)).toBe(`+2,000${NBSP}m`);
    expect(signedHeightText(-300, metric)).toBe(`−300${NBSP}m`);
    expect(signedHeightText(0.1, metric)).toBe(`0${NBSP}m`);
    expect(heightText(100, imperial)).toBe(`328${NBSP}ft`);
    expect(slopeText(-3.14159, metric)).toBe('−3.1°');
  });

  it('écrit les coordonnées avec leurs points cardinaux', () => {
    expect(coordinateText(-43.3, 11.2, metric)).toBe(
      `43.30°${NBSP}S, 11.20°${NBSP}E`
    );
    expect(coordinateText(10, -170, metric)).toBe(
      `10.00°${NBSP}N, 170.00°${NBSP}W`
    );
    // En français, l'ouest s'écrit O : le point cardinal vient du dictionnaire, pas du code.
    expect(
      coordinateText(10, -170, { t: tFr, locale: 'fr-FR', units: 'metric' })
    ).toContain(`${NBSP}O`);
  });

  it('ne dit une exagération verticale que si elle existe', () => {
    expect(exaggerationText(null, metric)).toBeNull();
    expect(exaggerationText(Infinity, metric)).toBeNull();
    expect(exaggerationText(12.34, metric)).toContain('12');
  });
});

describe('ce que la mesure a le droit de dire', () => {
  const full = build([sample(0, 100), sample(5, 600), sample(10, 350)], 10);

  it('donne toutes les grandeurs, chacune avec sa définition', () => {
    const text = describeMeasure(full, metric);
    const byId = Object.fromEntries(text.rows.map((row) => [row.id, row]));
    expect(byId['distance']!.value).toBe(`10.0${NBSP}km`);
    expect(byId['delta']!.value).toBe(`+250${NBSP}m`);
    expect(byId['delta']!.detail).toBe(`A: 100${NBSP}m, B: 350${NBSP}m`);
    expect(byId['max']!.value).toBe(`600${NBSP}m`);
    expect(byId['max']!.detail).toContain('5.00');
    expect(text.rows.every((row) => row.available)).toBe(true);
    // Trois définitions de longueur, trois libellés différents.
    const labels = [
      byId['distance']!.label,
      byId['straight']!.label,
      byId['profile']!.label,
    ];
    expect(new Set(labels).size).toBe(3);
    // La référence : une sphère, jamais un niveau de la mer.
    expect(text.reference[0]).toContain('reference sphere');
    expect(text.reference[0]).toContain('not a sea level');
  });

  it('une zone sans mesure est « indisponible » avec sa raison, jamais un zéro', () => {
    // Un trou au milieu : la longueur le long du relief ne se calcule pas, mais les deux extrémités sont mesurées.
    const gap = build(
      [sample(0, 100), sample(5, null, 'none'), sample(10, 350)],
      10
    );
    const middle = describeMeasure(gap, metric);
    const mid = Object.fromEntries(middle.rows.map((row) => [row.id, row]));
    expect(mid['profile']!.available).toBe(false);
    expect(mid['profile']!.value).toBe('unavailable');
    expect(mid['profile']!.detail).toContain('no measurement');
    expect(mid['straight']!.available).toBe(true);
    expect(mid['delta']!.available).toBe(true);
    expect(middle.coverage.join(' ')).toContain(
      '1 samples have no measurement'
    );
    // Les extrêmes ne portent que des valeurs mesurées.
    expect(mid['min']!.value).toBe(`100${NBSP}m`);

    // Une extrémité sans mesure : tout ce qui en dépend est indisponible, et ne contient aucun chiffre.
    const end = build(
      [sample(0, 100), sample(5, 200), sample(10, null, 'none')],
      10
    );
    const byId = Object.fromEntries(
      describeMeasure(end, metric).rows.map((row) => [row.id, row])
    );
    for (const id of ['straight', 'profile', 'delta', 'slopeNet'] as const) {
      expect(byId[id]!.available, id).toBe(false);
      expect(byId[id]!.value, id).toBe('unavailable');
      expect(byId[id]!.value, id).not.toMatch(/\d/);
    }
    // La raison dit CE qui manque : une extrémité, pas « une partie du profil ».
    expect(byId['straight']!.detail).toContain('One of the two points');
    expect(byId['profile']!.detail).toContain('Part of the profile');
  });

  it('nomme une transition vers la sphère de référence comme non mesurée', () => {
    const edge = build(
      [sample(0, 100), sample(5, null, 'transition'), sample(10, 350)],
      10
    );
    expect(describeMeasure(edge, metric).coverage.join(' ')).toContain(
      'interpolated, not measured'
    );
  });

  it('dit que des hauteurs relatives ne se comparent pas d’une aire à l’autre, et seulement alors (Europe)', () => {
    const plain = build([sample(0, 100), sample(10, 350)], 10);
    const relative = {
      ...plain,
      reference: { ...plain.reference, relative: true },
    };
    const sentence = cardEn['measure.ref.relative'];
    expect(describeMeasure(relative, metric).reference).toContain(sentence);
    expect(describeMeasure(plain, metric).reference).not.toContain(sentence);
  });

  it("n'oublie aucune variable dans les phrases, en anglais comme en français", () => {
    const edge = build(
      [
        sample(0, 100),
        sample(5, null, 'transition'),
        sample(6, null, 'none'),
        sample(10, 350),
      ],
      10
    );
    for (const ctx of [
      metric,
      imperial,
      { t: tFr, locale: 'fr-FR', units: 'metric' as const },
    ]) {
      const text = describeMeasure(edge, ctx);
      const all = [
        ...text.rows.flatMap((row) => [row.label, row.value, row.detail ?? '']),
        ...text.resolution,
        ...text.reference,
        ...text.coverage,
        ...text.limits,
      ];
      for (const line of all) {
        expect(line, line).not.toMatch(/[{}]/);
        expect(line, line).not.toMatch(/^measure\./);
      }
    }
  });
});

describe('la limite du budget de lectures', () => {
  it('dit combien de points n’ont pas été lus, sur combien, et le plafond, dans chaque langue', () => {
    const base = build([sample(0, 100), sample(5, null), sample(10, 350)], 10);
    const limited = {
      ...base,
      limits: [...base.limits, 'budget' as const],
      tiles: { requested: 16, max: 16, deniedPoints: 1 },
    };
    const en = describeMeasure(limited, metric).limits.join(' ');
    expect(en).toContain('Points not read: 1 of 3');
    expect(en).toContain('16 data requests');
    const fr = describeMeasure(limited, {
      t: tFr,
      locale: 'fr-FR',
      units: 'metric' as const,
    }).limits.join(' ');
    expect(fr).toContain('Points non lus : 1 sur 3');
    expect(fr).toContain('16 requêtes');
    // Sans la limite, rien n'est dit.
    expect(describeMeasure(base, metric).limits.join(' ')).not.toContain(
      'Points not read'
    );
  });
});
