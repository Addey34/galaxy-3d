import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LES CHEMINS DES PIERRES FILMÉES (lot 53) : la fiche de la Terre les ouvre, la carte en montre une, le bouton mène au jour de la chute, et
 * fermer rend tout. Les positions sont tenues par `core/stoneOrbits.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('de la fiche de la Terre au chemin d’une pierre, et au jour de sa chute', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=explo&body=earth&date=2026-06-10T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  const overlay = page.locator('#stone-overlay');
  await expect(overlay).toHaveCount(0);

  await page.locator('#stones button').dispatchEvent('click');
  const card = page.locator('#stone-card');
  await expect(card).toBeVisible({ timeout: 30_000 });
  await expect(card).toContainText('25 stones');
  await expect(card).toContainText('22 of them');

  await card.locator('select').selectOption('pribram');
  await expect(card).toContainText('Czechia, April 7, 1959');
  await expect(card).toContainText('0.79 to 4.02 AU');
  await expect(overlay).toHaveAttribute('data-stones', 'pribram', {
    timeout: 30_000,
  });
  await expect(overlay).toHaveAttribute('data-names', /farthest: 4\.02 AU/, {
    timeout: 30_000,
  });
  await card
    .getByRole('button', { name: 'Go to the day' })
    .dispatchEvent('click');
  await expect(page).toHaveURL(/date=1959-04-07/, { timeout: 30_000 });

  const axe = await new AxeBuilder({ page }).include('#stone-card').analyze();
  expect(axe.violations).toEqual([]);

  // Partir voir un monde efface le dessin : peint à plat, il passerait devant le globe.
  await page.locator('#orbit-mars').dispatchEvent('click');
  await expect(overlay).toBeHidden({ timeout: 30_000 });
  await page.locator('#orbit-earth').dispatchEvent('click');
  await page.locator('#stones button').dispatchEvent('click');
  await expect(card).toBeVisible({ timeout: 30_000 });
  await expect(overlay).toBeVisible();

  // Une seule couche peinte à plat à la fois.
  await page.locator('#frontiers-toggle').dispatchEvent('click');
  await expect(page.locator('#frontier-card')).toBeVisible({ timeout: 30_000 });
  await expect(card).toBeHidden();
  await expect(overlay).toBeHidden();
});
