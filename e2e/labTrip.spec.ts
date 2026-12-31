import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * « PARTIR VERS UNE AUTRE PLANÈTE » (lot 39) : la fenêtre, une vraie sonde rejouée, le voyage. Les nombres sont tenus par
 * `core/launchWindow.test.ts` ; ici, ce que la personne lit et touche.
 */
test.use({ viewport: { width: 390, height: 600 } });

test('la prochaine fenêtre vers Mars, Perseverance rejouée, puis Vénus', async ({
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
  await page.locator('#lab-tab-trip').dispatchEvent('click');

  const answer = page.locator('.lab-trip-answer');
  await expect(answer).toContainText(/Leave on November \d+, 2028/, {
    timeout: 60_000,
  });
  await expect(page.locator('.lab-trip-back')).toContainText('2030', {
    timeout: 60_000,
  });

  await expect(
    page.locator('#lab-trip-probe option[value="mars-pathfinder"]')
  ).toHaveText('Mars Pathfinder, 1996');
  await page.locator('#lab-trip-probe').selectOption('perseverance');
  await expect(answer).toContainText(
    'Leave on July 30, 2020, arrive on February 18, 2021',
    { timeout: 60_000 }
  );
  // Mouvement réduit : « Jouer » mène droit à l'arrivée.
  await page.locator('#lab-trip-play').dispatchEvent('click');
  await expect(page.locator('#lab-trip-voyage')).toHaveValue('1000');

  // Une autre destination repart de la date de la scène, pas de celle de la sonde.
  await page.locator('#lab-trip-to').selectOption('venus');
  await expect(answer).toContainText(/Leave on .*202[89]/, {
    timeout: 60_000,
  });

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
