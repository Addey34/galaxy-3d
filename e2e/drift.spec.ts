import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * UNE BOUTEILLE À LA MER (lot 77) : les bouteilles de Floride, le temps qu'on avance à la main, un autre départ, puis plus rien. Les voyages sont
 * tenus par `core/drift.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('les bouteilles partent, s’échouent et s’effacent', async ({ page }) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=educ&body=earth&date=2026-06-21T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#drift');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const shown = page.locator('#drift-shown');
  await expect(shown).toBeVisible({ timeout: 30_000 });
  const overlay = page.locator('#drift-overlay');
  await expect(overlay).toHaveCount(0);
  await shown.evaluate((input: HTMLInputElement) => input.click());
  await expect(overlay).toHaveAttribute('data-step', /\d/, { timeout: 30_000 });
  await expect(block).toContainText('A girl from Florida');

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
  await choose('#drift-time', '43');
  await expect(overlay).toHaveAttribute('data-step', '43');
  await expect(block).toContainText(/after 14 months: \d+ out of 200/);
  await expect(block).toContainText(/United States: \d+/);
  const axe = await new AxeBuilder({ page }).include('#drift').analyze();
  expect(axe.violations).toEqual([]);

  // Les déchets du Pacifique : dix ans après, presque tout flotte encore.
  await choose('#drift-place', 'patch');
  await expect(block).toContainText('garbage gathers here');
  await choose('#drift-time', '365');
  await expect(overlay).toHaveAttribute('data-ashore', /^[1-3]\d$/);

  await shown.evaluate((input: HTMLInputElement) => input.click());
  await expect(overlay).toBeHidden();
});
