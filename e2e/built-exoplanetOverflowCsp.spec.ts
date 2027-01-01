import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { blockExternalNetwork } from './netBlock';
import { injectCss } from './injectCss';
import { SOLAR, load, quiet } from './stellarAddressScenarios';

/**
 * LE DÉBORDEMENT À 390 PX DU PANNEAU DE TRANSIT, SOUS LA CSP DE PRODUCTION (GAL-RELEASE-RELIABILITY-001, axe C).
 *
 * Le scénario `exoplanetPermalink.spec.ts` « en français, à 390 px : rien ne déborde » durcit la police par une
 * feuille de style. Avec `page.addStyleTag` il échouait contre la production : la politique (`style-src 'self'`,
 * sans `unsafe-inline`) refuse l'élément `<style>` injecté, et c'est le banc, non le produit, qui cassait. Ici le
 * BUILD est joué sous la politique de `firebase.json` (même source que `scripts/prepare-pages.mjs`, jamais
 * recopiée), la feuille est posée par le CSSOM (`e2e/injectCss.ts`), et trois contrôles empêchent un faux vert :
 *  1. la politique est EFFECTIVE : `addStyleTag` est refusé, et la violation est signalée ;
 *  2. la feuille construite s'applique VRAIMENT (l'espacement calculé vaut 1 px) ;
 *  3. aucune violation de style n'est signalée par la feuille construite.
 * Aucun `bypassCSP`, aucun `unsafe-inline` : la politique reste celle de la production.
 */
const firebase = JSON.parse(
  readFileSync(resolve(import.meta.dirname, '../firebase.json'), 'utf8')
) as {
  hosting: {
    headers: { source: string; headers: { key: string; value: string }[] }[];
  };
};
const CSP = firebase.hosting.headers
  .find((block) => block.source === '**')
  ?.headers.find((h) => h.key === 'Content-Security-Policy')?.value;

test('the transit panel does not overflow at 390 px in French, under the production CSP', async ({
  page,
}) => {
  test.setTimeout(240_000);
  expect(CSP, 'la CSP de firebase.json').toContain("style-src 'self'");
  expect(CSP).not.toContain("'unsafe-inline'");
  await blockExternalNetwork(page);
  await page.route('**/*', async (route) => {
    if (route.request().resourceType() !== 'document') return route.continue();
    const response = await route.fetch();
    await route.fulfill({
      response,
      headers: { ...response.headers(), 'content-security-policy': CSP! },
    });
  });
  await page.addInitScript(() => {
    const w = window as unknown as { __csp: string[] };
    w.__csp = [];
    document.addEventListener('securitypolicyviolation', (e) =>
      w.__csp.push(`${e.effectiveDirective} ${e.blockedURI}`)
    );
  });
  await quiet(page, 'fr');
  await page.setViewportSize({ width: 390, height: 844 });
  await load(
    page,
    `${SOLAR}&view=system&host=trappist-1&planet=trappist-1-b&tt=2030-01-01T12:30Z`
  );
  await expect(page.locator('#system-transit')).toContainText(
    'n’ont pas été appliquées',
    { timeout: 60_000 }
  );

  // 1. La politique est effective : l'ancien moyen est refusé.
  await expect(
    page.addStyleTag({ content: 'body { outline: 1px solid red; }' })
  ).rejects.toThrow(/Content Security Policy/);
  // Le navigateur émet la violation APRÈS le refus : la lire tout de suite échouait une fois sur beaucoup.
  await expect
    .poll(() =>
      page.evaluate(() =>
        (window as unknown as { __csp: string[] }).__csp.join(' ')
      )
    )
    .toContain('style-src');
  await page.evaluate(() => {
    (window as unknown as { __csp: string[] }).__csp = [];
  });

  // 2 et 3. La feuille construite s'applique, sans violation.
  await injectCss(
    page,
    '#system-explorer * { letter-spacing: 1px !important; }'
  );
  const spacing = await page.evaluate(
    () =>
      getComputedStyle(document.querySelector('#system-transit') as HTMLElement)
        .letterSpacing
  );
  expect(spacing, 'la feuille construite est appliquée').toBe('1px');
  expect(
    await page.evaluate(() => (window as unknown as { __csp: string[] }).__csp)
  ).toEqual([]);

  const overflow = await page.evaluate(() =>
    Array.from(document.querySelectorAll<HTMLElement>('#system-transit *'))
      .filter((e) => !e.classList.contains('sr-only'))
      .filter((e) => {
        const r = e.getBoundingClientRect();
        return r.width > 0 && (r.right > window.innerWidth + 1 || r.left < -1);
      })
      .map((e) => e.className)
  );
  expect(overflow).toEqual([]);
});
