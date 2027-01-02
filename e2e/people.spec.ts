import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LA TERRE SE REMPLIT (lot 80) : les points, une époque choisie, la moitié de l'humanité, une ville, puis plus rien. Les nombres sont tenus par
 * `core/population.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('les points, la moitié de l’humanité, puis autour du Caire', async ({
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

  const block = page.locator('#people');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const shown = page.locator('#people-shown');
  await expect(shown).toBeVisible({ timeout: 30_000 });
  const overlay = page.locator('#people-overlay');
  await expect(overlay).toHaveCount(0);
  await shown.evaluate((input: HTMLInputElement) => input.click());
  await expect(overlay).toHaveAttribute('data-half', 'false');

  await page.locator('#people-time').evaluate((input) => {
    (input as HTMLInputElement).value = '10';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(overlay).toHaveAttribute('data-year', '0');
  await expect(block).toContainText(
    '2,000 years ago, on the whole Earth: 230 million'
  );

  await page
    .locator('#people-half')
    .evaluate((button: HTMLElement) => button.click());
  await expect(overlay).toHaveAttribute('data-half', 'true');
  await expect(overlay).toHaveAttribute('data-year', '2023');

  const around = page.locator('#people-around');
  await expect(around).toBeHidden();
  await page.locator('#people-place').evaluate((select) => {
    (select as HTMLSelectElement).value = 'cairo';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(around.locator('li')).toHaveCount(11, { timeout: 30_000 });
  await expect(around.locator('li').last()).toContainText('48 million');
  const axe = await new AxeBuilder({ page }).include('#people').analyze();
  expect(axe.violations).toEqual([]);

  await shown.evaluate((input: HTMLInputElement) => input.click());
  await expect(overlay).toBeHidden();
  await expect(around).toBeHidden();
});
