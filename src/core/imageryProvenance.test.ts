import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { acquiredPhrase } from './imageryProvenance';
import { SURFACE_TILESETS } from '@/config/surfaceTilesets';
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
   * cette liste exige sa dérivation ; l'en retirer exige de dire pourquoi.
   */
  const QUALIFIED_ENVELOPE_BODIES = [
    'callisto',
    'charon',
    'dione',
    'ganymede',
    'pluto',
    'triton',
  ];

  it('seuls les produits qualifiés déclarent une nature de dates, et la bonne', () => {
    const declaring = (basis: string): string[] =>
      fiches
        .filter((f) => f.acquired.basis === basis)
        .map((f) => f.body)
        .sort();
    expect(declaring('candidate-envelope')).toEqual(QUALIFIED_ENVELOPE_BODIES);
    // Encelade : la phase orbitale de Cassini, la source ne datant pas ses images.
    expect(declaring('mission-phase')).toEqual(['enceladus']);
    for (const [body, tileset] of SURFACE_TILESETS) {
      expect(tileset.acquiredBasis, body).toBe(
        QUALIFIED_ENVELOPE_BODIES.includes(body)
          ? 'candidate-envelope'
          : body === 'enceladus'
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
    // raccords du mosaïque) : l'intervalle est DÉMONTRÉ, la nature « candidate » serait fausse.
    for (const fiche of fiches.filter((f) => f.regional))
      expect(fiche.acquired.basis, fiche.id).toBeUndefined();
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
