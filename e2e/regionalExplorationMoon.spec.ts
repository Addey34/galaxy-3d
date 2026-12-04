import { expect, test } from '@playwright/test';
import {
  acquiredYears,
  creditOf,
  setupRegion,
  type RegionSpec,
} from './regionalRegion';

/**
 * LES SITES D'APOLLO 12 À 17 (LROC NAC, 5 m) SOUS LA BASE LRO WAC (GAL-REGIONAL-EXPLORATION-001).
 *
 * Trois régions, trois mécanismes, avec la configuration RÉELLEMENT livrée (fiche, manifeste,
 * inventaire) et aucun réseau :
 *  - Apollo 17 (Camelot), service sain : la NAC est servie sous le répertoire haché, à des niveaux
 *    que la base ne sert pas, le bandeau annonce la NAC et son crédit à la résolution PEINTE, puis la
 *    base reprend en remontant ;
 *  - Apollo 15 (Rima Hadley), service sans tuile (404) : la base reste, la NAC n'est jamais annoncée ;
 *  - Apollo 12 (Snowman), service en panne (503) : idem, et un échec se retient.
 * Apollo 11 a sa propre suite (`regionalImageryMoon.spec.ts`), non modifiée.
 */
const A17: RegionSpec = {
  id: 'moon-lroc-nac-apollo17-5m',
  body: 'moon',
  place: 'Camelot',
};
const A15: RegionSpec = {
  id: 'moon-lroc-nac-apollo15-5m',
  body: 'moon',
  place: 'Rima Hadley',
};
const A12: RegionSpec = {
  id: 'moon-lroc-nac-apollo12-5m',
  body: 'moon',
  place: 'Snowman',
};

test('Apollo 17: la NAC est servie sous la base, annoncée à la résolution peinte, puis la base reprend', async ({
  page,
}) => {
  test.setTimeout(480_000);
  const { fiche, requests, credit, headline, detail } = await setupRegion(
    page,
    A17,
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
  for (const { path } of requests)
    expect(
      path,
      'jamais hors du répertoire haché ni des niveaux servis'
    ).toMatch(
      new RegExp(
        `^${fiche.hash}/default/galaxy-eq2x1/(${Array.from({ length: maxLevel - minLevel + 1 }, (_, i) => minLevel + i).join('|')})/\\d+/\\d+\\.jpg$`
      )
    );
  const text = (await headline()) ?? '';
  expect(text).toContain('LROC NAC');
  expect(text).toContain('NAC_ROI_APOLLO17LOA_E201N0308_5M');
  // La résolution annoncée est celle du niveau peint, pas celle de la source (5 m).
  const level = Number(
    await page.locator('#surface-imagery').getAttribute('data-level')
  );
  expect(level).toBeGreaterThanOrEqual(minLevel);
  expect(level).toBeLessThanOrEqual(maxLevel);
  expect(text).toMatch(/at (\d+|\d+[.,]\d+) m\/pixel/);
  // L'intervalle d'acquisition est dit (jamais la date de la scène).
  // Un intervalle d'un seul mois (Apollo 17 : mai 2012) est nommé UNE fois, jamais « May 2012 to May 2012 ».
  const dates = (await detail()) ?? '';
  expect(dates).toContain(acquiredYears(fiche)[0]);
  expect(dates).toMatch(/^images from May 2012/);
  expect(dates).not.toContain('May 2012 to May 2012');
  // Remonter : la NAC cesse d'être annoncée, la base reprend.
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
  expect((await headline()) ?? '').toContain('LRO WAC');
});

for (const [spec, mode] of [
  [A15, 'absent'],
  [A12, 'down'],
] as const) {
  test(`${spec.place}: service ${mode === 'absent' ? 'sans tuile (404)' : 'indisponible (503)'}: la base reste, la NAC n'est jamais annoncée`, async ({
    page,
  }) => {
    test.setTimeout(480_000);
    const { fiche, requests, credit, headline } = await setupRegion(
      page,
      spec,
      mode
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
    expect(
      requests.every((r) => r.status === (mode === 'down' ? 503 : 404))
    ).toBe(true);
    for (const text of seen) expect(text).not.toContain(wanted);
    expect((await headline()) ?? '').toContain('LRO WAC');
    // Un échec se retient : la même tuile n'est pas redemandée à chaque image.
    const perUrl = new Map<string, number>();
    for (const { path } of requests)
      perUrl.set(path, (perUrl.get(path) ?? 0) + 1);
    expect(Math.max(...perUrl.values())).toBeLessThanOrEqual(3);
  });
}
