import { describe, expect, it } from 'vitest';
import { elideFrench } from './frenchElision';

describe('elideFrench', () => {
  it('élide « de » et « que » devant un nom propre qui commence par une voyelle', () => {
    expect(elideFrench('Survol de Uranus par Voyager 2')).toBe(
      'Survol d’Uranus par Voyager 2'
    );
    expect(elideFrench('Mise en orbite de Europa Clipper')).toBe(
      'Mise en orbite d’Europa Clipper'
    );
    expect(elideFrench('centre de Éros, que Io')).toBe('centre d’Éros, qu’Io');
    expect(elideFrench('De Orus')).toBe('D’Orus');
    expect(elideFrench('autour de Hector')).toBe('autour d’Hector');
  });

  it('laisse les consonnes, le h, les minuscules, les lettres seules et les mots qui finissent par « de »', () => {
    for (const text of [
      'Survol de Vénus',
      'centre de Hayabusa2',
      'de Hera',
      'de un',
      'de A à B',
      'Il possède Uranus',
      'le code Uranus',
    ])
      expect(elideFrench(text)).toBe(text);
  });
});
