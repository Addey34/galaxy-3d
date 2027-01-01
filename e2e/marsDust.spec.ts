import { expect, test, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { blockExternalNetwork } from './netBlock';

/**
 * LA POUSSIÈRE DE MARS (lot 52) : la fiche dit l'air du jour, un jour de tempête y mène, la case retire le voile, et hors du relevé la
 * fiche le dit. Fenêtre réduite : en rendu logiciel le coût d'une image est un nombre de pixels.
 */
test.use({ viewport: { width: 800, height: 450 } });

test.beforeEach(async ({ page }) => {
  await blockExternalNetwork(page);
  await page.addInitScript(() => {
    localStorage.setItem('ssv-guided-tour-v1', '1');
    localStorage.setItem('ssv-explo-tour-nudge-v1', '1');
    localStorage.setItem('ssv-locale', 'en');
  });
});

async function openMars(page: Page, date: string): Promise<void> {
  await page.goto(`/?mode=explo&body=mars&date=${encodeURIComponent(date)}`);
  await expect(page.locator('#loader')).toBeHidden({ timeout: 90_000 });
  if (!(await page.locator('#body-info').isVisible()))
    await page.locator('#info-trigger').dispatchEvent('click');
  await expect(page.locator('#mars-dust')).toBeVisible({ timeout: 30_000 });
}

test('la fiche de Mars dit l’air du jour, et le pire jour de 2018 y mène', async ({
  page,
}) => {
  test.setTimeout(180_000);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && /shader|WebGL/i.test(m.text()))
      errors.push(m.text());
  });
  await openMars(page, '2018-05-15T12:00:00Z');
  const state = page.locator('.bi-dust-state');
  await expect(state).toContainText('clear sky', { timeout: 30_000 });
  await expect(page.locator('.bi-dust-year')).toContainText('34');

  await page.locator('#mars-dust [data-day="peak"]').dispatchEvent('click');
  await expect(state).toContainText('planet-wide storm', { timeout: 60_000 });
  await expect(state).toContainText('97%');
  await expect(page.locator('canvas').first()).toHaveAttribute(
    'data-mars-dust',
    /^3\.5/,
    { timeout: 30_000 }
  );
  const box = page.locator('#mars-dust-shown');
  await expect(box).toBeChecked();
  await box.dispatchEvent('click');
  await expect(box).not.toBeChecked();

  const axe = await new AxeBuilder({ page }).include('#mars-dust').analyze();
  expect(axe.violations).toEqual([]);
  expect(errors).toEqual([]);
});

test('hors du relevé, la fiche le dit et le ciel reste nu', async ({
  page,
}) => {
  test.setTimeout(120_000);
  await openMars(page, '2026-06-01T00:00:00Z');
  await expect(page.locator('.bi-dust-state')).toContainText('2021', {
    timeout: 30_000,
  });
  await expect(page.locator('.bi-dust-curve')).toBeHidden();
  await expect(page.locator('canvas').first()).toHaveAttribute(
    'data-mars-dust',
    'none'
  );
});
