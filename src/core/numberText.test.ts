import { beforeEach, describe, expect, it } from 'vitest';
import {
  keepNumbersWhole,
  kelvinWithConversion,
  superscript,
} from './numberText';
import { setUnitSystem } from './units';

const plain = (text: string): string =>
  text.split(String.fromCharCode(160)).join(' ');

describe('textes de nombres partagés', () => {
  beforeEach(() => setUnitSystem('metric'));

  it('écrit les exposants, négatifs compris', () => {
    expect(superscript(24)).toBe('\u00b2\u2074');
    expect(superscript(-3)).toBe('\u207b\u00b3');
    expect(superscript(0)).toBe('\u2070');
  });

  it('écrit le kelvin publié puis sa conversion', () => {
    const fmt = (n: number): string => String(Math.round(n));
    expect(plain(kelvinWithConversion(165, fmt))).toBe('165 K (-108 °C)');
    setUnitSystem('imperial');
    expect(plain(kelvinWithConversion(165, fmt))).toBe('165 K (-163 °F)');
  });
});

describe('keepNumbersWhole', () => {
  it('lie les groupes de chiffres et l’unité, sans toucher au reste de la phrase', () => {
    expect(
      keepNumbersWhole(
        '9 décembre 2026. L’orbite va de 590 à 11 638 km, au lieu de 1 176 000 km.'
      )
    ).toBe(
      '9 décembre 2026. L’orbite va de 590 à 11\u00a0638\u00a0km, au lieu de 1\u00a0176\u00a0000\u00a0km.'
    );
  });

  it('ne lie ni une date, ni une heure, ni un nombre suivi d’un mot', () => {
    for (const text of [
      '20 octobre 2018, 04:24:57 UTC',
      'in 2020 345 km', // une année n'est pas un premier groupe de trois chiffres
      '6 passages, 58 heures, 9 survols',
      '19,064 km',
    ])
      expect(keepNumbersWhole(text).replace(/\u00a0(?=km)/g, ' ')).toBe(text);
  });
});
