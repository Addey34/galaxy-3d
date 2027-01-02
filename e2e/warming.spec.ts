import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LA TERRE QUI SE RÉCHAUFFE (lot 74) : une année, les années qui défilent, un endroit raconté, un endroit touché, puis plus rien. Les nombres sont
 * tenus par `core/warming.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('une année, un endroit, le globe touché', async ({ page }) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=educ&body=earth&date=2026-06-21T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#warming');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const slider = page.locator('#warming-year');
  await expect(slider).toBeVisible({ timeout: 30_000 });
  const overlay = page.locator('#warming-overlay');
  await expect(overlay).toHaveCount(0);

  await slider.evaluate((input: HTMLInputElement) => {
    input.value = '2024';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(overlay).toHaveAttribute('data-year', '2024', {
    timeout: 30_000,
  });
  await expect(block).toContainText('2024: +1.3 °C');
  const axe = await new AxeBuilder({ page }).include('#warming').analyze();
  expect(axe.violations).toEqual([]);

  const pick = page.locator('#warming-place');
  await pick.evaluate((select: HTMLSelectElement) => {
    select.value = 'cold-spot';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(block).toContainText('0.4 °C colder than from 1880');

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

  const play = page.locator('#warming-play');
  await play.evaluate((button: HTMLButtonElement) => button.click());
  await expect(play).toHaveText('Pause');
  await expect(overlay).toHaveAttribute('data-year', '2026', {
    timeout: 30_000,
  });
  await expect(play).not.toHaveText('Pause');

  await page
    .locator('#warming-shown')
    .evaluate((input: HTMLInputElement) => input.click());
  await expect(overlay).toBeHidden();
});
