import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * VIDER LES OCÉANS (lot 82) : le fond des mers, un niveau choisi, la fosse des Mariannes, et une seule carte pleine à la fois. Les profondeurs sont
 * tenues par `core/oceanFloor.test.ts`.
 */
test.use({ viewport: { width: 800, height: 450 } });

test('la mer baisse, la fosse garde son eau, et une autre carte prend la place', async ({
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

  const block = page.locator('#ocean-floor');
  await expect(block).toHaveCount(1, { timeout: 30_000 });
  for (const id of ['#ocean-floor', '#rain'])
    await page.locator(id).evaluate((details: HTMLDetailsElement) => {
      details.open = true;
    });
  const shown = page.locator('#ocean-shown');
  await expect(shown).toBeVisible({ timeout: 30_000 });
  const overlay = page.locator('#ocean-floor-overlay');
  await expect(overlay).toHaveCount(0);
  await shown.evaluate((input: HTMLInputElement) => input.click());
  await expect(overlay).toHaveAttribute('data-metres', '0');
  const now = page.locator('#ocean-now');
  await expect(now).toHaveText('The oceans are full.');

  await page.locator('#ocean-level').evaluate((input) => {
    (input as HTMLInputElement).value = '3000';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(overlay).toHaveAttribute('data-metres', '3000');
  await expect(now).toContainText('Sea 3,000');
  await expect(now).toContainText('Water left: 30%');

  await page.locator('#ocean-place').evaluate((select) => {
    (select as HTMLSelectElement).value = 'mariana';
    select.dispatchEvent(new Event('change', { bubbles: true }));
  });
  await expect(overlay).toHaveAttribute('data-metres', '7000', {
    timeout: 30_000,
  });
  await expect(now).toContainText('Water left: almost none');
  const axe = await new AxeBuilder({ page }).include('#ocean-floor').analyze();
  expect(axe.violations).toEqual([]);

  // Une autre carte pleine prend le globe : celle-ci s'éteint, et sa case avec elle.
  const rain = page.locator('#rain-shown');
  await expect(rain).toBeVisible({ timeout: 30_000 });
  await rain.evaluate((input: HTMLInputElement) => input.click());
  await expect(page.locator('#rain-overlay')).toBeVisible();
  await expect(overlay).toBeHidden();
  await expect(shown).not.toBeChecked();
  await expect(now).toBeHidden();
});
