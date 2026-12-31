import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LES TACHES DU SOLEIL (lot 29) : la fiche dit le relevé du jour, un jour célèbre y mène, la case rend l'image du graphiste, et le relevé
 * en ligne n'est lu que pour une date plus récente que les fichiers livrés. Fenêtre réduite : en rendu logiciel le coût d'une image
 * est un nombre de pixels.
 */
test.use({ viewport: { width: 800, height: 450 } });

let reads = 0;
test.beforeEach(async ({ page }) => {
  reads = 0;
  await blockExternalNetwork(page);
  await page.route('**services.swpc.noaa.gov/**', (route) => {
    reads += 1;
    return route.abort();
  });
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
});

async function openSun(page: Page, date: string): Promise<void> {
  await page.goto(`/?mode=explo&body=sun&date=${encodeURIComponent(date)}`);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  if (!(await page.locator('#body-info').isVisible()))
    await page.locator('#info-trigger').dispatchEvent('click');
  await expect(page.locator('#sun-spots')).toBeVisible({ timeout: 30_000 });
}
const drawn = (page: Page) => page.locator('canvas').first();

test('la fiche du Soleil dit le relevé du jour, et un jour célèbre y mène', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await openSun(page, '2009-08-15T00:00:00Z');
  await expect(drawn(page)).toHaveAttribute('data-sun-spots', '0', {
    timeout: 30_000,
  });
  // Un Soleil sans tache n'a pas de plus grand groupe où aller.
  await expect(page.locator('.bi-sunspots-look')).toBeHidden();

  await page.locator('[data-day="largest"]').dispatchEvent('click');
  await expect(drawn(page)).toHaveAttribute('data-sun-spots', '11', {
    timeout: 60_000,
  });
  await expect(page.locator('.bi-sunspots-largest')).toContainText('14886');
  await expect(page.locator('.bi-sunspots-largest')).toContainText('150');
  await expect(page.locator('.bi-sunspots-look')).toBeVisible();

  const box = page.locator('#sun-spots-shown');
  await expect(box).toBeChecked();
  await box.dispatchEvent('click');
  await expect(box).not.toBeChecked();
  expect(reads).toBe(0);

  const axe = await new AxeBuilder({ page }).include('#sun-spots').analyze();
  expect(axe.violations).toEqual([]);
  expect(errors).toEqual([]);
});

test('avant le premier relevé, la fiche le dit au lieu d’annoncer un Soleil sans tache', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openSun(page, '1850-06-01T00:00:00Z');
  await expect(drawn(page)).toHaveAttribute('data-sun-spots', 'none', {
    timeout: 30_000,
  });
  await expect(page.locator('.bi-sunspots-count')).toContainText('1874');
  expect(reads).toBe(0);
});
