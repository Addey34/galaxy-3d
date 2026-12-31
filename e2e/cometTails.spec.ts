import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LES QUEUES D'UNE COMÈTE (lot 30) : la fiche en porte là où le Soleil la chauffe, un bouton mène au passage au plus près, la case les
 * retire, et la visite les cadre. Fenêtre réduite : en rendu logiciel le coût d'une image est un nombre de pixels.
 */
test.use({ viewport: { width: 800, height: 450 } });

test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
});
const drawn = (page: Page) => page.locator('canvas').first();
const TAILS = 'data-comet-tails';

test('Hale-Bopp : gelée au loin, deux queues près du Soleil, et une case pour les retirer', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto('/?mode=explo&body=hale-bopp&date=2020-01-01T00:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  if (!(await page.locator('#body-info').isVisible()))
    await page.locator('#info-trigger').dispatchEvent('click');
  const block = page.locator('#comet-tails');
  await expect(block).toBeVisible({ timeout: 30_000 });
  await expect(drawn(page)).toHaveAttribute(TAILS, 'none');
  await expect(page.locator('[data-comet="whole"]')).toBeHidden();

  const near = page.locator('[data-comet="near"]');
  await expect(near).toContainText('April 1, 1997');
  await near.dispatchEvent('click');
  await expect(drawn(page)).toHaveAttribute(TAILS, /^\d/, { timeout: 60_000 });
  // 0,58 UA dans la loi calée, soit 86 millions de kilomètres.
  await expect(page.locator('.bi-comet-now')).toContainText('86 million km');
  await expect(page.locator('.bi-comet-basis')).toContainText('9°');
  await expect(page.locator('[data-comet="whole"]')).toBeVisible();

  const box = page.locator('#comet-tails-shown');
  await box.dispatchEvent('click');
  await expect(drawn(page)).toHaveAttribute(TAILS, 'none', { timeout: 30_000 });

  const audit = await new AxeBuilder({ page })
    .include('#comet-tails')
    .analyze();
  expect(audit.violations).toEqual([]);
  expect(errors).toEqual([]);
});

test('une planète n’a pas ce bloc, et la visite recule jusqu’à voir les queues', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await page.goto('/?tour=comet-tails');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  await expect(page.locator('.stour-next')).toBeVisible({ timeout: 90_000 });
  await expect(drawn(page)).toHaveAttribute(TAILS, /^\d/, { timeout: 30_000 });
  // Le noyau fait 30 km : à plus de 100 millions de kilomètres, c'est la queue que la caméra cadre.
  await expect(page.locator('#body-info')).toContainText('M km');
  await page.goto('/?mode=explo&body=mars');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  await expect(page.locator('#comet-tails')).toBeHidden();
});
