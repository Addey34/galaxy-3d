import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/** LES FORÊTS QUI DISPARAISSENT (lot 87) : le monde, un pays raconté, une seule cause. */
test.use({ viewport: { width: 800, height: 450 } });

test('les forêts perdues : le monde, le Brésil, puis le feu seul', async ({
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
  const block = page.locator('#forest-loss');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const overlay = page.locator('#forest-overlay');
  const now = page.locator('#forest-now');
  await expect(block.locator('#forest-shown')).toBeVisible({
    timeout: 30_000,
  });
  const flip = (): Promise<void> =>
    page
      .locator('#forest-shown')
      .evaluate((input: HTMLInputElement) => input.click());
  await flip();
  await expect(overlay).toHaveAttribute('data-only', 'all');
  await expect(now).toHaveText(
    'The world, 2001 to 2024: 5.2 million km² of trees lost'
  );

  await page.locator('#forest-place').selectOption('amazon');
  await expect(now).toContainText('Brazil, 2001 to 2024');
  await expect(block.locator('.bi-forest-causes li').first()).toContainText(
    '74%'
  );
  await expect(page.locator('#forest-story')).toContainText('In pink');
  await page.locator('#forest-only').selectOption('fire');
  await expect(overlay).toHaveAttribute('data-only', 'fire');
  const axe = await new AxeBuilder({ page }).include('#forest-loss').analyze();
  expect(axe.violations).toEqual([]);

  await flip();
  await expect(overlay).toBeHidden();
});
