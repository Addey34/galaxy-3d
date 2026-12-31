import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * L'INTÉRIEUR, EN COUPE (lot 35) : le dessin et une ligne par couche, un monde sans mesure qui le dit, une petite lune sans ce bloc.
 * Les nombres sont tenus par `core/interior.test.ts` et par le générateur ; ici, le câblage, l'accessibilité et le débordement.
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

async function open(page: Page, body: string): Promise<void> {
  await page.goto(`/?body=${body}`);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  if (!(await page.locator('#body-info').isVisible()))
    await page.locator('#info-trigger').dispatchEvent('click');
  const toggle = page.locator('#body-info .bi-toggle');
  if ((await toggle.getAttribute('aria-expanded')) === 'false')
    await toggle.dispatchEvent('click');
}

test('Mars montre ses cinq couches, puis Rhéa dit qu’elle n’a pas de coupe', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await open(page, 'mars');
  const block = page.locator('#interior');
  await block.locator('summary').dispatchEvent('click');
  await expect(block.locator('li')).toHaveCount(5);
  await expect(block.locator('li').last()).toContainText('613 ± 67 km');
  await expect(block.locator('svg')).toBeVisible();
  // Élément par élément : la fiche défile, elle cacherait un débordement.
  expect(
    await block.evaluate(
      (e) =>
        [e, ...e.querySelectorAll<HTMLElement>('p, li, span, b')].filter(
          (x) => x.scrollWidth - x.clientWidth > 1 && x.clientWidth > 0
        ).length
    )
  ).toBe(0);
  const audit = await new AxeBuilder({ page }).include('#interior').analyze();
  expect(audit.violations).toEqual([]);

  await page.locator('#orbit-rhea').dispatchEvent('click');
  await expect(block).toContainText('No cross-section', { timeout: 60_000 });
  await expect(block.locator('svg')).toHaveCount(0);

  await page.locator('#orbit-phobos').dispatchEvent('click');
  await expect(block).toBeHidden({ timeout: 60_000 });
});
