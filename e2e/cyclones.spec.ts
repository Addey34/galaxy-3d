import { expect, test } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LES CYCLONES (lot 59) : la liste d'un jour sans tempête, la recherche par nom, l'heure où l'on arrive, et les nuages qui s'allument. Les
 * nombres sont tenus par `core/cyclones.test.ts` ; ici, le câblage, l'accessibilité et le débordement.
 */
test.use({ viewport: { width: 390, height: 450 } });

test('un nom mène à la tempête, à son jour, nuages allumés', async ({
  page,
}) => {
  test.setTimeout(180_000);
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
  await page.goto('/?body=earth&mode=explo&date=2010-04-20T12:00:00Z');
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  await page.locator('#earth-events-trigger').dispatchEvent('click');
  const panel = page.locator('#earth-events');
  await panel
    .locator('input[data-layer="cyclones"]')
    .dispatchEvent('click', undefined, { timeout: 60_000 });
  // Un jour sans tempête : le panneau le dit, et montre quand même les plus fortes.
  await expect(panel).toContainText('No storm of this strength on this date', {
    timeout: 60_000,
  });
  await expect(panel).toContainText('Patricia (2015)');
  await expect(panel).toContainText('wind up to 345 km/h');
  await expect(panel).toContainText('NOAA IBTrACS');
  expect(
    await panel.evaluate(
      (e) =>
        [...e.querySelectorAll<HTMLElement>('p, li, label, button')].filter(
          (x) => x.scrollWidth - x.clientWidth > 1 && x.clientWidth > 0
        ).length
    )
  ).toBe(0);
  const audit = await new AxeBuilder({ page })
    .include('#earth-events')
    .analyze();
  expect(audit.violations).toEqual([]);
  const field = panel.locator('.ee-search input[list="ee-names-cyclones"]');
  // Le début du nom suffit, sans l'année.
  await field.fill('katrina');
  await field.press('Enter');
  await expect
    .poll(() => new URL(page.url()).searchParams.get('date'), {
      timeout: 60_000,
    })
    .toMatch(/^2005-08-28T18/);
  await expect(
    page.locator('#weather-layers input[data-layer="clouds"]')
  ).toBeChecked();
  await expect(panel.locator('.ee-event').first()).toContainText(
    'Katrina (2005)'
  );
});
