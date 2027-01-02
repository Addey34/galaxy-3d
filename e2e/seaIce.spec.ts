import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LA BANQUISE DEPUIS 1979 (lot 75) : un mois, l'autre pôle, les années qui défilent, puis plus rien. Les nombres sont tenus par
 * `core/seaIce.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('un mois, l’autre pôle, les années', async ({ page }) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=educ&body=earth&date=2026-06-21T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#sea-ice');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const slider = page.locator('#sea-ice-year');
  await expect(slider).toBeVisible({ timeout: 30_000 });
  const overlay = page.locator('#sea-ice-overlay');
  await expect(overlay).toHaveCount(0);

  const choose = (id: string, value: string): Promise<void> =>
    page
      .locator(id)
      .evaluate((control: HTMLInputElement | HTMLSelectElement, next) => {
        control.value = next;
        control.dispatchEvent(
          new Event(control instanceof HTMLSelectElement ? 'change' : 'input', {
            bubbles: true,
          })
        );
      }, value);
  await choose('#sea-ice-year', '2012');
  await expect(overlay).toHaveAttribute('data-month', 'north 2012-09', {
    timeout: 30_000,
  });
  await expect(block).toContainText('September 2012: 3.6 million km²');
  const axe = await new AxeBuilder({ page }).include('#sea-ice').analyze();
  expect(axe.violations).toEqual([]);

  // L'autre pôle s'ouvre sur son mois le plus pauvre en glace.
  await choose('#sea-ice-pole', 'south');
  await choose('#sea-ice-year', '2023');
  await expect(overlay).toHaveAttribute('data-month', 'south 2023-02');
  await expect(block).toContainText('February 2023: 2.0 million km²');

  const years = page.locator('#sea-ice-years');
  await years.evaluate((button: HTMLButtonElement) => button.click());
  await expect(years).toHaveText('Pause');
  await expect(overlay).toHaveAttribute('data-month', 'south 2026-02', {
    timeout: 30_000,
  });
  await expect(years).not.toHaveText('Pause');

  await page
    .locator('#sea-ice-shown')
    .evaluate((input: HTMLInputElement) => input.click());
  await expect(overlay).toBeHidden();
});
