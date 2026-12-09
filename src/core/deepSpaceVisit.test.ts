import { describe, expect, it } from 'vitest';
import distances from '@/registry/deep-space/distances.json';
import deepsky from '../../public/assets/sky/deepsky.json';
import { cardEn } from '../i18n/dict-card-en';
import { cardFr } from '../i18n/dict-card-fr';
import { cardEs } from '../i18n/dict-card-es';
import { cardPtBR } from '../i18n/dict-card-pt-BR';
import type { DeepSkyFile } from './deepsky';
import { parseDeepSpaceData, placeObjects } from './deepSpace';
import {
  DEEP_VISIT,
  PLACEHOLDERS,
  clampStep,
  fillText,
  placeholdersOf,
  requirementHolds,
  stepValues,
  type Formatter,
} from './deepSpaceVisit';

const data = parseDeepSpaceData(distances);
const { placed } = placeObjects(
  data,
  (deepsky as unknown as DeepSkyFile).objects
);
const f: Formatter = {
  number: (v, d) => String(Number(v.toPrecision(d))),
  fixed: (v, d) => v.toFixed(d),
};
const dicts = {
  en: cardEn,
  fr: cardFr,
  es: cardEs,
  'pt-BR': cardPtBR,
} as Record<string, Record<string, string>>;

describe("le parcours guidé de l'espace profond", () => {
  it('ne désigne que des objets du registre', () => {
    for (const s of DEEP_VISIT) {
      expect(placed.some((p) => p.designation === s.focus)).toBe(true);
      if (s.compare)
        expect(placed.some((p) => p.designation === s.compare)).toBe(true);
    }
  });

  it("chaque affirmation de comparaison d'une étape tient dans les données", () => {
    for (const s of DEEP_VISIT) expect(requirementHolds(s, placed)).toBe(true);
  });

  it('falsifié : une comparaison inversée est refusée', () => {
    const galaxies = DEEP_VISIT.find((s) => s.id === 'galaxies')!;
    const inverted = {
      ...galaxies,
      focus: galaxies.compare!,
      compare: galaxies.focus,
    };
    expect(requirementHolds(inverted, placed)).toBe(false);
  });

  it('les textes de chaque langue ne portent que des emplacements connus, tous remplis', () => {
    for (const [lang, dict] of Object.entries(dicts)) {
      for (const s of DEEP_VISIT) {
        const values = stepValues(s, placed, f);
        for (const part of ['title', 'body']) {
          const text = dict[`ds.visit.s.${s.id}.${part}`];
          expect(text, `${lang} ${s.id} ${part}`).toBeTruthy();
          for (const p of placeholdersOf(text!))
            expect(PLACEHOLDERS as readonly string[]).toContain(p);
          const filled = fillText(text!, values);
          expect(filled).not.toMatch(/[{}]/);
        }
      }
    }
  });

  it("n'écrit aucun nombre dans les textes des étapes (ils viennent des données)", () => {
    for (const [lang, dict] of Object.entries(dicts))
      for (const s of DEEP_VISIT)
        expect(
          dict[`ds.visit.s.${s.id}.body`]!.replace(/\{[a-zA-Z0-9]+\}/g, ''),
          lang
        ).not.toMatch(/\d/);
  });

  it('une étape ne se dit pas à moitié : un emplacement vide lève', () => {
    expect(() => fillText('{extent}', { extent: '' })).toThrow();
    expect(() => fillText('{inconnu}', {})).toThrow();
  });

  it("les nombres de l'étape de comparaison viennent des deux objets", () => {
    const step = DEEP_VISIT.find((s) => s.id === 'galaxies')!;
    const v = stepValues(step, placed, f);
    expect(v['name']).not.toBe(v['name2']);
    expect(Number(v['nearerBy'])).toBeGreaterThan(1);
  });

  it("borne l'étape d'une adresse", () => {
    expect(clampStep(undefined)).toBe(0);
    expect(clampStep(-3)).toBe(0);
    expect(clampStep(99)).toBe(DEEP_VISIT.length - 1);
    expect(clampStep(2.5)).toBe(0);
  });
});
