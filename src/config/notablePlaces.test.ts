import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { cardEn } from '@/i18n/dict-card-en';
import { cardEs } from '@/i18n/dict-card-es';
import { cardFr } from '@/i18n/dict-card-fr';
import { cardPtBR } from '@/i18n/dict-card-pt-BR';
import { REGIONAL_TILESETS } from './surfaceTilesets';
import { iauUrl, NOTABLE_PLACES } from '@/ui/notablePlacesBlock';

/**
 * LES LIEUX REMARQUABLES : chaque lieu est un nom du gazetteer UAI (ni coordonnées ni taille
 * recopiées), a sa phrase dans les QUATRE langues et au moins une source https. Le gazetteer est
 * la seule source des coordonnées : un nom qui n'y est pas ferait une plongée vers nulle part.
 */
const ROOT = resolve(import.meta.dirname, '../../public/assets/gazetteer');
interface Named {
  name: string;
  diameterKm: number;
  iauId: number;
}
const names = (body: string): Named[] =>
  JSON.parse(readFileSync(resolve(ROOT, `${body}.json`), 'utf-8')) as Named[];

describe('lieux remarquables', () => {
  it('couvre plusieurs lunes de Jupiter ET de Saturne', () => {
    const bodies = Object.keys(NOTABLE_PLACES);
    for (const b of ['io', 'europa', 'ganymede', 'callisto'])
      expect(bodies).toContain(b);
    for (const b of ['enceladus', 'titan', 'mimas', 'iapetus'])
      expect(bodies).toContain(b);
  });

  it.each(Object.entries(NOTABLE_PLACES))('%s', (body, places) => {
    const known = names(body);
    for (const place of places) {
      const feature = known.find((f) => f.name === place.name);
      expect(feature, `« ${place.name} » absent du gazetteer de ${body}`).toBe(
        feature
      );
      expect(feature).toBeDefined();
      // Un lieu sans taille publiée doit porter son cadrage : sinon la plongée n'a rien à cadrer.
      if (!(feature!.diameterKm > 0))
        expect(
          place.frameKm,
          `${place.name} : taille inconnue`
        ).toBeGreaterThan(0);
      for (const locale of ['en', 'fr', 'es', 'pt-BR'])
        expect(
          place.note[locale]?.length,
          `${place.name} : phrase ${locale}`
        ).toBeGreaterThan(20);
      // Un point de vue choisi à l'intérieur d'un grand nom ne sert qu'à montrer une image fine : il doit tomber dedans.
      if (place.view) {
        const { lat, lon } = place.view;
        const inside = (REGIONAL_TILESETS.get(body) ?? []).some(
          ({ source }) => {
            const [west, south, east, north] = (
              source.coverage as { bbox: readonly number[] }
            ).bbox;
            return (
              lat > south &&
              lat < north &&
              (lon - west + 720) % 360 < (east - west + 360) % 360
            );
          }
        );
        expect(inside, `${place.name} : hors de toute image fine`).toBe(true);
      }
      expect(place.sources.length).toBeGreaterThan(0);
      for (const s of place.sources)
        expect(s.url).toMatch(
          /^https:\/\/(science|www)\.(nasa|jpl\.nasa)\.gov\//
        );
      expect(iauUrl(feature!.iauId)).toMatch(/Feature\/\d+$/);
    }
    expect(new Set(places.map((p) => p.name)).size).toBe(places.length);
  });

  it('les clés du bloc existent dans les quatre langues', () => {
    for (const dict of [cardEn, cardFr, cardEs, cardPtBR])
      for (const k of ['label', 'hint', 'go', 'diving', 'sources', 'iau'])
        expect(
          (dict as Record<string, string>)[`bi.notable.${k}`]
        ).toBeTruthy();
  });
});
