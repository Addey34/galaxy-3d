import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LE PÔLE NORD QUI SE PROMÈNE (lot 76) : les aiguilles, la boussole d'un lieu, une année d'avant les boussoles calculées, puis plus rien. Les
 * nombres sont tenus par `core/magneticPole.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('les aiguilles, un lieu, une année ancienne', async ({ page }) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=educ&body=earth&date=2026-06-21T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#magnetic');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const shown = page.locator('#magnetic-shown');
  await expect(shown).toBeVisible({ timeout: 30_000 });
  const overlay = page.locator('#magnetic-overlay');
  await expect(overlay).toHaveCount(0);
  await shown.evaluate((input: HTMLInputElement) => input.click());
  await expect(overlay).toHaveAttribute('data-year', '2025', {
    timeout: 30_000,
  });
  await expect(overlay).toHaveAttribute('data-needles', /^[1-9]\d+$/);
  await expect(block).toContainText('it moved 37 km in a year');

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
  await choose('#magnetic-place', 'fairbanks');
  await expect(overlay).toHaveAttribute('data-year', '2009');
  await expect(block).toContainText('21° east of true north');
  const axe = await new AxeBuilder({ page }).include('#magnetic').analyze();
  expect(axe.violations).toEqual([]);

  // Avant 1900, le chemin se connaît, la boussole non.
  await choose('#magnetic-year', '1700');
  await expect(overlay).toHaveAttribute('data-needles', '0');
  await expect(block).toContainText('compass unknown before 1900');

  await shown.evaluate((input: HTMLInputElement) => input.click());
  await expect(overlay).toBeHidden();
});
