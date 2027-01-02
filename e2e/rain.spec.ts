import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * UNE GOUTTE DE PLUIE JUSQU'À LA MER (lot 81) : la carte des bassins, quatre gouttes des Alpes, puis plus rien. Les chemins sont tenus par
 * `core/rivers.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('quatre gouttes tombent dans les Alpes et arrivent à quatre mers', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=educ&body=earth&date=2026-06-21T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#rain');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const shown = page.locator('#rain-shown');
  await expect(shown).toBeVisible({ timeout: 30_000 });
  const overlay = page.locator('#rain-overlay');
  await expect(overlay).toHaveCount(0);
  await expect(page.locator('#rain-legend')).toBeHidden();
  await shown.evaluate((input: HTMLInputElement) => input.click());
  await expect(overlay).toHaveAttribute('data-drops', '0');
  await expect(page.locator('#rain-legend li')).toHaveCount(5);

  const ways = page.locator('#rain-ways');
  await expect(ways).toBeHidden();
  await page.locator('#rain-place').evaluate((select) => {
    (select as HTMLSelectElement).value = 'alps';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(overlay).toHaveAttribute('data-drops', '4');
  await expect(ways.locator('li')).toHaveCount(4);
  for (const [k, sea] of [
    'North Sea',
    'Mediterranean Sea',
    'Adriatic Sea',
    'Black Sea',
  ].entries())
    await expect(ways.locator('li').nth(k)).toContainText(`End: ${sea}`);
  await expect(overlay).toHaveAttribute('data-arrived', '4', {
    timeout: 30_000,
  });
  const axe = await new AxeBuilder({ page }).include('#rain').analyze();
  expect(axe.violations).toEqual([]);

  await shown.evaluate((input: HTMLInputElement) => input.click());
  await expect(overlay).toBeHidden();
  await expect(ways).toBeHidden();
});
