import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

import { CELESTIAL_CONFIG } from './bodies';
import { allBodies, flattenBodies, ILLUSTRATIVE_SURFACES } from './catalog';
import { MEASURED_TINT_BODIES } from './colorNature';
import reliefMeans from './imaginedRelief.json';
import { collectInventory } from '@/inventory/collect';

/**
 * UNE SURFACE INVENTÉE DOIT DIRE POURQUOI, ET QUAND ON L'A VÉRIFIÉ.
 *
 * Vingt-quatre corps portent une texture ILLUSTRATIVE : leurs pixels ne sont pas une mesure. La
 * règle de parité impose alors la seule chose qui rende cela honnête — une raison écrite, et une
 * DATE, parce qu'une absence de source n'est pas éternelle. Une mission passe, une mosaïque est
 * publiée, et la raison d'hier devient un mensonge d'aujourd'hui.
 *
 * Ce qui manquait avant le lot 34 : quatre fiches (Éris, Hauméa, Makémaké, Halley) portaient une
 * raison JUSTE mais sans date, donc invérifiable et sans péremption. Elles portent désormais la
 * vérification du 2026-09-29, faite avec TÉMOIN : l'identifiant `{corps}_image_mosaic` du
 * catalogue USGS rend exactement les 12 012 octets d'un identifiant qui n'a jamais existé, là où
 * deux contrôles positifs en rendent 15 048 et 14 953. Sans ce témoin, les vingt-quatre pages
 * répondaient HTTP 200 et huit marqueurs de téléchargement : j'ai failli annoncer vingt-quatre
 * découvertes qui n'existaient pas.
 */

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const TEXTURES = join(ROOT, 'src/registry/products/textures');

interface TextureFiche {
  body: string;
  illustrative?: boolean;
  illustrativeBasis?: string;
  onRequest?: true;
  rights?: string;
  review?: { note?: string };
}

function fiches(): TextureFiche[] {
  return readdirSync(TEXTURES)
    .filter((f) => f.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(join(TEXTURES, f), 'utf-8')));
}

/** Montrées d'office. Un relief imaginé (`onRequest`) ne l'est qu'à la demande : le corps porte sa teinte mesurée. */
const illustrative = fiches().filter(
  (f) => f.illustrative === true && !f.onRequest
);
const onRequest = fiches().filter((f) => f.onRequest);

/** La date de verification, telle qu'une raison l'ecrit. */
const REVIEW_DATE = /\b20\d\d-\d\d-\d\d\b/g;

/** Ce qu'une raison doit NOMMER. Lu dans les fiches livrees, jamais devine. */
const NAMED_SOURCES =
  /USGS|PDS|astrogeology|Solar System Scope|New Horizons|Voyager|Cassini|Dawn|SPHERE|Hubble|shape model/i;

describe('surfaces illustratives : une raison, et une date', () => {
  it('couvre exactement l’ensemble que l’application déclare', () => {
    // `ILLUSTRATIVE_SURFACES` pilote le badge « surface fictive » de la fiche d'info ; une fiche
    // marquée illustrative que l'application ne connaîtrait pas afficherait des pixels inventés
    // sans le dire, et l'inverse mettrait un badge sur une vraie mosaïque.
    expect(illustrative.map((f) => f.body).sort()).toEqual(
      [...ILLUSTRATIVE_SURFACES.keys()].sort()
    );
  });

  it('dit pourquoi ce n’est pas une carte, et la fiche du corps lit la même raison', () => {
    // Le badge affirmait « aucune sonde n’a résolu cette surface » pour tous, dont Amalthée, Hypérion et Halley (2026-12-26).
    for (const { body, illustrativeBasis } of illustrative)
      expect(illustrativeBasis, body).toBe(ILLUSTRATIVE_SURFACES.get(body));
    // La phrase « dessinée » nomme Voyager et une teinte rouge : elle ne vaut que pour Amalthée.
    expect(
      [...ILLUSTRATIVE_SURFACES].filter(([, why]) => why === 'drawn')
    ).toEqual([['amalthea', 'drawn']]);
    // Un sol qu'aucune sonde n'a distingué ne se montre jamais d'office avec un détail inventé (2026-12-28).
    expect(illustrative.map((f) => f.illustrativeBasis)).not.toContain(
      'unresolved'
    );
    for (const { body, illustrative: yes, illustrativeBasis } of fiches())
      if (!yes) expect(illustrativeBasis, body).toBeUndefined();
  });

  it('un relief imaginé ne se montre qu’à la demande, sur un monde sans carte dont la clarté est mesurée', () => {
    const offered = allBodies(CELESTIAL_CONFIG)
      .filter(({ config }) => config.imaginedRelief)
      .map(({ name }) => name)
      .sort();
    expect(offered.length).toBeGreaterThan(0);
    expect(onRequest.map((f) => f.body).sort()).toEqual(offered);
    expect(Object.keys(reliefMeans).sort()).toEqual(offered);
    const generated = new Set(
      onRequest.filter((f) => f.rights === 'generated').map((f) => f.body)
    );
    for (const { body, illustrative: yes, illustrativeBasis } of onRequest) {
      expect([yes, illustrativeBasis], body).toEqual([true, 'unresolved']);
      // La fiche dit « couleur mesurée » pour les uns, « clarté mesurée » pour les autres : une teinte colorée exige une mesure de
      // couleur, et sans elle le sol est un gris (à la nuance près des deux lunes de Pluton).
      const tint = flattenBodies(CELESTIAL_CONFIG).get(body)!.fallbackColor!;
      const channels = [(tint >> 16) & 255, (tint >> 8) & 255, tint & 255];
      if (!MEASURED_TINT_BODIES.has(body))
        expect(
          Math.max(...channels) - Math.min(...channels),
          body
        ).toBeLessThan(10);
      // Le crédit de la fiche suit la même règle : une image de graphiste pour les premiers, générée par Galaxy pour les autres.
      expect(generated.has(body), body).toBe(!MEASURED_TINT_BODIES.has(body));
    }
    for (const { name, config } of allBodies(CELESTIAL_CONFIG))
      if (config.imaginedRelief)
        expect(config.textures?.surface, name).toBeUndefined();
  });

  it('porte une raison ÉCRITE, pas un champ vide', () => {
    for (const fiche of illustrative)
      expect(
        (fiche.review?.note ?? '').length,
        `${fiche.body} : aucune raison écrite`
      ).toBeGreaterThan(40);
  });

  it('porte une DATE de vérification, parce qu’une absence de source périme', () => {
    for (const fiche of illustrative) {
      const note = fiche.review?.note ?? '';
      const date = /\b(20\d\d)-(\d\d)-(\d\d)\b/.exec(note);
      expect(
        date,
        `${fiche.body} : raison sans date de vérification`
      ).not.toBeNull();
      // Une date lisible, pas une suite de chiffres : le mois et le jour doivent exister.
      expect(Number(date![2]), fiche.body).toBeGreaterThanOrEqual(1);
      expect(Number(date![2]), fiche.body).toBeLessThanOrEqual(12);
      expect(Number(date![3]), fiche.body).toBeGreaterThanOrEqual(1);
      expect(Number(date![3]), fiche.body).toBeLessThanOrEqual(31);
    }
  });

  it('nomme ce qui a ete interroge, et pas seulement le constat', () => {
    // « Pas de mosaique » sans dire OU l'on a cherche n'est pas verifiable par le suivant. Le
    // vocabulaire ci-dessous a ete LU dans les vingt-quatre fiches, non devine : il couvre les
    // catalogues interroges (USGS, PDS), les missions dont l'imagerie a ete jugee insuffisante
    // (New Horizons, Voyager, Cassini, Dawn), les observations au sol qui ont servi de parametres
    // (VLT/SPHERE) et l'origine d'une texture reprise telle quelle (Solar System Scope).
    for (const fiche of illustrative)
      expect(
        NAMED_SOURCES.test(fiche.review?.note ?? ''),
        `${fiche.body} : la raison ne nomme aucune source interrogee`
      ).toBe(true);
  });

  it('publie cette date dans l’inventaire, la plus RECENTE de la fiche', () => {
    // L'inventaire listait ces vingt-quatre corps NUS — « aucune mosaique resolue publiee » sans
    // dire depuis quand, ce qui est exactement le defaut que `shapeModelGaps.ts` a ferme pour les
    // formes. Il porte desormais la date, DERIVEE de la fiche et jamais recopiee : ce test est le
    // croisement des deux.
    const rows = new Map(
      collectInventory(ROOT)
        .rows.filter((row) => row.illustrativeSurface)
        .map((row) => [row.id, row.illustrativeVerified])
    );
    expect([...rows.keys()].sort()).toEqual(
      [...ILLUSTRATIVE_SURFACES.keys()].sort()
    );
    for (const fiche of illustrative) {
      const dates = (fiche.review?.note ?? '').match(REVIEW_DATE) ?? [];
      expect(rows.get(fiche.body), fiche.body).toBe([...dates].sort().at(-1));
    }
  });
});
