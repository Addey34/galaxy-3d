import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LA FOUDRE (lot 68) : un endroit choisi est nommé sur le globe et raconté, un mois change la carte, et Jupiter pose ses marques. Les comptes sont
 * tenus par `core/lightning.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('Maracaibo, le mois de juillet, puis la foudre de Jupiter', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=explo&body=earth&date=2027-01-02T00:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#lightning');
  const open = () =>
    block.evaluate((details: HTMLDetailsElement) => {
      details.open = true;
    });
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await open();
  const place = page.locator('#lightning-place');
  await expect(place.locator('option')).not.toHaveCount(0, {
    timeout: 30_000,
  });
  const overlay = page.locator('#lightning-overlay');
  await expect(overlay).toHaveCount(0);

  const choose = (list: typeof place, id: string) =>
    list.evaluate((select: HTMLSelectElement, value) => {
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    }, id);
  await choose(place, 'maracaibo');
  await expect(block.getByRole('status')).toContainText('No other place');
  await expect(overlay).toHaveAttribute(
    'data-names',
    'Lake Maracaibo, Venezuela',
    { timeout: 30_000 }
  );
  await expect(overlay).toHaveAttribute('data-sparks', /^[1-9]/);

  const axe = await new AxeBuilder({ page }).include('#lightning').analyze();
  expect(axe.violations).toEqual([]);

  await choose(page.locator('#lightning-month'), '7');
  await expect(overlay).toHaveAttribute('data-month', '7', {
    timeout: 30_000,
  });
  await expect(page.locator('#lightning-season')).toContainText('July');

  await page.goto('/?mode=explo&body=jupiter&date=2027-01-02T00:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await open();
  await expect(block).toContainText('1,627', { timeout: 30_000 });
  await page
    .locator('#lightning-shown')
    .evaluate((box: HTMLInputElement) => box.click());
  await expect
    .poll(async () => Number(await overlay.getAttribute('data-marks')), {
      timeout: 30_000,
    })
    .toBeGreaterThan(50);
});
