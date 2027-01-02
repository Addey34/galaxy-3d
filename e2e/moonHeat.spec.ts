import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LE CHAUD ET LE FROID DE LA LUNE (lot 73) : la carte à l'heure de la scène, un lieu, midi là-bas, l'endroit touché, puis plus rien. Les nombres
 * sont tenus par `core/moonHeat.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('une carte, un lieu, midi, un endroit touché', async ({ page }) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=educ&body=moon&date=1969-07-20T20:17:40Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#moon-heat');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const shown = page.locator('#moon-heat-shown');
  await expect(shown).toBeVisible({ timeout: 30_000 });
  const overlay = page.locator('#moon-heat-overlay');
  await expect(overlay).toHaveCount(0);

  await shown.evaluate((box: HTMLInputElement) => box.click());
  await expect(overlay).toHaveAttribute('data-heat', 'map', {
    timeout: 30_000,
  });

  const pick = page.locator('#moon-heat-place');
  await pick.evaluate((select: HTMLSelectElement) => {
    select.value = 'apollo-11';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(block).toContainText('−29 °C now: it is 6:42 there.');
  const axe = await new AxeBuilder({ page }).include('#moon-heat').analyze();
  expect(axe.violations).toEqual([]);

  await page
    .locator('#moon-heat-noon')
    .evaluate((button: HTMLButtonElement) => button.click());
  await expect(block).toContainText('121 °C now', { timeout: 30_000 });
  await expect(overlay).toHaveAttribute('data-celsius', '121');

  // Le globe est revenu sous la caméra : le milieu de l'écran le touche.
  await expect(async () => {
    await page
      .locator('#app canvas, canvas')
      .first()
      .click({
        position: { x: 300, y: 200 },
        force: true,
      });
    await expect(pick).toHaveValue('touched', { timeout: 1000 });
  }).toPass({ timeout: 60_000 });
  await expect(block).toContainText(/°C now: it is \d+:\d\d there\./);

  await shown.evaluate((box: HTMLInputElement) => box.click());
  await expect(overlay).toBeHidden();
});
