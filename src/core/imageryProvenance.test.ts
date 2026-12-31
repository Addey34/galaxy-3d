import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { acquiredPhrase, periodKey } from './imageryProvenance';
import { SURFACE_HEIGHT_SETS } from '@/config/surfaceHeights';
import { SURFACE_TILESETS } from '@/config/surfaceTilesets';
import { cardEn } from '@/i18n/dict-card-en';
import { cardEs } from '@/i18n/dict-card-es';
import { cardFr } from '@/i18n/dict-card-fr';
import { cardPtBR } from '@/i18n/dict-card-pt-BR';
import { en } from '@/i18n/dict-en';
import { es } from '@/i18n/dict-es';
import { fr } from '@/i18n/dict-fr';
import { ptBR } from '@/i18n/dict-pt-BR';

/**
 * LA NATURE D'UN INTERVALLE D'ACQUISITION, DITE PAR LE BANDEAU (GAL-SURFACE-COVERAGE-002).
 *
 * Trois choses à tenir : (1) le choix de la phrase (pur) ; (2) seules les fiches qui le DÉCLARENT
 * changent de phrase, toutes les autres gardent la leur ; (3) les quatre langues portent les deux
 * phrases, avec leurs jetons, et la formulation ne laisse pas croire à des dates exactes.
 */

const ROOT = resolve(import.meta.dirname, '../..');
const TILESETS = join(ROOT, 'src/registry/products/tilesets');
const fiches = readdirSync(TILESETS)
  .filter((f) => f.endsWith('.json'))
  .map(
    (f) =>
      JSON.parse(readFileSync(join(TILESETS, f), 'utf8')) as {
        id: string;
        body: string;
        regional?: boolean;
        acquired: { basis?: string };
        effectiveResolution?: string;
      }
  );

describe('choix de la phrase des dates', () => {
  it('une couche datée garde son jour, quelle que soit la nature', () => {
    expect(
      acquiredPhrase({
        day: '2024-07-01',
        acquiredBasis: 'candidate-envelope',
        sameMonth: false,
      })
    ).toBe('day');
  });

  it('une enveloppe de candidates a sa phrase, même si les bornes tiennent dans un mois', () => {
    for (const sameMonth of [true, false])
      expect(
        acquiredPhrase({
          day: null,
          acquiredBasis: 'candidate-envelope',
          sameMonth,
        })
      ).toBe('candidates');
  });

  it('des bornes de phase de mission ne sont jamais une période d’observation', () => {
    for (const sameMonth of [true, false])
      expect(
        acquiredPhrase({
          day: null,
          acquiredBasis: 'mission-phase',
          sameMonth,
        })
      ).toBe('mission');
  });

  it('sans nature déclarée : le comportement d’avant (un mois, ou un intervalle)', () => {
    expect(
      acquiredPhrase({ day: null, acquiredBasis: null, sameMonth: true })
    ).toBe('oneMonth');
    expect(
      acquiredPhrase({ day: null, acquiredBasis: null, sameMonth: false })
    ).toBe('range');
  });
});

describe('ce que les fiches déclarent', () => {
  it('Ganymède déclare une enveloppe de candidates et une résolution effective variable', () => {
    const fiche = fiches.find((f) => f.body === 'ganymede')!;
    expect(fiche.acquired.basis).toBe('candidate-envelope');
    expect(fiche.effectiveResolution).toBe('varies-gap-filled');
    const tileset = SURFACE_TILESETS.get('ganymede')!;
    expect(tileset.acquiredBasis).toBe('candidate-envelope');
    expect(tileset.effectiveResolution).toBe('varies-gap-filled');
  });

  /**
   * Les produits dont l'enveloppe de candidates est QUALIFIÉE (GAL-REGIONAL-EXPLORATION-001, AC4) :
   * chacun l'est par une dérivation écrite, pas par une habitude. Callisto et Dione : bornes des
   * images de cible dans les index PDS de Voyager et de Galileo SSI (lot 64, Callisto retrouvé
   * EXACTEMENT par `derive-acquisition-envelope.mjs`, GAL-SURFACE-COVERAGE-002) ; Pluton, Charon :
   * images de cible des index PDS de New Horizons (lots 66 et 67) ; Triton : index PDS de
   * Voyager 2 (lot 67) ; Ganymède : dérivation de GAL-SURFACE-COVERAGE-002.
   * Encelade n'y est PAS : sa fiche déclare la phase orbitale de Cassini (2004-07-01 à
   * 2017-09-15, règle de Mercure et de MESSENGER), une borne de mission et non une enveloppe
   * d'images candidates, et la dire « images candidates » serait inexact. Ajouter un corps à
   * cette liste exige sa dérivation ; l'en retirer exige de dire pourquoi. Io, Rhéa et Téthys
   * (2026-12-31) : première et dernière image de la lune à l'index OPUS des anneaux du PDS, missions de la mosaïque.
   * Titan (même jour) : la période que l'USGS publie pour les images de son réseau, dont la mosaïque n'emploie qu'une partie.
   */
  const QUALIFIED_ENVELOPE_BODIES = [
    'callisto',
    'charon',
    'dione',
    'ganymede',
    'io',
    'pluto',
    'rhea',
    'tethys',
    'titan',
    'triton',
  ];

  it('seuls les produits qualifiés déclarent une nature de dates, et la bonne', () => {
    const declaring = (basis: string): string[] =>
      fiches
        .filter((f) => f.acquired.basis === basis && !f.regional)
        .map((f) => f.body)
        .sort();
    expect(declaring('candidate-envelope')).toEqual(QUALIFIED_ENVELOPE_BODIES);
    // Encelade : la phase orbitale de Cassini ; Vesta : les deux orbites de cartographie de Dawn. Les sources ne datent pas leurs images.
    expect(declaring('mission-phase')).toEqual(['enceladus', 'vesta']);
    for (const [body, tileset] of SURFACE_TILESETS) {
      expect(tileset.acquiredBasis, body).toBe(
        QUALIFIED_ENVELOPE_BODIES.includes(body)
          ? 'candidate-envelope'
          : body === 'enceladus' || body === 'vesta'
            ? 'mission-phase'
            : undefined
      );
    }
  });

  it('seule Ganymède déclare une résolution effective variable : aucune autre preuve écrite', () => {
    const declaring = fiches
      .filter((f) => f.effectiveResolution)
      .map((f) => f.body);
    expect(declaring).toEqual(['ganymede']);
    for (const [body, tileset] of SURFACE_TILESETS)
      if (body !== 'ganymede')
        expect(tileset.effectiveResolution, body).toBeUndefined();
  });

  it('une fiche régionale ne déclare pas une enveloppe : son intervalle est celui de ses images', () => {
    // Moon et Mars regionaux ont une provenance image par image (README du produit, carte des
    // raccords du mosaïque) : l'intervalle est DÉMONTRÉ, la nature « candidate » serait fausse. Deux sources ne
    // datent pas leurs images (ortho-images de MESSENGER, radar de Titan) : la phase de mission, et elle le dit.
    const undated = /^(mercury-messenger|titan-cassini-radar)-/;
    for (const fiche of fiches.filter((f) => f.regional))
      expect(fiche.acquired.basis, fiche.id).toBe(
        undated.test(fiche.id) ? 'mission-phase' : undefined
      );
  });
});

/**
 * UNE SEULE LECTURE DE `acquired.basis` (GAL-PRODUCT-MATURITY-002) : le bandeau (imagerie et relief) et le
 * journal passent par `periodKey`. Témoins positifs (Encelade, Pluton, Charon) et négatifs (la Lune, Mars,
 * Cérès, dont la période d'acquisition est établie).
 */
describe('la phrase d’un produit, mosaïque ou relief', () => {
  const phraseOf = (
    basis: 'candidate-envelope' | 'mission-phase' | undefined
  ) =>
    acquiredPhrase({
      day: null,
      acquiredBasis: basis ?? null,
      sameMonth: false,
    });
  const relief = (body: string) =>
    periodKey(
      'relief',
      phraseOf(SURFACE_HEIGHT_SETS.get(body)![0]!.acquiredBasis)
    );
  const imagery = (body: string) =>
    periodKey('imagery', phraseOf(SURFACE_TILESETS.get(body)!.acquiredBasis));

  it('Encelade : des bornes de phase de mission, mosaïque comme relief', () => {
    expect(imagery('enceladus')).toBe('journal.period.mission');
    expect(relief('enceladus')).toBe('journal.period.mission');
  });

  it('Pluton et Charon : des images candidates, jamais des hauteurs « mesurées entre » deux dates', () => {
    for (const body of ['pluto', 'charon']) {
      expect(relief(body), body).toBe('surface.relief.acquiredCandidates');
      expect(imagery(body), body).toBe('surface.imagery.acquiredCandidates');
    }
  });

  it('une période établie garde sa phrase', () => {
    for (const body of ['moon', 'mars', 'ceres', 'mercury', 'venus'])
      expect(relief(body), body).toBe('surface.relief.acquired');
    for (const body of ['moon', 'mars', 'mercury', 'europa'])
      expect(imagery(body), body).toBe('surface.imagery.acquired');
  });

  it('chaque jeu de hauteurs reprend la nature que sa fiche déclare, ni plus ni moins', () => {
    const folder = join(ROOT, 'src/registry/products/heightfields');
    for (const file of readdirSync(folder).filter((f) => f.endsWith('.json'))) {
      const fiche = JSON.parse(readFileSync(join(folder, file), 'utf8')) as {
        id: string;
        body: string;
        acquired: { basis?: string };
      };
      const set = SURFACE_HEIGHT_SETS.get(fiche.body)!.find(
        (s) => s.id === fiche.id
      )!;
      expect(set.acquiredBasis, fiche.id).toBe(fiche.acquired.basis);
    }
  });

  it('le jour et le mois seul restent à l’imagerie', () => {
    expect(periodKey('imagery', 'day')).toBe('surface.imagery.day');
    expect(periodKey('imagery', 'oneMonth')).toBe(
      'surface.imagery.acquiredOneMonth'
    );
    expect(periodKey('relief', 'oneMonth')).toBe('surface.relief.acquired');
  });

  it('les deux phrases du relief disent ce que les bornes sont, dans les quatre langues', () => {
    const notExact: [Record<string, string>, RegExp, RegExp][] = [
      [cardEn, /not the exact dates/, /bounds of the mission phase/],
      [cardFr, /pas les dates exactes/, /bornes de la phase de mission/],
      [cardEs, /no son las fechas exactas/, /límites de la fase/],
      [cardPtBR, /não são as datas exatas/, /limites da fase/],
    ] as never;
    for (const [dict, candidates, mission] of notExact) {
      const text = dict['surface.relief.acquiredCandidates']!;
      expect(text).toMatch(candidates);
      expect(text).toContain('{from}');
      expect(text).toContain('{to}');
      expect(text).not.toMatch(/[—–]/);
      expect(dict['journal.period.mission']).toMatch(mission);
    }
  });
});

describe('les quatre langues', () => {
  const langs = {
    en,
    fr,
    es,
    'pt-BR': ptBR,
  } as unknown as Record<string, Record<string, string>>;

  it.each(Object.keys(langs))(
    '%s : les deux phrases existent, portent {from} et {to}, sans tiret cadratin',
    (lang) => {
      const dict = langs[lang]!;
      const candidates = dict['surface.imagery.acquiredCandidates'];
      const sampled = dict['surface.imagery.sampledNotObserved'];
      expect(candidates).toBeTruthy();
      expect(sampled).toBeTruthy();
      expect(candidates).toContain('{from}');
      expect(candidates).toContain('{to}');
      expect(candidates).toContain('PDS');
      expect(candidates! + sampled!).not.toMatch(/[—–]/);
    }
  );

  it('chaque langue dit que ce ne sont pas les dates exactes, et distingue grille et observations', () => {
    const exact: Record<string, RegExp> = {
      en: /not the exact dates/,
      fr: /pas les dates exactes/,
      es: /no son las fechas exactas/,
      'pt-BR': /não são as datas exatas/,
    };
    const grid: Record<string, RegExp> = {
      en: /sampling grid, not the detail of the observations/,
      fr: /grille d’échantillonnage, pas le détail des observations/,
      es: /cuadrícula de muestreo, no el detalle de las observaciones/,
      'pt-BR': /grade de amostragem, não o detalhe das observações/,
    };
    for (const lang of Object.keys(langs)) {
      expect(langs[lang]!['surface.imagery.acquiredCandidates']).toMatch(
        exact[lang]!
      );
      expect(langs[lang]!['surface.imagery.sampledNotObserved']).toMatch(
        grid[lang]!
      );
    }
  });
});
