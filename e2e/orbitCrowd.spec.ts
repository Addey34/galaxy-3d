import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/** LA FOULE AUTOUR DE LA TERRE (lot 85) : ce qui est en orbite aujourd'hui, le tout début, et une casse. */
test.use({ viewport: { width: 800, height: 450 } });

test('la foule d’aujourd’hui, Spoutnik tout seul, puis un satellite abattu', async ({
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
  const block = page.locator('#orbit-crowd');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const overlay = page.locator('#orbit-crowd-overlay');
  const now = page.locator('#crowd-now');
  await expect(block.locator('#crowd-shown')).toBeVisible({ timeout: 30_000 });
  await expect(now).toBeHidden();
  const flip = (): Promise<void> =>
    page
      .locator('#crowd-shown')
      .evaluate((input: HTMLInputElement) => input.click());
  await flip();
  // Plus de trente mille objets, sans recopier le compte d'une édition du catalogue.
  await expect(now).toContainText(/: [3-9]\d,\d{3} objects/);
  await expect(overlay).toHaveAttribute('data-objects', /^\d{5}$/);

  await page.locator('#crowd-scene').selectOption('sputnik');
  await expect(now).toContainText('October 1957: 2 objects');
  await expect(overlay).toHaveAttribute('data-objects', '2');

  await page.locator('#crowd-scene').selectOption('fengyun');
  await expect(now).toContainText('January 2007');
  await expect(page.locator('#crowd-story')).toContainText(
    /Still in orbit this month: 3,\d{3}/
  );
  const axe = await new AxeBuilder({ page }).include('#orbit-crowd').analyze();
  expect(axe.violations).toEqual([]);

  await flip();
  await expect(overlay).toBeHidden();
});
