import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/** LE TROU DANS LA COUCHE D'OZONE (lot 86) : la dernière année, avant le trou, le trou coupé en deux, une année sans mesure. */
test.use({ viewport: { width: 800, height: 450 } });

test('l’ozone au pôle Sud : avant le trou, le record, et une année sans mesure', async ({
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
  const block = page.locator('#ozone-hole');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const overlay = page.locator('#ozone-overlay');
  const now = page.locator('#ozone-now');
  await expect(block.locator('#ozone-shown')).toBeVisible({ timeout: 30_000 });
  const flip = (): Promise<void> =>
    page
      .locator('#ozone-shown')
      .evaluate((input: HTMLInputElement) => input.click());
  await flip();
  await expect(overlay).toHaveAttribute('data-map', /^\d+$/);

  await page.locator('#ozone-view').selectOption('before');
  await expect(now).toHaveText('1979: 0.1 million km²');
  await expect(overlay).toHaveAttribute('data-map', '0');
  await page.locator('#ozone-view').selectOption('record');
  await expect(now).toHaveText('September 9, 2000: 29.9 million km²');
  await expect(page.locator('#ozone-story')).toContainText('Africa');

  await page.locator('#ozone-year').fill('1995');
  await expect(now).toHaveText('1995: not measured');
  await expect(page.locator('#ozone-story')).toBeHidden();
  const axe = await new AxeBuilder({ page }).include('#ozone-hole').analyze();
  expect(axe.violations).toEqual([]);

  await flip();
  await expect(overlay).toBeHidden();
});
