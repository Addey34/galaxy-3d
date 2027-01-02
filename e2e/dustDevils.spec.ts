import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LES TOURBILLONS DE MARS (lot 72) : la carte par saison, un vent à son heure, le géant de côté, puis plus rien sur le globe. Les nombres sont
 * tenus par `core/dustDevils.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('une saison, un vent, le géant à sa hauteur', async ({ page }) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=explo&body=mars&date=2026-06-21T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#dust-devils');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const pick = page.locator('#dust-devils-pick');
  await expect(pick.locator('option[value="giant"]')).toHaveCount(1, {
    timeout: 30_000,
  });
  const overlay = page.locator('#dust-devils-overlay');
  await expect(overlay).toHaveCount(0);
  const choose = (view: string) =>
    pick.evaluate((select: HTMLSelectElement, value) => {
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }, view);

  await choose('winter');
  await expect(overlay).toHaveAttribute('data-marks', /^[1-9]\d/, {
    timeout: 30_000,
  });
  await expect(block.getByRole('status')).toContainText('summer in the south');

  await choose('wind-2020-08-15');
  await expect(block).toContainText('August 15, 2020 · 14:36');
  await expect(block).toContainText('158 km/h to the west');
  const axe = await new AxeBuilder({ page }).include('#dust-devils').analyze();
  expect(axe.violations).toEqual([]);

  await choose('giant');
  await expect(block).toContainText('height: 20 km');
  // La colonne du géant demande les carreaux de la NASA, coupés ici : celle du serpent, agrandie, n'en dépend pas.
  await choose('serpent');
  await expect(block).toContainText('height: more than 800 m');
  await expect(overlay).toHaveAttribute('data-column', '210', {
    timeout: 60_000,
  });

  await choose('');
  await expect(overlay).toBeHidden();
});
