import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * PLUS LOURD ICI, PLUS LÉGER LÀ (lot 78) : la balance de la Lune, puis celle de Mars par la même fiche, puis plus rien. Les nombres sont tenus
 * par `core/gravityMap.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('la balance sur la Lune, puis sur Mars', async ({ page }) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=educ&body=moon&date=2026-06-21T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#gravity');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const shown = page.locator('#gravity-shown');
  await expect(shown).toBeVisible({ timeout: 30_000 });
  const overlay = page.locator('#gravity-overlay');
  await expect(overlay).toHaveCount(0);
  await shown.evaluate((input: HTMLInputElement) => input.click());
  await expect(overlay).toHaveAttribute('data-world', 'moon');

  const choose = (value: string): Promise<void> =>
    page.locator('#gravity-place').evaluate((select, next) => {
      (select as HTMLSelectElement).value = next;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }, value);
  await choose('serenity');
  await expect(overlay).toHaveAttribute('data-place', 'serenity');
  await expect(block).toContainText('The scale shows 70.13 kg: 130 g more');
  const axe = await new AxeBuilder({ page }).include('#gravity').analyze();
  expect(axe.violations).toEqual([]);

  // Mars : la carte de la Lune s'efface, et la fiche parle d'un autre monde.
  await page
    .locator('#orbit-mars')
    .evaluate((button: HTMLElement) => button.click());
  await expect(overlay).toBeHidden({ timeout: 30_000 });
  await expect(block).toContainText('Mars does not pull the same', {
    timeout: 30_000,
  });
  await expect(shown).not.toBeChecked();
  await choose('valles');
  await expect(overlay).toHaveAttribute('data-world', 'mars');
  await expect(block).toContainText('130 g less than average');

  await shown.evaluate((input: HTMLInputElement) => input.click());
  await expect(overlay).toBeHidden();
});
