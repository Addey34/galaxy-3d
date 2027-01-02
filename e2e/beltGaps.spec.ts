import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/** LA CEINTURE D'ASTÉROÏDES ET SES TROUS (lot 89) : à sa place, rangée, les Troyens, puis une année où elle ne vaut plus. */
test.use({ viewport: { width: 800, height: 450 } });

test('la ceinture : telle quelle, rangée, les Troyens, et rien en 1980', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=educ&body=sun&date=2027-01-02T00:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  const block = page.locator('#belt-gaps');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  await expect(block.locator('#belt-shown')).toBeVisible({ timeout: 30_000 });
  const flip = (): Promise<void> =>
    page
      .locator('#belt-shown')
      .evaluate((input: HTMLInputElement) => input.click());
  await flip();
  const overlay = page.locator('#belt-overlay');
  const story = page.locator('#belt-story');
  await expect(overlay).toHaveAttribute('data-view', 'cloud');
  await expect(overlay).toHaveAttribute('data-holds', 'true');
  await expect(story).toContainText('76,003 asteroids');

  await page.locator('#belt-scene').selectOption('gaps');
  await expect(overlay).toHaveAttribute('data-view', 'gaps');
  await expect(story).toContainText('the gaps appear');
  await page.locator('#belt-scene').selectOption('trojans');
  await expect(story).toContainText('6,951 ahead');
  const axe = await new AxeBuilder({ page }).include('#belt-gaps').analyze();
  expect(axe.violations).toEqual([]);

  await flip();
  await expect(overlay).toBeHidden();

  await page.goto('/?mode=educ&body=sun&date=1980-01-01T00:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  await expect(block.locator('#belt-shown')).toBeVisible({ timeout: 30_000 });
  await flip();
  await expect(overlay).toHaveAttribute('data-holds', 'false');
});
