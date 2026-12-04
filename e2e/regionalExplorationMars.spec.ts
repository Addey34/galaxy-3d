import { expect, test } from '@playwright/test';
import {
  acquiredYears,
  creditOf,
  setupRegion,
  type RegionSpec,
} from './regionalRegion';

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
  await expect
    .poll(
      async () => {
        await page.mouse.wheel(0, -12_000);
        return (await credit.textContent().catch(() => '')) ?? '';
      },
      { timeout: 300_000, intervals: [2000] }
    )
    .toContain(wanted);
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
  const badge = page.locator('#surface-imagery');
  // Le bandeau est masqué au-dessus de la surface streamée (son texte reste alors celui d'avant) :
  // on ne juge que lorsqu'il est VISIBLE. La base doit reprendre, sans le crédit de la région.
  await expect
    .poll(
      async () => {
        await page.mouse.wheel(0, 1500);
        if (!(await badge.isVisible())) return false;
        const text = (await credit.textContent().catch(() => '')) ?? '';
        return text.length > 0 && !text.includes(wanted);
      },
      { timeout: 300_000, intervals: [2000] }
    )
    .toBe(true);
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
