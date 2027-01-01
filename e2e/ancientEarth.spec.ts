import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LA TERRE D'AUTREFOIS (lot 63) : la Pangée se pose sur le globe, Paris y a sa place d'alors, les noms d'aujourd'hui se taisent ; les bords
 * des plaques rendent la Terre d'aujourd'hui. Les nombres sont tenus par `core/ancientEarth.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('la Pangée, Paris il y a 255 millions d’années, puis les plaques', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=explo&body=earth&date=2026-06-20T14:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#ancient-earth');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const city = block.locator('.bi-ancient-city');
  await expect(city).toContainText('Paris, 200 million years ago', {
    timeout: 30_000,
  });
  const overlay = page.locator('#ancient-overlay');
  await expect(overlay).toHaveCount(0);

  await block.locator('[data-age="255"]').dispatchEvent('click');
  await expect(overlay).toHaveAttribute('data-age', '255', { timeout: 60_000 });
  await expect(overlay).toHaveAttribute('data-city', 'Paris', {
    timeout: 30_000,
  });
  await expect(overlay).toHaveAttribute('data-names', /Africa/);
  await expect(city).toContainText('13° north, on dry land');
  await expect(block.locator('.bi-ancient-state')).toContainText('Permian');
  await expect(page.locator('#ancient-earth-shown')).toBeChecked();
  const axe = await new AxeBuilder({ page })
    .include('#ancient-earth')
    .analyze();
  expect(axe.violations).toEqual([]);

  await block
    .locator('#ancient-earth-city')
    .evaluate((list: HTMLSelectElement) => {
      list.value = 'Reykjavík';
      list.dispatchEvent(new Event('change', { bubbles: true }));
    });
  await expect(city).toContainText('did not exist yet');

  await block.locator('#plates-place').evaluate((list: HTMLSelectElement) => {
    list.value = 'iceland';
    list.dispatchEvent(new Event('change', { bubbles: true }));
  });
  const edges = page.locator('#plates-overlay');
  await expect(edges).toHaveAttribute('data-names', 'Iceland', {
    timeout: 60_000,
  });
  await expect(block).toContainText(
    'The two plates move apart by 1.9 cm a year'
  );
  await expect(page.locator('#ancient-earth-shown')).not.toBeChecked();
  await expect(overlay).toBeHidden();

  await page.locator('#orbit-mars').dispatchEvent('click');
  await expect(block).toHaveAttribute('hidden', '', { timeout: 30_000 });
  await expect(edges).toHaveAttribute('data-seen', '0');
});
