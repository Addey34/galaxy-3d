import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LES MÉTÉORITES (lot 50) : la couche, la recherche par nom, le crédit, et le bloc de Mars, dont rien n'a été rapporté mais d'où des pierres
 * sont tombées. Les nombres sont tenus par `core/meteorites.test.ts` ; ici, le câblage, l'accessibilité et le débordement.
 */
test.use({ viewport: { width: 390, height: 450 } });

test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
});

test('la couche suit la date, et un nom mène à sa pierre', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto('/?body=earth&mode=explo&date=1850-01-01T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  await page.locator('#earth-events-trigger').dispatchEvent('click');
  const panel = page.locator('#earth-events');
  await panel
    .locator('input[data-layer="meteorites"]')
    .dispatchEvent('click', undefined, { timeout: 60_000 });
  await expect(panel).toContainText('Bendegó', { timeout: 60_000 });
  await expect(panel).not.toContainText('Hoba');
  await expect(panel).toContainText('Natural History Museum');
  const field = panel.locator('.ee-search input[list="ee-names-meteorites"]');
  await expect(field).toBeVisible();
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
  await field.fill("l'aigle");
  await field.press('Enter');
  // De sa vue d'ensemble, à des dizaines de milliers de km du centre, la caméra descend au sol : 6 371 km et un peu.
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
    .toBeLessThan(6_700);
  // Une pierre tombée en 1803 se voit en 1850 : la date ne bouge pas.
  expect(new URL(page.url()).searchParams.get('date')).toContain('1850-01-01');
});

test('Mars : rien de rapporté, cinq pierres vues tomber', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('/?body=mars');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  if (!(await page.locator('#body-info').isVisible()))
    await page.locator('#info-trigger').dispatchEvent('click');
  const toggle = page.locator('#body-info .bi-toggle');
  if ((await toggle.getAttribute('aria-expanded')) === 'false')
    await toggle.dispatchEvent('click');
  const block = page.locator('#samples');
  await block.locator('summary').dispatchEvent('click');
  await expect(block).toContainText('Tissint (2011)', { timeout: 60_000 });
  await expect(block.locator('li')).toHaveCount(0);
});
