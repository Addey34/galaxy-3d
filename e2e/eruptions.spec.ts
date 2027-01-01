import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LES GRANDES ÉRUPTIONS (lot 69) : tous les volcans, puis une éruption choisie en Éducatif, et son panache vu de côté une fois passé en
 * Exploration. Les hauteurs sont tenues par `core/eruptions.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('tous les volcans, puis le panache du Tambora vu de côté', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=educ&body=earth&date=2027-01-02T00:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#eruptions');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const pick = page.locator('#eruptions-pick');
  await expect(pick.locator('option')).not.toHaveCount(0, { timeout: 30_000 });
  const overlay = page.locator('#eruptions-overlay');
  await expect(overlay).toHaveCount(0);

  const choose = (id: string) =>
    pick.evaluate((select: HTMLSelectElement, value) => {
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }, id);
  await choose('all');
  await expect
    .poll(async () => Number(await overlay.getAttribute('data-marks')), {
      timeout: 30_000,
    })
    .toBeGreaterThan(50);
  const side = page.locator('#eruptions-side');
  await expect(side).toBeHidden();

  await choose('tambora-1815');
  await expect(block.getByRole('status')).toContainText('snowed');
  await expect(block).toContainText('April 10, 1815');
  await expect(overlay).toHaveAttribute('data-view', 'tambora-1815');
  await expect(side).toBeVisible();
  const axe = await new AxeBuilder({ page }).include('#eruptions').analyze();
  expect(axe.violations).toEqual([]);

  await side.evaluate((button: HTMLButtonElement) => button.click());
  await expect
    .poll(async () => Number(await overlay.getAttribute('data-plume')), {
      timeout: 60_000,
    })
    .toBeGreaterThan(50);
  await expect(side).toBeHidden();
});
