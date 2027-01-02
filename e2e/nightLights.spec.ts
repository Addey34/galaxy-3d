import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/** LES LUMIÈRES DE LA NUIT (lot 84) : une période, sa carte, et ce qui a changé quelque part. */
test.use({ viewport: { width: 800, height: 450 } });

test('la nuit se remplit de lumière, et la Syrie s’éteint', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=educ&body=earth');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  const block = page.locator('#night-lights');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const overlay = page.locator('#night-lights-overlay');
  const now = page.locator('#lights-now');
  await expect(block.locator('#lights-shown')).toBeVisible({
    timeout: 30_000,
  });
  await expect(now).toBeHidden();
  await page
    .locator('#lights-shown')
    .evaluate((input: HTMLInputElement) => input.click());
  await expect(now).toContainText(
    'The world, 2022-2025: 2.6 times the light of 1992-1994'
  );
  // `data-ready` n'est écrit qu'une fois la carte de la période dessinée.
  await expect(overlay).toHaveAttribute('data-ready', '10-10', {
    timeout: 60_000,
  });

  await page.locator('#lights-place').selectOption('syria');
  await expect(now).toContainText('Syria, 2013-2015: 70% less light');
  await expect(page.locator('#lights-change')).toBeChecked();
  await expect(overlay).toHaveAttribute('data-ready', '5-7', {
    timeout: 60_000,
  });
  await expect(page.locator('#lights-bars span')).toHaveCount(11);
  const axe = await new AxeBuilder({ page }).include('#night-lights').analyze();
  expect(axe.violations).toEqual([]);

  await page
    .locator('#lights-shown')
    .evaluate((input: HTMLInputElement) => input.click());
  await expect(overlay).toBeHidden();
});
