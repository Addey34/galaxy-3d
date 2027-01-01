import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * D'OÙ PARTENT LES FUSÉES (lot 71) : une année, une base, les années qui passent, puis plus rien sur le globe. Les comptes sont tenus par
 * `core/launchSites.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('les bases apparaissent, une année se choisit, Baïkonour se raconte', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?mode=educ&body=earth&date=2026-06-21T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });

  const block = page.locator('#launches');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  await block.evaluate((details: HTMLDetailsElement) => {
    details.open = true;
  });
  const pick = page.locator('#launches-site');
  await expect(pick.locator('option')).not.toHaveCount(0, { timeout: 30_000 });
  const overlay = page.locator('#launches-overlay');
  await expect(overlay).toHaveCount(0);

  const slider = page.locator('#launches-year');
  await slider.evaluate((input: HTMLInputElement) => {
    input.value = '1957';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(overlay).toHaveAttribute('data-year', '1957', {
    timeout: 30_000,
  });
  await expect(block).toContainText('Launches in 1957: 3.');

  await pick.evaluate((select: HTMLSelectElement) => {
    select.value = 'baikonur';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(block).toContainText('Launches in 1957: 2.');
  await expect(block.getByRole('status')).toContainText('Sputnik');
  const axe = await new AxeBuilder({ page }).include('#launches').analyze();
  expect(axe.violations).toEqual([]);

  await page
    .locator('#launches-play')
    .evaluate((button: HTMLButtonElement) => button.click());
  await expect(slider).not.toHaveValue('1957', { timeout: 30_000 });
  await page
    .locator('#launches-shown')
    .evaluate((input: HTMLInputElement) => input.click());
  await expect(overlay).toBeHidden();
});
