import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LES GRANDS VOYAGEURS (lot 79) : les dix ensemble, un seul suivi, un jour choisi, puis plus rien. Les voyages sont tenus par
 * `core/travellers.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('les dix animaux, puis la barge au-dessus du Pacifique', async ({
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

  const block = page.locator('#travellers');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const shown = page.locator('#travellers-shown');
  await expect(shown).toBeVisible({ timeout: 30_000 });
  const overlay = page.locator('#travellers-overlay');
  await expect(overlay).toHaveCount(0);
  await shown.evaluate((input: HTMLInputElement) => input.click());
  await expect(overlay).toHaveAttribute('data-traveller', '');
  await expect(block).toContainText('They did not all travel in the same year');

  await page.locator('#travellers-pick').evaluate((select) => {
    (select as HTMLSelectElement).value = 'godwit';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(overlay).toHaveAttribute('data-traveller', 'godwit');
  await page.locator('#travellers-time').evaluate((input) => {
    (input as HTMLInputElement).value = '219';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(overlay).toHaveAttribute('data-day', '219');
  await expect(block).toContainText('October 7, 2013');
  await expect(page.locator('#travellers-play')).toHaveText('Play the journey');
  const axe = await new AxeBuilder({ page }).include('#travellers').analyze();
  expect(axe.violations).toEqual([]);

  await shown.evaluate((input: HTMLInputElement) => input.click());
  await expect(overlay).toBeHidden();
  await expect(page.locator('#travellers-time')).toBeHidden();
});
