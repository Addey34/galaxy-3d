import { describe, expect, it } from 'vitest';
import {
  MIN_BODY_LINES,
  PANEL_CAPACITY_LINES,
  PANEL_WRAP_CHARS,
  footerLines,
  paginateCaption,
  wrapLines,
} from './xrPanelText';
import { loadTourScripts } from '@/registry/tours/all';
import { cardEn } from '@/i18n/dict-card-en';
import { cardFr } from '@/i18n/dict-card-fr';
import { cardEs } from '@/i18n/dict-card-es';
import { cardPtBR } from '@/i18n/dict-card-pt-BR';

const DICTS = {
  en: cardEn,
  fr: cardFr,
  es: cardEs,
  'pt-BR': cardPtBR,
} as const;
const LANGS = ['en', 'fr', 'es', 'pt-BR'] as const;

describe('paginateCaption', () => {
  it('ne perd aucune ligne : toutes sont dans exactement une page', () => {
    const text = Array.from({ length: 400 }, (_, i) => `mot${i}`).join(' ');
    const pages = paginateCaption(text, ['pied un', 'pied deux']);
    expect(pages.flat()).toEqual(wrapLines(text, PANEL_WRAP_CHARS));
    expect(pages.length).toBeGreaterThan(1);
  });

  it('chaque page, avec la ligne vide et le pied, tient dans le panneau', () => {
    const text = 'a '.repeat(500);
    const footer = ['x', 'y', 'z'];
    for (const page of paginateCaption(text, footer))
      expect(page.length + 1 + footer.length).toBeLessThanOrEqual(
        PANEL_CAPACITY_LINES
      );
  });

  it('garde un plancher de lignes même avec un pied énorme', () => {
    const footer = Array.from({ length: 20 }, () => 'p');
    const pages = paginateCaption(
      'un deux trois quatre cinq six sept huit',
      footer
    );
    expect(pages[0]!.length).toBeLessThanOrEqual(MIN_BODY_LINES);
  });

  it('une légende vide a une page vide', () => {
    expect(paginateCaption('', [])).toEqual([['']]);
  });
});

describe('les légendes des visites en immersion, dans les quatre langues', () => {
  const tours = loadTourScripts();
  const captions = tours.flatMap((tour) =>
    tour.steps.flatMap((step) =>
      step.kind === 'caption' ? [{ id: tour.id, text: step.text }] : []
    )
  );

  it('il y a des légendes à vérifier', () => {
    expect(captions.length).toBeGreaterThan(50);
  });

  for (const lang of LANGS) {
    it(`${lang} : le pied le plus lourd laisse la place du plancher, et aucune légende n'est tronquée`, () => {
      const d = DICTS[lang] as Record<string, string>;
      // Pire pied : les trois limites ET l'indication de geste la plus longue.
      const notes = [
        d['webxr.tour.craftSkipped']!,
        d['webxr.tour.viewSkipped']!,
        d['webxr.tour.diveSkipped']!,
        d['webxr.tour.placeSkipped']!,
      ];
      const gesture = [d['webxr.tour.more']!, d['webxr.tour.next']!].sort(
        (a, b) => b.length - a.length
      )[0]!;
      const footer = footerLines([...notes, gesture]);
      expect(
        footer.length + 1 + MIN_BODY_LINES,
        `${lang} : pied de ${footer.length} lignes`
      ).toBeLessThanOrEqual(PANEL_CAPACITY_LINES);
      for (const { id, text } of captions) {
        const caption = text[lang] ?? text.en;
        const pages = paginateCaption(caption, footer);
        expect(pages.flat(), `${id} ${lang}`).toEqual(
          wrapLines(caption, PANEL_WRAP_CHARS)
        );
        for (const page of pages)
          expect(
            page.length + 1 + footer.length,
            `${id} ${lang}`
          ).toBeLessThanOrEqual(PANEL_CAPACITY_LINES);
      }
    });
  }

  it('au moins une légende tient sur plusieurs pages (la pagination sert)', () => {
    const multi = captions.some(
      ({ text }) => paginateCaption(text.en, ['a', 'b', 'c', 'd']).length > 1
    );
    expect(multi).toBe(true);
  });
});
