import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LES CRATÈRES D'IMPACT (lot 51) : la couche, la recherche par nom, le crédit, et l'heure qui avance jusqu'au matin du cratère choisi. Les
 * nombres sont tenus par `core/impactCraters.test.ts` ; ici, le câblage, l'accessibilité et le débordement.
 */
test.use({ viewport: { width: 390, height: 450 } });

test('un nom mène au cratère, et il y fait jour', async ({ page }) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  // Six heures du matin en temps universel : la nuit en Arizona.
  await page.goto('/?body=earth&mode=explo&date=2026-06-15T06:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  await page.locator('#earth-events-trigger').dispatchEvent('click');
  const panel = page.locator('#earth-events');
  await panel
    .locator('input[data-layer="craters"]')
    .dispatchEvent('click', undefined, { timeout: 60_000 });
  await expect(panel).toContainText('Vredefort · 250 km', { timeout: 60_000 });
  await expect(panel).toContainText('about 2.02 billion years old');
  await expect(panel).toContainText('Schmieder & Kring');
  expect(
    await panel.evaluate(
      (e) =>
        [...e.querySelectorAll<HTMLElement>('p, li, label, button')].filter(
          (x) => x.scrollWidth - x.clientWidth > 1 && x.clientWidth > 0
        ).length
    )
  ).toBe(0);
  const audit = await new AxeBuilder({ page })
    .include('#earth-events')
    .analyze();
  expect(audit.violations).toEqual([]);
  const field = panel.locator('.ee-search input[list="ee-names-craters"]');
  await field.fill('meteor crater');
  await field.press('Enter');
  await expect
    .poll(
      async () =>
        Number(
          (await page.locator('.bi-live-dist').textContent())!
            .split('·')
            .at(-1)!
            .replace(/[^\d]/g, '')
        ),
      { timeout: 90_000 }
    )
    .toBeLessThan(6_400);
  // Le matin y vient vers 15 h 30 UTC, le même jour.
  await expect
    .poll(() => new URL(page.url()).searchParams.get('date'), {
      timeout: 30_000,
    })
    .toMatch(/^2026-06-15T1[4-7]/);
});
