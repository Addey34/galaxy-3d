import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * « LE CIEL D'UN LIEU » (lot 37) : la vue du laboratoire, de Paris à Io, et le bouton d'une fiche qui y mène. Les positions et les
 * heures sont tenues par `core/groundSky.test.ts` ; ici, ce que la personne lit et touche.
 */
test.use({ viewport: { width: 390, height: 600 } });

test('Paris, puis Io : le bon lieu, la bonne heure, le bon astre', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?date=2026-12-31T00:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  await page.locator('#lab-trigger').dispatchEvent('click');
  await page.locator('#lab-tab-sky').dispatchEvent('click');

  const canvas = page.locator('#lab-sky-canvas');
  await expect(canvas).toHaveAttribute('data-stars', 'ready', {
    timeout: 30_000,
  });
  const place = page.locator('#lab-sky-place');
  await expect(place.locator('option:checked')).toHaveText('Paris');
  // L'heure des almanachs à Paris ce jour-là, à la minute près (secondes de l'arrondi comprises).
  await expect(page.locator('[data-sun="rise"]')).toContainText(/08:4[34]/);
  await expect(page.locator('[data-sun="set"]')).toContainText(/17:0[23]/);

  // Au lever du Soleil, il est sur l'horizon, au sud-est.
  await page.locator('[data-key="lab.sky.toRise"]').dispatchEvent('click');
  await expect(page.locator('#lab-sky-up [data-body="sun"]')).toContainText(
    'south-east'
  );

  await page.locator('#lab-sky-world').selectOption('io');
  await expect(page.locator('#lab-sky-up [data-body="jupiter"]')).toContainText(
    'times as wide as our full Moon'
  );
  await expect(page.locator('.lab-sky-air')).toContainText('black');

  const audit = await new AxeBuilder({ page })
    .include('#science-lab')
    .analyze();
  expect(audit.violations).toEqual([]);
  expect(
    await page
      .locator('.lab-body')
      .evaluate((e) => e.scrollWidth - e.clientWidth)
  ).toBeLessThanOrEqual(0);
});

test('un site d’atterrissage ouvre le ciel de ce lieu', async ({ page }) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?body=mars&date=2026-12-31T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  const site = page.locator('.bi-notable-place[data-place="Perseverance"]');
  await expect(site).toBeAttached({ timeout: 60_000 });
  await site.dispatchEvent('click');
  await page.locator('.bi-notable-sky').dispatchEvent('click');
  await expect(page.locator('#lab-tab-sky')).toHaveAttribute(
    'aria-selected',
    'true',
    { timeout: 30_000 }
  );
  await expect(page.locator('#lab-sky-world')).toHaveValue('mars');
  await expect(
    page.locator('#lab-sky-place').locator('option:checked')
  ).toHaveText('Perseverance', { timeout: 30_000 });
});
