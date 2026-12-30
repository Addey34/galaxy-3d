import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import {
  acquiredYears,
  ascendSettled,
  creditOf,
  expectBaseResumed,
  setupRegion,
  type RegionSpec,
} from './regionalRegion';
import { HERE } from './surfaceTiles';

/**
 * LES RÉGIONS CTX DE MARS (5 m) SOUS LA BASE VIKING (GAL-REGIONAL-EXPLORATION-001).
 *
 * Même banc générique que les sites d'Apollo (`regionalRegion.ts`), avec la configuration
 * RÉELLEMENT livrée (fiche, manifeste, inventaire) et aucun réseau :
 *  - Gale (Aeolis Mons), service sain : la mosaïque CTX est servie sous son répertoire haché, à des
 *    niveaux que la base ne sert pas, le bandeau annonce CTX, son crédit et l'intervalle des
 *    images (2006 à 2018, jamais la date de la scène), puis la base reprend en remontant ;
 *  - Melas Mensa, service sans tuile (404) : la base reste, la CTX n'est jamais annoncée.
 */
const GALE: RegionSpec = {
  id: 'mars-ctx-murray-v01-gale-5m',
  body: 'mars',
  place: 'Aeolis Mons',
};
const MELAS: RegionSpec = {
  id: 'mars-ctx-murray-v01-melas-5m',
  body: 'mars',
  place: 'Melas Mensa',
};

/** Un site d'atterrissage à 1 m par pixel : la bande de l'image est étroite, ses carreaux de bord sont complétés par la base. */
const VIKING: RegionSpec = {
  id: 'mars-hirise-viking1-1m',
  body: 'mars',
  place: 'Viking 1',
};

test('Viking 1 : l’image HiRISE est servie sous la base, bords de bande compris', async ({
  page,
}) => {
  test.setTimeout(480_000);
  const { fiche, requests, credit, headline, detail } = await setupRegion(
    page,
    VIKING,
    'serve'
  );
  await expect
    .poll(
      async () => {
        await page.mouse.wheel(0, -12_000);
        return (await headline().catch(() => '')) ?? '';
      },
      { timeout: 300_000, intervals: [2000] }
    )
    .toContain('HiRISE orthoimage, Viking 1');
  await expect(credit).toContainText(creditOf(fiche));
  for (const year of acquiredYears(fiche))
    expect(await detail()).toContain(year);
  // Au moins un carreau À CHEVAL sur le bord de la bande, complété par la base : sans eux, la bande n'était qu'un damier.
  const completed = new Set(
    (
      JSON.parse(
        readFileSync(
          resolve(
            HERE,
            `../scripts/pending-publication/${VIKING.id}/objects.json`
          ),
          'utf8'
        )
      ) as { objects: Array<{ path: string; share?: number }> }
    ).objects
      .filter((o) => o.share !== undefined)
      .map((o) => `${fiche.hash}/${o.path}`)
  );
  expect(requests.some((r) => r.status === 200 && completed.has(r.path))).toBe(
    true
  );
});

test('Gale: la CTX est servie sous la base, annoncée avec son intervalle, puis la base reprend', async ({
  page,
}) => {
  test.setTimeout(480_000);
  const { fiche, requests, credit, headline, detail } = await setupRegion(
    page,
    GALE,
    'serve'
  );
  const wanted = creditOf(fiche);
  // Le TITRE, pas le crédit : le crédit nomme toute source à l'écran, donc la région dès son premier carreau,
  // quand le titre ne la dit que sous la visée.
  await expect
    .poll(
      async () => {
        await page.mouse.wheel(0, -12_000);
        return (await headline().catch(() => '')) ?? '';
      },
      { timeout: 300_000, intervals: [2000] }
    )
    .toContain('Murray Lab Global CTX Mosaic');
  await expect(credit).toContainText(wanted);
  expect(requests.filter((r) => r.status === 200).length).toBeGreaterThan(0);
  const { minLevel, maxLevel } = fiche.service;
  for (const { path } of requests) {
    const level = Number(/\/galaxy-eq2x1\/(\d+)\//.exec(path)?.[1]);
    expect(path.startsWith(`${fiche.hash}/default/galaxy-eq2x1/`), path).toBe(
      true
    );
    expect(level).toBeGreaterThanOrEqual(minLevel);
    expect(level).toBeLessThanOrEqual(maxLevel);
  }
  const text = (await headline()) ?? '';
  expect(text).toContain('Murray Lab Global CTX Mosaic');
  expect(text).toMatch(/at (\d+|\d+[.,]\d+) m\/pixel/);
  // L'intervalle des images est dit, jamais la date de la scène.
  const dates = (await detail()) ?? '';
  const [from, to] = acquiredYears(fiche);
  expect(dates).toContain(from);
  expect(dates).toContain(to);
  // Remonter par crans, jugé À L'ARRÊT de la scène (`ascendSettled`) : la base a repris sans le crédit de la région,
  // la région n'est plus annoncée ensuite et le moteur ne lui demande plus rien. Le sondage d'avant jugeait une image
  // prise pendant que le moteur rattrapait la caméra, et pouvait ne jamais voir l'état de la base (run 47427079117).
  expectBaseResumed(
    await ascendSettled(page, {
      credit,
      wanted,
      regionRequests: () => requests.length,
    })
  );
  expect((await headline()) ?? '').not.toContain('Murray Lab');
});

test("Melas Mensa: service sans tuile (404): la base reste, la CTX n'est jamais annoncée", async ({
  page,
}) => {
  test.setTimeout(480_000);
  const { fiche, requests, credit, headline } = await setupRegion(
    page,
    MELAS,
    'absent'
  );
  const wanted = creditOf(fiche);
  const seen = new Set<string>();
  await expect
    .poll(
      async () => {
        await page.mouse.wheel(0, -12_000);
        seen.add((await credit.textContent().catch(() => '')) ?? '');
        return requests.length;
      },
      { timeout: 300_000, intervals: [2000] }
    )
    .toBeGreaterThan(0);
  for (let i = 0; i < 6; i += 1) {
    await page.mouse.wheel(0, -12_000);
    seen.add((await credit.textContent().catch(() => '')) ?? '');
    await page.waitForTimeout(1500);
  }
  expect(requests.every((r) => r.status === 404)).toBe(true);
  for (const text of seen) expect(text).not.toContain(wanted);
  expect((await headline()) ?? '').not.toContain('Murray Lab');
  const perUrl = new Map<string, number>();
  for (const { path } of requests)
    perUrl.set(path, (perUrl.get(path) ?? 0) + 1);
  expect(Math.max(...perUrl.values())).toBeLessThanOrEqual(3);
});
